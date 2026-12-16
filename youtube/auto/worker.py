"""신청 자동 제작 워커 (12/15).

사이트(/youtube/request)로 들어온 신청 중 녹화 영상이나 이미지가 붙은 것을 골라
기획(컷·자막) → 렌더 → 검수 → 업로드까지 사람 없이 돌린다. GitHub Actions 가
5분마다 실행한다(.github/workflows/youtube-auto-video.yml).

yt_pipeline(트렌드 수집부터 하는 8단계, 사람 승인 지점 있음)과는 별개의 경로다.
여기서는 고객이 올린 소스 하나만 보고, Claude API 한 번으로 컷과 자막을 정한다.
내레이션·BGM 은 넣지 않는다(라이선스·과금 확인이 사람 몫이라서). 게임 원음 + 자막.

표준 라이브러리 + ffmpeg/ffprobe 만 쓴다.

  python youtube/auto/worker.py                 # 대기 중인 신청 처리 (환경변수 필요)
  python youtube/auto/worker.py --local a.mp4 --plan-file plan.json --out out.mp4
                                                # API·DB 없이 렌더만 시험
"""

from __future__ import annotations

import argparse
import base64
import json
import os
import re
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

BUCKET = "yt-recordings"
W, H, FPS = 1080, 1920, 30  # youtube/AGENTS.md 규격
MAX_LINE = 13  # 자막 한 줄 글자 수 (12/16: 글자를 키우면서 16 → 13)
MIN_TOTAL, MAX_TOTAL = 15.0, 45.0
N_FRAMES = 10
MAX_OUT_TOKENS = 3500  # 12/16: 컷 목록과 함께 기획안(brief)도 받는다
IMG_TOKENS_EST = 1600  # 512px 프레임 1장의 넉넉한 토큰 추정 (사전 상한 계산용)

MODEL = os.environ.get("ANTHROPIC_MODEL", "claude-sonnet-5-5")
# Claude Sonnet 5.5 정가(2026-11 기준): 입력 $2 / 출력 $10 per MTok.
PRICE_IN = float(os.environ.get("PRICE_IN_USD_PER_MTOK", "2"))
PRICE_OUT = float(os.environ.get("PRICE_OUT_USD_PER_MTOK", "10"))
USD_KRW = float(os.environ.get("USD_KRW", "1500"))  # 넉넉하게 잡은 환율
COST_CAP_KRW = float(os.environ.get("COST_CAP_KRW", "1500"))  # 신청 1건당 상한


class WorkerError(Exception):
    pass


# ───────────────────────── ffmpeg 도우미 ─────────────────────────


def run(cmd: list[str], cwd: Path | None = None) -> str:
    p = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True)
    if p.returncode != 0:
        raise WorkerError(f"{cmd[0]} 실패: {p.stderr[-600:]}")
    return p.stdout


def probe(path: Path) -> dict:
    out = run(
        ["ffprobe", "-v", "error", "-show_entries",
         "format=duration:stream=codec_type,width,height", "-of", "json", str(path)]
    )
    data = json.loads(out)
    streams = data.get("streams", [])
    v = next((s for s in streams if s.get("codec_type") == "video"), None)
    if not v:
        raise WorkerError("영상 스트림이 없는 파일입니다.")
    return {
        "duration": float(data["format"]["duration"]),
        "width": int(v["width"]),
        "height": int(v["height"]),
        "has_audio": any(s.get("codec_type") == "audio" for s in streams),
    }


def extract_frames(video: Path, duration: float, workdir: Path) -> list[tuple[float, Path]]:
    frames = []
    for i in range(N_FRAMES):
        t = round(duration * (i + 0.5) / N_FRAMES, 2)
        out = workdir / f"frame_{i:02d}.jpg"
        run(["ffmpeg", "-y", "-v", "error", "-ss", str(t), "-i", str(video),
             "-frames:v", "1", "-vf", "scale=512:-2", "-q:v", "5", str(out)])
        frames.append((t, out))
    return frames


def wrap_caption(text: str) -> str:
    """한 줄 MAX_LINE 자, 최대 2줄로 맞춘다. 넘치는 글자는 버린다."""
    text = re.sub(r"\s+", " ", text.replace("\\n", "\n").replace("\n", " ")).strip()
    if len(text) <= MAX_LINE:
        return text
    cut = text.rfind(" ", 0, MAX_LINE + 1)
    if cut <= 0:
        cut = MAX_LINE
    first, rest = text[:cut].strip(), text[cut:].strip()
    return first + "\n" + rest[:MAX_LINE]


def ass_time(t: float) -> str:
    h = int(t // 3600)
    m = int(t % 3600 // 60)
    s = t % 60
    return f"{h}:{m:02d}:{s:05.2f}"


def write_ass(items: list[tuple[float, float, str]], path: Path) -> None:
    head = (
        "[Script Info]\nScriptType: v4.00+\n"
        f"PlayResX: {W}\nPlayResY: {H}\nWrapStyle: 2\n\n"
        "[V4+ Styles]\n"
        "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, "
        "Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, "
        "Alignment, MarginL, MarginR, MarginV, Encoding\n"
        "Style: Default,Noto Sans CJK KR,76,&H00FFFFFF,&H00FFFFFF,&H00000000,&H80000000,"
        "1,0,0,0,100,100,0,0,1,6,1,2,40,40,420,1\n\n"
        "[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n"
    )
    lines = []
    for start, end, text in items:
        if not text:
            continue
        safe = text.replace("{", "(").replace("}", ")").replace("\n", "\\N")
        lines.append(f"Dialogue: 0,{ass_time(start)},{ass_time(end)},Default,,0,0,0,,{safe}")
    path.write_text(head + "\n".join(lines) + "\n", encoding="utf-8")


ENCODE = ["-c:v", "libx264", "-crf", "20", "-preset", "veryfast", "-pix_fmt", "yuv420p",
          "-c:a", "aac", "-b:a", "192k", "-r", str(FPS), "-movflags", "+faststart"]


def seg_len(seg: dict) -> float:
    """결과 영상에서 이 구간이 차지하는 길이(초). 속도를 반영한다."""
    return (seg["out"] - seg["in"]) / seg.get("speed", 1.0)


def atempo_chain(speed: float) -> str:
    """atempo 는 한 번에 0.5~2배만 되므로 나눠서 잇는다. 1배면 빈 문자열."""
    if abs(speed - 1.0) < 1e-6:
        return ""
    out, rest = [], speed
    while rest > 2.0:
        out.append("atempo=2.0")
        rest /= 2.0
    while rest < 0.5:
        out.append("atempo=0.5")
        rest /= 0.5
    out.append(f"atempo={rest:.6f}")
    return ",".join(out) + ","


def detect_crop(src: Path, info: dict) -> str:
    """녹화에 낀 검은 띠(맥 메뉴 막대, 레터박스)를 찾아 잘라낼 crop 필터를 돌려준다. 없으면 빈 문자열."""
    try:
        r = subprocess.run(
            ["ffmpeg", "-v", "info", "-ss", str(info["duration"] / 2), "-i", str(src), "-t", "2",
             "-vf", "cropdetect=24:2:0", "-f", "null", "-"],
            capture_output=True, text=True, timeout=120)
        found = re.findall(r"crop=(\d+):(\d+):(\d+):(\d+)", r.stderr)
    except Exception:
        return ""
    if not found:
        return ""
    w, h, x, y = (int(v) for v in found[-1])
    cut = 1 - (w * h) / (info["width"] * info["height"])
    # 1% 미만은 그냥 두고, 30% 넘게 잘리면 어두운 장면을 띠로 잘못 본 것으로 치고 무시한다.
    if cut < 0.01 or cut > 0.30 or w < 200 or h < 200:
        return ""
    return f"crop={w}:{h}:{x}:{y},"


def render_video(src: Path, info: dict, timeline: list[dict], out: Path, workdir: Path) -> None:
    bars = detect_crop(src, info)
    subs, t = [], 0.0
    for seg in timeline:
        d = seg_len(seg)
        subs.append((t, t + d, seg["caption"]))
        t += d
    write_ass(subs, workdir / "subs.ass")

    parts, labels = [], ""
    for i, seg in enumerate(timeline):
        cx = seg.get("crop_x", 0.5)
        speed = seg.get("speed", 1.0)
        gain = seg.get("gain_db", 0.0)
        parts.append(
            f"[0:v]trim=start={seg['in']}:end={seg['out']},setpts=(PTS-STARTPTS)/{speed},{bars}"
            f"scale={W}:{H}:force_original_aspect_ratio=increase,"
            f"crop={W}:{H}:(iw-{W})*{cx}:(ih-{H})/2,fps={FPS},setsar=1[v{i}]"
        )
        if info["has_audio"] and gain > -60:
            parts.append(
                f"[0:a]atrim=start={seg['in']}:end={seg['out']},asetpts=PTS-STARTPTS,"
                f"{atempo_chain(speed)}volume={gain}dB,"
                f"aresample=48000,aformat=channel_layouts=stereo[a{i}]"
            )
        else:
            parts.append(f"anullsrc=r=48000:cl=stereo,atrim=duration={seg_len(seg)}[a{i}]")
        labels += f"[v{i}][a{i}]"
    parts.append(f"{labels}concat=n={len(timeline)}:v=1:a=1[vc][ac]")
    parts.append("[vc]subtitles=subs.ass[vo]")
    run(["ffmpeg", "-y", "-v", "error", "-i", str(src), "-filter_complex", ";".join(parts),
         "-map", "[vo]", "-map", "[ac]", *ENCODE, str(out)], cwd=workdir)


def render_images(images: list[Path], slides: list[dict], out: Path, workdir: Path) -> None:
    subs, t = [], 0.0
    cmd = ["ffmpeg", "-y", "-v", "error"]
    parts, labels = [], ""
    for i, s in enumerate(slides):
        d = s["seconds"]
        subs.append((t, t + d, s["caption"]))
        t += d
        cmd += ["-loop", "1", "-t", str(d), "-i", str(images[s["image_index"]])]
        parts.append(
            f"[{i}:v]scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},"
            f"fps={FPS},setsar=1,format=yuv420p[v{i}]"
        )
        labels += f"[v{i}]"
    write_ass(subs, workdir / "subs.ass")
    parts.append(f"{labels}concat=n={len(slides)}:v=1:a=0[vc]")
    parts.append("[vc]subtitles=subs.ass[vo]")
    cmd += ["-f", "lavfi", "-t", str(t), "-i", "anullsrc=r=48000:cl=stereo",
            "-filter_complex", ";".join(parts), "-map", "[vo]", "-map", f"{len(slides)}:a",
            *ENCODE, "-shortest", str(out)]
    run(cmd, cwd=workdir)


def qa(out: Path, expected: float) -> dict:
    info = probe(out)
    ok = (info["width"], info["height"]) == (W, H) and abs(info["duration"] - expected) <= 0.5
    return {"passed": ok, "duration": info["duration"], "expected": expected,
            "size": f"{info['width']}x{info['height']}"}


# ───────────────────────── 기획 (Claude API) ─────────────────────────


def to_krw(in_tok: int, out_tok: int) -> float:
    return (in_tok * PRICE_IN + out_tok * PRICE_OUT) / 1_000_000 * USD_KRW


class Budget:
    """신청 1건의 API 비용. 호출 전에 최악의 경우를 먼저 따져 상한을 넘기지 않는다."""

    def __init__(self) -> None:
        self.spent = 0.0

    def check(self, n_images: int) -> None:
        worst = to_krw(n_images * IMG_TOKENS_EST + 3000, MAX_OUT_TOKENS)
        if self.spent + worst > COST_CAP_KRW:
            raise WorkerError(f"건당 비용 상한 {COST_CAP_KRW:.0f}원을 넘을 수 있어 중단했습니다.")

    def add(self, usage: dict) -> None:
        self.spent += to_krw(int(usage.get("input_tokens", 0)), int(usage.get("output_tokens", 0)))


RULES = (
    "규칙:\n"
    f"- 자막은 한국어 구어체, 한 줄 {MAX_LINE}자 이내, 최대 2줄(줄바꿈은 \\n).\n"
    "- 화면에 실제로 보이는 것만 말한다. 조회수·구독·반응을 예측하거나 약속하는 말은 쓰지 않는다.\n"
    "- 첫 자막은 3초 안에 눈길을 끄는 훅으로 쓴다.\n"
    "- 화면에 뜬 숫자·점수·버튼 글자를 그대로 읽지 않는다. 지금 무슨 상황인지, 왜 볼 만한지를 말한다.\n"
    "- 자막을 순서대로 읽으면 시작·전개·마무리가 있는 한 편의 이야기가 되게 쓴다.\n"
    "- 말투: 친구한테 말하듯 해요체와 반말을 섞는다. 한 자막에 한 가지만 말한다. 사람이 직접 쓴 것처럼 쓴다.\n"
    "- 쓰지 않는 말: '~에 대해 알아보겠습니다', '소개해 드리', '결론적으로', '또한', '더불어', '이처럼', "
    "'다양한', '다채로운', '독특한', '특별한 경험', '~하는 것이 가능합니다', '~를 통해', '지금 바로', "
    "'놓치지 마세요', '꼭 한번', '확인해 보세요', '구독과 좋아요', '여러분', 'X가 아니라 Y예요' 같은 반전 문형.\n"
    "- 이모지는 쓰지 않는다. 느낌표는 영상 전체에서 2개까지만.\n"
    "- 설명 없이 JSON 하나만 출력한다."
)

# 12/16: 사람이 쓴 것처럼 읽히는지 형식으로 검사할 수 있는 부분만 본다(한국어 쇼츠 말투 규칙).
TONE_BANNED = [
    r"에 대해 알아보", r"소개해 드리", r"알아보겠습니다", r"살펴보겠습니다", r"결론적으로", r"더불어", r"이처럼",
    r"이에 따라", r"뿐만 아니라", r"다양한", r"다채로운", r"독특한", r"특별한 경험", r"다양하게", r"가능합니다",
    r"의미가 있", r"라는 점에서", r"에 있어서", r"를 통해", r"지금 바로", r"놓치지 마", r"꼭 한번", r"확인해 보세요",
    r"구독과 좋아요", r"여러분", r"[가이] 아니라 .{1,20}(입니다|이에요|예요)",
]
EMOJI_RE = re.compile("[\U0001F300-\U0001FAFF\u2600-\u27BF]")


def humanize(text: str) -> str:
    """자막에서 이모지를 빼고 느낌표가 겹친 것을 하나로 줄인다."""
    return re.sub(r" {2,}", " ", re.sub(r"!{2,}", "!", EMOJI_RE.sub("", text))).strip()


def tone_check(texts: list[str]) -> dict:
    joined = "\n".join(texts)
    hits = sorted({m.group(0) for pat in TONE_BANNED for m in re.finditer(pat, joined)})
    return {"banned_hits": hits, "exclamations": joined.count("!"), "passed": not hits and joined.count("!") <= 2}


BRIEF_RULES = (
    "컷 목록과 함께 이 영상의 기획안(brief)도 쓴다. 기획안은 화면에서 본 것만 근거로 삼는다.\n"
    "- concept: 이 쇼츠가 무엇을 보여 주는지 한 문장.\n"
    "- audience: 어떤 시청자를 위한 영상인지 한 문장.\n"
    "- hooks: 첫 3초 훅 문장 후보 3개(서로 다른 방식).\n"
    "- titles: 업로드 제목 후보 3개(각 30자 이내, 과장·낚시 금지).\n"
    "- thumbnail: 썸네일로 쓸 장면과 넣을 글자 제안 한 문장.\n"
    "- checks: 올리기 전에 사람이 확인할 것 2~3개(예: 음악 저작권, 닉네임 노출).\n"
    "- 각 구간(또는 슬라이드)에는 role(훅/전개/전환/마무리 중 하나)과 why(이 장면을 고른 이유 한 문장)를 단다.\n"
)
BRIEF_FMT = ('"brief": {"concept": "", "audience": "", "hooks": ["", "", ""], "titles": ["", "", ""], '
             '"thumbnail": "", "checks": ["", ""]}')
ROLES = ("훅", "전개", "전환", "마무리")


def clean_brief(plan: dict, parts: list[dict]) -> dict:
    """모델이 준 기획안을 글자 수·개수 범위로 맞춘다. flow 는 실제로 쓴 구간과 같은 순서다."""
    b = plan.get("brief") if isinstance(plan.get("brief"), dict) else {}

    def text(v: object, n: int) -> str:
        return str(v).strip()[:n] if isinstance(v, (str, int, float)) else ""

    def texts(v: object, n: int, count: int) -> list[str]:
        return [t for t in (text(x, n) for x in (v if isinstance(v, list) else [])) if t][:count]

    return {
        "concept": text(b.get("concept"), 200),
        "audience": text(b.get("audience"), 200),
        "hooks": texts(b.get("hooks"), 80, 3),
        "titles": texts(b.get("titles"), 60, 3),
        "thumbnail": text(b.get("thumbnail"), 200),
        "checks": texts(b.get("checks"), 120, 4),
        "flow": [{"role": p.get("role") if p.get("role") in ROLES else "전개",
                  "why": text(p.get("why"), 160),
                  "caption": str(p.get("caption", "")).replace("\n", " "),
                  "seconds": round(seg_len(p) if "in" in p else float(p.get("seconds", 0)), 1)}
                 for p in parts],
    }


def call_claude(content: list[dict], budget: Budget, n_images: int) -> dict:
    # GitHub Actions 에서는 저장된 키 없이 워크로드 아이덴티티로 받은 단기 토큰을 쓴다
    # (ANTHROPIC_ACCESS_TOKEN). 로컬 등에서는 ANTHROPIC_API_KEY 도 받는다.
    token = os.environ.get("ANTHROPIC_ACCESS_TOKEN")
    key = os.environ.get("ANTHROPIC_API_KEY")
    if token:
        auth = {"authorization": f"Bearer {token}", "anthropic-version": "2026-10-21"}
    elif key:
        auth = {"x-api-key": key, "anthropic-version": "2023-06-01"}
    else:
        raise WorkerError("ANTHROPIC_ACCESS_TOKEN / ANTHROPIC_API_KEY 가 설정되지 않았습니다.")
    budget.check(n_images)
    body = json.dumps({"model": MODEL, "max_tokens": MAX_OUT_TOKENS,
                       "messages": [{"role": "user", "content": content}]}).encode()
    req = urllib.request.Request(
        "https://api.anthropic.com/v1/messages", data=body, method="POST",
        headers={**auth, "content-type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=180) as r:
            data = json.loads(r.read())
    except urllib.error.HTTPError as e:
        raise WorkerError(f"Claude API 오류 {e.code}: {e.read()[:300].decode(errors='replace')}")
    budget.add(data.get("usage", {}))
    text = "".join(b.get("text", "") for b in data.get("content", []) if b.get("type") == "text")
    m = re.search(r"\{.*\}", text, re.S)
    if not m:
        raise WorkerError("기획 응답에서 JSON 을 찾지 못했습니다.")
    return json.loads(m.group(0))


def img_block(path: Path) -> dict:
    ext = path.suffix.lower()
    media = {".png": "image/png", ".webp": "image/webp", ".gif": "image/gif"}.get(ext, "image/jpeg")
    return {"type": "image", "source": {"type": "base64", "media_type": media,
                                        "data": base64.b64encode(path.read_bytes()).decode()}}


def plan_video(game: str, note: str, duration: float, frames: list[tuple[float, Path]],
               budget: Budget) -> dict:
    content: list[dict] = [{"type": "text", "text": (
        f"게임 '{game}' 의 녹화 영상(길이 {duration:.1f}초)으로 세로 쇼츠를 만든다.\n"
        f"고객 요청: {note or '없음'}\n"
        "아래는 영상에서 고르게 뽑은 프레임이다. 각 프레임 앞에 시각(초)을 적었다.")}]
    for t, p in frames:
        content.append({"type": "text", "text": f"[{t}초]"})
        content.append(img_block(p))
    content.append({"type": "text", "text": (
        "재미있는 구간을 골라 컷 목록을 짜라.\n"
        f"- 구간 3~8개, 각 2~7초, 합계 {MIN_TOTAL:.0f}~{min(MAX_TOTAL, duration):.0f}초"
        f"(영상이 {MIN_TOTAL:.0f}초보다 짧으면 전체를 쓴다).\n"
        f"- start/end 는 0~{duration:.1f} 사이 초 단위 숫자. 구간끼리 겹치지 않게.\n"
        "- crop_x 는 세로로 자를 때 가로 위치(0=왼쪽, 0.5=가운데, 1=오른쪽). 캐릭터가 화면 안에 오게.\n"
        + BRIEF_RULES + RULES + "\n"
        '형식: {"title": "제목", ' + BRIEF_FMT + ', "segments": [{"start": 0, "end": 3.5, "crop_x": 0.5, '
        '"caption": "자막", "role": "훅", "why": "고른 이유"}]}')})
    return call_claude(content, budget, len(frames))


def plan_images(game: str, note: str, images: list[Path], budget: Budget) -> dict:
    content: list[dict] = [{"type": "text", "text": (
        f"게임 '{game}' 의 이미지 {len(images)}장으로 세로 쇼츠(슬라이드)를 만든다.\n"
        f"고객 요청: {note or '없음'}\n이미지는 0번부터 순서대로다.")}]
    for i, p in enumerate(images):
        content.append({"type": "text", "text": f"[{i}번]"})
        content.append(img_block(p))
    content.append({"type": "text", "text": (
        "이미지를 보여줄 순서와 시간을 짜라.\n"
        f"- 슬라이드 4~10개, 각 2~5초, 합계 {MIN_TOTAL:.0f}~30초. 이미지가 적으면 같은 이미지를 다른 자막으로 다시 써도 된다.\n"
        + BRIEF_RULES + RULES + "\n"
        '형식: {"title": "제목", ' + BRIEF_FMT + ', "slides": [{"image_index": 0, "seconds": 3, '
        '"caption": "자막", "role": "훅", "why": "고른 이유"}]}')})
    return call_claude(content, budget, len(images))


def clean_timeline(plan: dict, duration: float) -> list[dict]:
    """모델이 준 구간을 영상 길이 안으로 자르고, 겹침·너무 짧은 구간을 버린다."""
    segs = []
    for s in plan.get("segments", []):
        try:
            a, b = float(s["start"]), float(s["end"])
        except (KeyError, TypeError, ValueError):
            continue
        a, b = max(0.0, a), min(duration, b)
        if b - a < 1.0:
            continue
        b = min(b, a + 8.0)
        cx = s.get("crop_x", 0.5)
        cx = min(1.0, max(0.0, float(cx))) if isinstance(cx, (int, float)) else 0.5
        segs.append({"in": round(a, 2), "out": round(b, 2), "crop_x": cx,
                     "caption": wrap_caption(humanize(str(s.get("caption", "")))),
                     "role": s.get("role"), "why": s.get("why")})
    out, total = [], 0.0
    for s in segs:
        if any(s["in"] < o["out"] and o["in"] < s["out"] for o in out):
            continue
        if total + (s["out"] - s["in"]) > MAX_TOTAL:
            break
        out.append(s)
        total += s["out"] - s["in"]
    if not out:
        raise WorkerError("쓸 수 있는 구간이 없는 기획이 나왔습니다.")
    return out


def clean_user_timeline(raw: object, duration: float) -> list[dict]:
    """편집 화면에서 온 타임라인. 겹침·순서는 고객 뜻대로 두고 값의 범위만 맞춘다."""
    def num(v: object, lo: float, hi: float, default: float) -> float:
        return min(hi, max(lo, float(v))) if isinstance(v, (int, float)) else default

    out = []
    for s in raw if isinstance(raw, list) else []:
        if not isinstance(s, dict):
            continue
        a = num(s.get("in"), 0.0, duration, 0.0)
        b = num(s.get("out"), 0.0, duration, 0.0)
        if b - a < 0.3:
            continue
        out.append({"in": round(a, 2), "out": round(b, 2),
                    "crop_x": num(s.get("crop_x"), 0.0, 1.0, 0.5),
                    "speed": num(s.get("speed"), 0.25, 4.0, 1.0),
                    "gain_db": num(s.get("gain_db"), -60.0, 12.0, 0.0),
                    "caption": wrap_caption(str(s.get("caption", "")))})
    total = sum(seg_len(s) for s in out)
    if not out or total < 3 or total > 180 or len(out) > 40:
        raise WorkerError("편집본의 길이나 구간 수가 허용 범위를 벗어났습니다.")
    return out


def clean_slides(plan: dict, n_images: int) -> list[dict]:
    out, total = [], 0.0
    for s in plan.get("slides", []):
        try:
            idx, sec = int(s["image_index"]), float(s["seconds"])
        except (KeyError, TypeError, ValueError):
            continue
        if not 0 <= idx < n_images:
            continue
        sec = min(6.0, max(1.5, sec))
        if total + sec > MAX_TOTAL:
            break
        out.append({"image_index": idx, "seconds": round(sec, 2),
                    "caption": wrap_caption(humanize(str(s.get("caption", ""))))})
        total += sec
    if not out:
        raise WorkerError("쓸 수 있는 슬라이드가 없는 기획이 나왔습니다.")
    return out


# ───────────────────────── Supabase ─────────────────────────


class Supabase:
    def __init__(self) -> None:
        self.url = os.environ.get("SUPABASE_URL", "").rstrip("/")
        self.key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")
        if not self.url or not self.key:
            raise WorkerError("SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY 가 설정되지 않았습니다.")

    def _req(self, method: str, path: str, body: bytes | None = None,
             headers: dict | None = None) -> bytes:
        h = {"apikey": self.key, "Authorization": f"Bearer {self.key}"}
        h.update(headers or {})
        req = urllib.request.Request(self.url + path, data=body, method=method, headers=h)
        try:
            with urllib.request.urlopen(req, timeout=600) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            raise WorkerError(f"Supabase {method} {path.split('?')[0]} 오류 {e.code}: "
                              f"{e.read()[:200].decode(errors='replace')}")

    def pending(self, limit: int) -> list[dict]:
        q = ("/rest/v1/service_requests?select=id,game,note,recording_path,image_paths"
             f"&status=eq.{urllib.parse.quote('접수됨')}&auto_status=is.null"
             "&or=(recording_path.not.is.null,image_paths.not.is.null)"
             f"&order=created_at.asc&limit={limit}")
        return json.loads(self._req("GET", q))

    def rerenders(self, limit: int) -> list[dict]:
        q = ("/rest/v1/service_requests?select=id,recording_path,rerender_edit_path"
             f"&rerender_edit_path=not.is.null&order=created_at.asc&limit={limit}")
        return json.loads(self._req("GET", q))

    def patch(self, rid: int, fields: dict, only_if_unclaimed: bool = False) -> list[dict]:
        q = f"/rest/v1/service_requests?id=eq.{rid}"
        if only_if_unclaimed:
            q += "&auto_status=is.null"
        return json.loads(self._req(
            "PATCH", q, json.dumps(fields).encode(),
            {"Content-Type": "application/json", "Prefer": "return=representation"}))

    def download(self, path: str, dest: Path) -> None:
        dest.write_bytes(self._req("GET", f"/storage/v1/object/{BUCKET}/{urllib.parse.quote(path)}"))

    def upload(self, path: str, src: Path, content_type: str) -> None:
        self._req("POST", f"/storage/v1/object/{BUCKET}/{urllib.parse.quote(path)}",
                  src.read_bytes(), {"Content-Type": content_type, "x-upsert": "true"})


# ───────────────────────── 한 건 처리 ─────────────────────────


def process(sb: Supabase, row: dict) -> None:
    rid = row["id"]
    if not sb.patch(rid, {"auto_status": "running", "status": "작업중"}, only_if_unclaimed=True):
        return  # 다른 실행이 먼저 가져감
    print(f"[{rid}] 시작")
    budget = Budget()
    try:
        with tempfile.TemporaryDirectory() as td:
            work = Path(td)
            out = work / "final.mp4"
            edit: dict = {"request_id": rid, "output": {"size": f"{W}x{H}", "fps": FPS},
                          "model": MODEL}
            if row.get("recording_path"):
                src = work / ("source" + (Path(row["recording_path"]).suffix or ".mp4"))
                sb.download(row["recording_path"], src)
                info = probe(src)
                frames = extract_frames(src, info["duration"], work)
                plan = plan_video(row["game"], row.get("note") or "", info["duration"], frames, budget)
                timeline = clean_timeline(plan, info["duration"])
                render_video(src, info, timeline, out, work)
                expected = sum(s["out"] - s["in"] for s in timeline)
                edit.update(source=row["recording_path"], kind="video", timeline=timeline,
                            brief=clean_brief(plan, timeline))
            else:
                paths = [p for p in (row.get("image_paths") or []) if isinstance(p, str)][:12]
                if not paths:
                    raise WorkerError("녹화도 이미지도 없는 신청입니다.")
                images = []
                for i, p in enumerate(paths):
                    raw = work / f"raw_{i}{Path(p).suffix or '.jpg'}"
                    sb.download(p, raw)
                    norm = work / f"img_{i}.jpg"  # API·ffmpeg 가 다루기 쉽게 JPEG 로 통일
                    run(["ffmpeg", "-y", "-v", "error", "-i", str(raw), "-frames:v", "1",
                         "-vf", "scale='min(1600,iw)':-2", "-q:v", "3", str(norm)])
                    images.append(norm)
                plan = plan_images(row["game"], row.get("note") or "", images, budget)
                slides = clean_slides(plan, len(images))
                render_images(images, slides, out, work)
                expected = sum(s["seconds"] for s in slides)
                for sl, raw_sl in zip(slides, plan.get("slides", [])):
                    if isinstance(raw_sl, dict):  # 순서가 같을 때만 맞는 참고용 정보
                        sl.setdefault("role", raw_sl.get("role"))
                        sl.setdefault("why", raw_sl.get("why"))
                edit.update(source=paths, kind="images", slides=slides,
                            brief=clean_brief(plan, slides))

            check = qa(out, expected)
            if not check["passed"]:
                raise WorkerError(f"검수 실패: {json.dumps(check, ensure_ascii=False)}")

            parts = edit.get("timeline") or edit.get("slides") or []
            tone = tone_check([str(p.get("caption", "")) for p in parts]
                              + edit["brief"]["hooks"] + edit["brief"]["titles"])
            if not tone["passed"]:
                print(f"[{rid}] 말투 검사에 걸린 표현: {tone}")
            edit.update(title=str(plan.get("title", ""))[:80], qa=check, tone=tone,
                        cost_krw=round(budget.spent, 1))
            stamp = int(time.time())
            video_path = f"finals/auto-{rid}-{stamp}.mp4"
            edit_path = f"edits/auto-{rid}-{stamp}.json"
            ej = work / "edit.json"
            ej.write_text(json.dumps(edit, ensure_ascii=False, indent=2), encoding="utf-8")
            sb.upload(video_path, out, "video/mp4")
            sb.upload(edit_path, ej, "application/json")
            sb.patch(rid, {"status": "완료", "video_url": video_path, "edit_path": edit_path,
                           "auto_status": "done", "auto_error": None,
                           "auto_cost_krw": round(budget.spent, 1)})
            print(f"[{rid}] 완료 · {check['duration']:.1f}초 · API {budget.spent:.0f}원")
    except Exception as e:  # 한 건 실패가 다음 건을 막지 않게
        msg = str(e)[:300]
        print(f"[{rid}] 실패: {msg}")
        sb.patch(rid, {"status": "접수됨", "auto_status": "failed", "auto_error": msg,
                       "auto_cost_krw": round(budget.spent, 1)})


def rerender(sb: Supabase, row: dict) -> None:
    """고객이 편집 화면에서 고친 타임라인으로 다시 렌더한다. Claude 호출 없음(비용 0)."""
    rid = row["id"]
    print(f"[{rid}] 편집본 다시 렌더")
    try:
        with tempfile.TemporaryDirectory() as td:
            work = Path(td)
            ej = work / "edit.json"
            sb.download(row["rerender_edit_path"], ej)
            edit = json.loads(ej.read_text(encoding="utf-8"))
            src = work / ("source" + (Path(row["recording_path"]).suffix or ".mp4"))
            sb.download(row["recording_path"], src)
            info = probe(src)
            timeline = clean_user_timeline(edit.get("timeline"), info["duration"])
            out = work / "final.mp4"
            render_video(src, info, timeline, out, work)
            check = qa(out, sum(seg_len(s) for s in timeline))
            if not check["passed"]:
                raise WorkerError(f"검수 실패: {json.dumps(check, ensure_ascii=False)}")
            video_path = f"finals/edit-{rid}-{int(time.time())}.mp4"
            sb.upload(video_path, out, "video/mp4")
            sb.patch(rid, {"status": "완료", "video_url": video_path,
                           "edit_path": row["rerender_edit_path"], "rerender_edit_path": None,
                           "auto_error": None})
            print(f"[{rid}] 다시 렌더 완료 · {check['duration']:.1f}초")
    except Exception as e:
        msg = str(e)[:300]
        print(f"[{rid}] 다시 렌더 실패: {msg}")
        # 요청을 비워 같은 편집본을 계속 다시 시도하지 않게 한다. 이전 영상은 그대로 남는다.
        sb.patch(rid, {"rerender_edit_path": None, "auto_error": "편집본 내보내기 실패: " + msg})


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, default=3)
    ap.add_argument("--local", help="DB 없이 이 영상 파일로 렌더만 시험")
    ap.add_argument("--plan-file", help="--local 과 함께: 기획 JSON (segments)")
    ap.add_argument("--out", default="auto_test.mp4")
    a = ap.parse_args()

    if a.local:
        src = Path(a.local).resolve()
        info = probe(src)
        plan = json.loads(Path(a.plan_file).read_text(encoding="utf-8"))
        timeline = (clean_user_timeline(plan["timeline"], info["duration"]) if "timeline" in plan
                    else clean_timeline(plan, info["duration"]))
        with tempfile.TemporaryDirectory() as td:
            out = Path(a.out).resolve()
            render_video(src, info, timeline, out, Path(td))
        print(json.dumps(qa(out, sum(seg_len(s) for s in timeline)), ensure_ascii=False))
        return 0

    missing = [k for k in ("SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY") if not os.environ.get(k)]
    if missing:
        # 키를 아직 안 넣은 상태에서 5분마다 실패 알림이 가지 않게 조용히 끝낸다.
        print("설정 안 된 키: " + ", ".join(missing) + " — 아무것도 하지 않고 끝냅니다.")
        return 0

    sb = Supabase()
    rows = sb.pending(a.limit)
    print(f"대기 중인 신청 {len(rows)}건")
    for row in rows:
        process(sb, row)
    again = sb.rerenders(a.limit)
    print(f"다시 렌더할 편집본 {len(again)}건")
    for row in again:
        if row.get("recording_path"):
            rerender(sb, row)
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except WorkerError as e:
        print(f"오류: {e}")
        sys.exit(1)
