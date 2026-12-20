"""신청 자동 제작 워커 (12/15).

사이트(/youtube/request)로 들어온 신청 중 녹화 영상이나 이미지가 붙은 것을 골라
기획(컷·자막) → 렌더 → 검수 → 업로드까지 사람 없이 돌린다. GitHub Actions 가
5분마다 실행한다(.github/workflows/youtube-auto-video.yml).

yt_pipeline(트렌드 수집부터 하는 8단계, 사람 승인 지점 있음)과는 별개의 경로다.
여기서는 고객이 올린 소스 하나를 보고, Claude API 한 번으로 컷과 자막을 정한다. 12/17: 사이트가 받아 둔
"이 게임의 인기 쇼츠 요약"(길이·제목 형식, YouTube Data API)이 있으면 기획의 근거로 함께 준다.
내레이션은 넣지 않는다. 음악은 고객이 기획안에서 직접 올리고 쓸 권리를 확인한 파일만 넣는다. 그 밖에는 게임 원음 + 자막.

표준 라이브러리 + ffmpeg/ffprobe 만 쓴다.

  python youtube/auto/worker.py                 # 대기 중인 신청 처리 (환경변수 필요)
  python youtube/auto/worker.py --local a.mp4 --plan-file plan.json --out out.mp4
                                                # API·DB 없이 렌더만 시험
"""

from __future__ import annotations

import argparse
import base64
import hashlib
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
MAX_OUT_TOKENS = 4200  # 12/16: 컷 목록과 함께 기획안(brief)도 받는다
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


# 12/16: 기획안에서 고르는 화면 형식과 자막 스타일.
FORMATS = ("crop", "bar_black", "bar_white", "blur")
CAPTION_STYLES = ("outline", "yellow", "box")


# 12/17: 고객이 기획안에서 직접 올린 배경 음악. "쓸 권리가 있다"고 확인한 파일만 넣는다.
MUSIC_PATH = re.compile(r"^audio/\d+-[\w.\-가-힣]+\.(mp3|m4a|wav|aac|ogg)$", re.I)
MUSIC_VOLUME = 0.25  # 게임 소리 아래에 깔리는 크기
MUSIC_FADE = 1.0     # 끝에서 줄이는 시간(초)


# 12/21: 공개 음악 검색(Openverse)에서 고른 곡. 사이트가 보낸 주소는 쓰지 않고, 곡 id 로 Openverse 에 다시 물어
# 파일 주소와 라이선스를 확인한 뒤 받는다. 영상에 깔 수 있는 라이선스(CC0·퍼블릭 도메인·CC BY)만 받는다.
TRACK_ID_RE = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")
TRACK_LICENSES = ("cc0", "pdm", "by")
TRACK_API = "https://api.openverse.org/v1/audio/"
TRACK_MAX_BYTES = 40 * 1024 * 1024


def clean_track(raw: object) -> dict | None:
    t = raw if isinstance(raw, dict) else {}
    if not (isinstance(t.get("id"), str) and TRACK_ID_RE.match(t["id"]) and t.get("license") in TRACK_LICENSES):
        return None
    txt = lambda v, n: re.sub(r"[\x00-\x1f]", " ", str(v or "")).strip()[:n]
    url = lambda v, n: v if isinstance(v, str) and v.startswith("https://") and len(v) <= n else ""
    return {"id": t["id"], "title": txt(t.get("title"), 100), "creator": txt(t.get("creator"), 80),
            "license": t["license"], "version": txt(t.get("version"), 8),
            "license_url": url(t.get("license_url"), 200), "page": url(t.get("page"), 300)}


def fetch_track(track: dict, dest: Path) -> None:
    """Openverse 에서 곡 정보를 다시 읽어 라이선스를 확인하고 파일을 받는다. 안 되면 WorkerError."""
    head = {"User-Agent": "cutscene-youtube/1.0", "Accept": "application/json"}
    try:
        with urllib.request.urlopen(urllib.request.Request(TRACK_API + track["id"] + "/", headers=head), timeout=30) as r:
            info = json.loads(r.read().decode("utf-8"))
    except (urllib.error.URLError, ValueError, TimeoutError) as e:
        raise WorkerError(f"음악 정보를 읽지 못함: {e}")
    if info.get("license") not in TRACK_LICENSES:
        raise WorkerError(f"영상에 넣을 수 없는 라이선스: {info.get('license')}")
    src = str(info.get("url") or "")
    if not src.startswith("https://"):
        raise WorkerError("음악 파일 주소가 없음")
    try:
        with urllib.request.urlopen(urllib.request.Request(src, headers={"User-Agent": head["User-Agent"]}), timeout=120) as r:
            data = r.read(TRACK_MAX_BYTES + 1)
    except (urllib.error.URLError, TimeoutError) as e:
        raise WorkerError(f"음악 파일을 받지 못함: {e}")
    if len(data) > TRACK_MAX_BYTES or len(data) < 10_000:
        raise WorkerError(f"음악 파일 크기가 맞지 않음: {len(data)}바이트")
    dest.write_bytes(data)
    audio_duration(dest)  # 소리 파일이 아니면 여기서 오류가 난다


def add_music(sb: "Supabase", out: Path, choice: object, work: Path) -> str:
    """완성 영상에 음악을 깐다. 고객이 올린 파일이 먼저이고, 없으면 공개 음악에서 고른 곡을 받는다.
    돌려주는 값: "upload", "track", 넣지 않았으면 ""."""
    c = clean_choice(choice)
    path = c.get("music_path")
    kind = ""
    if path:
        src = work / ("music" + Path(path).suffix.lower())
        sb.download(path, src)
        kind = "upload"
    elif c.get("track"):
        src = work / "music_track.mp3"
        try:
            fetch_track(c["track"], src)
        except (WorkerError, subprocess.CalledProcessError) as e:
            print(f"공개 음악을 넣지 못함({c['track']['id']}): {str(e)[:200]}")
            return ""
        kind = "track"
    else:
        return ""
    info = probe(out)
    dur = info["duration"]
    fade = f"volume={MUSIC_VOLUME},afade=t=out:st={max(0.0, dur - MUSIC_FADE):.2f}:d={MUSIC_FADE}"
    if info["has_audio"]:
        fc = f"[1:a]{fade}[m];[0:a][m]amix=inputs=2:duration=first:dropout_transition=0:normalize=0[a]"
    else:
        fc = f"[1:a]{fade}[a]"
    mixed = work / "final_music.mp4"
    run(["ffmpeg", "-y", "-v", "error", "-i", str(out), "-stream_loop", "-1", "-i", str(src),
         "-filter_complex", fc, "-map", "0:v", "-map", "[a]", "-c:v", "copy",
         "-c:a", "aac", "-b:a", "192k", "-t", f"{dur:.3f}", "-movflags", "+faststart", str(mixed)])
    mixed.replace(out)
    return kind


def clean_choice(raw: object) -> dict:
    """고객이 고른(또는 추천된) 형식·자막 스타일. 모르는 값은 기본값으로 돌린다."""
    c = raw if isinstance(raw, dict) else {}
    return {"format": c.get("format") if c.get("format") in FORMATS else "crop",
            "caption_style": c.get("caption_style") if c.get("caption_style") in CAPTION_STYLES else "outline",
            "bgm": str(c.get("bgm", ""))[:120],
            **({"music_path": c["music_path"], "music_ok": True}
               if c.get("music_ok") is True and isinstance(c.get("music_path"), str)
               and MUSIC_PATH.match(c["music_path"]) else {}),
            **({"voice": v} if (v := clean_voice(c.get("voice"))) else {}),
            **({"track": t} if (t := clean_track(c.get("track"))) else {})}


# ───────────────────────── 내레이션 TTS (12/20) ─────────────────────────
# 고객이 기획안에서 고른 일레븐랩스 목소리로 컷마다 자막 문장을 읽어 영상에 섞는다.
# 키(ELEVENLABS_API_KEY)는 워커 환경에만 둔다. 키가 없으면 내레이션 없이 만들고 그 사실을 edit 에 적는다.
# 글자 수만큼 과금되므로 신청 1건의 글자 수 상한(TTS_MAX_CHARS)을 넘으면 만들지 않는다.

VOICE_ID_RE = re.compile(r"^[A-Za-z0-9]{10,40}$")
VOICE_OWNER_RE = re.compile(r"^[A-Za-z0-9]{16,80}$")
TTS_BASE = os.environ.get("ELEVENLABS_API_BASE", "https://api.elevenlabs.io").rstrip("/")
TTS_MODEL = os.environ.get("ELEVENLABS_MODEL", "eleven_multilingual_v2")
TTS_MAX_CHARS = int(os.environ.get("TTS_MAX_CHARS", "600"))
TTS_MAX_SPEED = 1.35   # 컷보다 긴 음성은 이만큼까지만 빠르게 한다. 그래도 길면 컷 끝에서 줄인다
TTS_GAP = 0.15         # 컷 시작에서 음성을 띄우는 시간(초)


def clean_voice(raw: object) -> dict | None:
    v = raw if isinstance(raw, dict) else {}
    if not (isinstance(v.get("id"), str) and VOICE_ID_RE.match(v["id"])
            and isinstance(v.get("owner"), str) and VOICE_OWNER_RE.match(v["owner"])):
        return None
    return {"id": v["id"], "owner": v["owner"], "name": re.sub(r"[\x00-\x1f]", " ", str(v.get("name", "")))[:60]}


def audio_duration(path: Path) -> float:
    out = run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)])
    try:
        return float(out.strip())
    except ValueError:
        raise WorkerError("합성된 음성의 길이를 읽지 못했습니다.")


def tts_request(path: str, body: dict, key: str, accept: str) -> bytes:
    req = urllib.request.Request(
        TTS_BASE + path, data=json.dumps(body).encode("utf-8"), method="POST",
        headers={"xi-api-key": key, "Content-Type": "application/json", "Accept": accept})
    try:
        with urllib.request.urlopen(req, timeout=90) as r:
            return r.read()
    except urllib.error.HTTPError as e:
        raise WorkerError(f"ElevenLabs 오류 {e.code}: {e.read()[:300].decode(errors='replace')}")


def tts_line(text: str, voice: dict, key: str, state: dict) -> bytes:
    """한 문장을 mp3 로 받는다. 라이브러리 목소리가 계정에 없어 실패하면 한 번 추가한 뒤 다시 시도한다."""
    path = f"/v1/text-to-speech/{state.get('voice_id', voice['id'])}?output_format=mp3_44100_128"
    body = {"text": text, "model_id": TTS_MODEL}
    try:
        return tts_request(path, body, key, "audio/mpeg")
    except WorkerError:
        if state.get("added"):
            raise
        state["added"] = True
        added = json.loads(tts_request(f"/v1/voices/add/{voice['owner']}/{voice['id']}",
                                       {"new_name": ("CUTSCENE " + voice["name"])[:60]}, key, "application/json"))
        state["voice_id"] = str(added.get("voice_id") or voice["id"])
        return tts_request(f"/v1/text-to-speech/{state['voice_id']}?output_format=mp3_44100_128", body, key, "audio/mpeg")


def add_voice(out: Path, items: list[tuple[float, float, str]], choice: object, work: Path) -> dict | None:
    """완성 영상에 내레이션을 섞는다. items 는 (시작, 끝, 자막) 목록. 목소리를 고르지 않았으면 None."""
    voice = clean_choice(choice).get("voice")
    if not voice:
        return None
    lines = [(a, b, " ".join(str(t).split())) for a, b, t in items if str(t).strip() and b - a >= 0.6]
    chars = sum(len(t) for _, _, t in lines)
    note = {"name": voice["name"], "chars": chars, "model": TTS_MODEL, "status": "skipped"}
    key = os.environ.get("ELEVENLABS_API_KEY", "")
    if not key:
        return {**note, "reason": "음성 합성 키가 등록되지 않아 내레이션 없이 만들었습니다."}
    if not lines:
        return {**note, "reason": "읽을 자막이 없습니다."}
    if chars > TTS_MAX_CHARS:
        return {**note, "reason": f"자막이 {chars}자로 상한 {TTS_MAX_CHARS}자를 넘어 내레이션을 만들지 않았습니다."}
    state: dict = {}
    clips: list[tuple[float, Path]] = []
    trimmed = 0
    try:
        for i, (a, b, text) in enumerate(lines):
            raw = work / f"tts_{i}.mp3"
            raw.write_bytes(tts_line(text, voice, key, state))
            dur = audio_duration(raw)
            slot = max(0.4, (b - a) - TTS_GAP)
            speed = min(TTS_MAX_SPEED, max(1.0, dur / slot))
            af = [atempo_chain(speed).rstrip(",")] if speed > 1.01 else []
            if dur / speed > slot + 0.05:  # 빠르게 해도 컷보다 길면 컷 끝에서 줄인다
                trimmed += 1
                af.append(f"atrim=0:{slot:.2f},afade=t=out:st={max(0.0, slot - 0.15):.2f}:d=0.15")
            fit = work / f"tts_{i}.wav"
            run(["ffmpeg", "-y", "-v", "error", "-i", str(raw), *(["-af", ",".join(af)] if af else []),
                 "-ar", "44100", "-ac", "2", str(fit)])
            clips.append((a + TTS_GAP, fit))
    except WorkerError as e:
        return {**note, "status": "failed", "reason": str(e)[:200]}

    info = probe(out)
    inputs: list[str] = []
    parts = []
    for i, (start, p) in enumerate(clips):
        inputs += ["-i", str(p)]
        parts.append(f"[{i + 1}:a]adelay={int(start * 1000)}:all=1[v{i}]")
    mix = "".join(f"[v{i}]" for i in range(len(clips)))
    parts.append(f"{mix}amix=inputs={len(clips)}:duration=longest:dropout_transition=0:normalize=0,volume=1.6[voice]")
    if info["has_audio"]:
        # 음성이 나오는 동안 게임 소리를 눌러 준다(사이드체인).
        parts.append("[voice]asplit=2[vk][vm]")
        parts.append("[0:a][vk]sidechaincompress=threshold=0.03:ratio=10:attack=15:release=350[duck]")
        parts.append("[duck][vm]amix=inputs=2:duration=first:dropout_transition=0:normalize=0[a]")
    else:
        parts.append("[voice]anull[a]")
    mixed = work / "final_voice.mp4"
    run(["ffmpeg", "-y", "-v", "error", "-i", str(out), *inputs, "-filter_complex", ";".join(parts),
         "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k",
         "-t", f"{info['duration']:.3f}", "-movflags", "+faststart", str(mixed)])
    mixed.replace(out)
    return {**note, "status": "done", "lines": len(clips), "trimmed": trimmed}


# ───────────────────────── 효과음 (12/20) ─────────────────────────
# 컷마다 고른 효과음을 컷 시작에 얹는다. 효과음은 config/sfx_library.json 의 목록을 ElevenLabs 효과음 API 로
# 한 번씩만 만들어 저장소(sfx/<id>.mp3)에 두고 다시 쓴다. 만들 때만 크레딧이 들고, 영상마다 드는 비용은 없다.

SFX_ID_RE = re.compile(r"^[a-z0-9_]{2,20}$")
SFX_FILE = Path(__file__).resolve().parent.parent / "config" / "sfx_library.json"
SFX_VOLUME = 0.7
SFX_RETRY_SEC = 3600  # 만들기에 실패하면 이만큼 지난 뒤에 다시 해 본다


def sfx_library() -> list[dict]:
    try:
        raw = json.loads(SFX_FILE.read_text(encoding="utf-8")).get("effects", [])
    except (OSError, ValueError):
        return []
    out = []
    for e in raw if isinstance(raw, list) else []:
        if isinstance(e, dict) and isinstance(e.get("id"), str) and SFX_ID_RE.match(e["id"]) and e.get("prompt"):
            out.append({"id": e["id"], "ko": str(e.get("ko", e["id"]))[:30], "en": str(e.get("en", e["id"]))[:30],
                        "prompt": str(e["prompt"])[:300],
                        "seconds": min(5.0, max(0.5, float(e.get("seconds", 1.0))))})
    return out[:24]


def ensure_sfx(sb: "Supabase") -> None:
    """목록에 있는데 저장소에 없는 효과음을 만든다. 기획안 화면이 읽을 표시(status/sfx.json)도 남긴다."""
    lib = sfx_library()
    if not lib:
        return
    state: dict = {}
    try:
        with tempfile.TemporaryDirectory() as td:
            f = Path(td) / "sfx.json"
            sb.download("status/sfx.json", f)
            state = json.loads(f.read_text(encoding="utf-8"))
    except (WorkerError, ValueError, OSError):
        state = {}
    have = {e.get("id") for e in state.get("available", []) if isinstance(e, dict)}
    missing = [e for e in lib if e["id"] not in have]
    if not missing:
        return
    key = os.environ.get("ELEVENLABS_API_KEY", "")
    if not key or time.time() - float(state.get("tried_at", 0)) < SFX_RETRY_SEC:
        return
    error = ""
    for e in missing:
        try:
            if not sb.exists(f"sfx/{e['id']}.mp3"):
                audio = tts_request("/v1/sound-generation?output_format=mp3_44100_128",
                                    {"text": e["prompt"], "duration_seconds": e["seconds"], "prompt_influence": 0.5},
                                    key, "audio/mpeg")
                sb.upload_bytes(f"sfx/{e['id']}.mp3", audio, "audio/mpeg")
                print(f"효과음 만듦: {e['id']}")
            have.add(e["id"])
        except WorkerError as err:
            error = str(err)[:200]
            print(f"효과음 만들기 실패({e['id']}): {error}")
            break
    sb.upload_bytes("status/sfx.json", json.dumps({
        "available": [{k: e[k] for k in ("id", "ko", "en", "seconds")} for e in lib if e["id"] in have],
        "tried_at": time.time(), "error": error,
        "checked_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}, ensure_ascii=False).encode(), "application/json")


def sfx_items(parts: list[dict]) -> list[tuple[float, str]]:
    """컷(또는 슬라이드) 목록에서 (결과 영상 기준 시작 시각, 효과음 id)를 뽑는다."""
    items, t = [], 0.0
    for p in parts:
        if isinstance(p.get("sfx"), str) and SFX_ID_RE.match(p["sfx"]):
            items.append((t, p["sfx"]))
        t += seg_len(p) if "in" in p else float(p.get("seconds", 0))
    return items


def add_sfx(sb: "Supabase", out: Path, items: list[tuple[float, str]], work: Path) -> int:
    """고른 효과음을 컷 시작에 얹는다. 저장소에 없는 효과음은 건너뛴다. 얹은 개수를 돌려준다."""
    files: dict[str, Path] = {}
    use: list[tuple[float, Path]] = []
    for start, sid in items[:40]:
        if sid not in files:
            dest = work / f"sfx_{sid}.mp3"
            try:
                sb.download(f"sfx/{sid}.mp3", dest)
            except WorkerError:
                continue
            files[sid] = dest
        use.append((start, files[sid]))
    if not use:
        return 0
    info = probe(out)
    inputs: list[str] = []
    parts = []
    for i, (start, p) in enumerate(use):
        inputs += ["-i", str(p)]
        parts.append(f"[{i + 1}:a]volume={SFX_VOLUME},adelay={int(start * 1000)}:all=1[s{i}]")
    base = "[0:a]" if info["has_audio"] else ""
    mix = base + "".join(f"[s{i}]" for i in range(len(use)))
    n = len(use) + (1 if info["has_audio"] else 0)
    parts.append(f"{mix}amix=inputs={n}:duration={'first' if info['has_audio'] else 'longest'}:dropout_transition=0:normalize=0[a]")
    mixed = work / "final_sfx.mp4"
    run(["ffmpeg", "-y", "-v", "error", "-i", str(out), *inputs, "-filter_complex", ";".join(parts),
         "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k",
         "-t", f"{info['duration']:.3f}", "-movflags", "+faststart", str(mixed)])
    mixed.replace(out)
    return len(use)


def caption_items(parts: list[dict]) -> list[tuple[float, float, str]]:
    """컷(또는 슬라이드) 목록에서 결과 영상 기준의 (시작, 끝, 자막)을 만든다."""
    items, t = [], 0.0
    for p in parts:
        d = seg_len(p) if "in" in p else float(p.get("seconds", 0))
        items.append((t, t + d, str(p.get("caption", ""))))
        t += d
    return items


def write_ass(items: list[tuple[float, float, str]], path: Path, choice: dict | None = None,
              bar_h: int = 0, title: str = "") -> None:
    """자막 파일을 쓴다. 위아래 띠가 있는 형식이면 자막은 아래 띠에, 제목은 위 띠에 놓는다."""
    choice = clean_choice(choice)
    style, fmt = choice["caption_style"], choice["format"]
    in_bar = fmt in ("bar_black", "bar_white") and bar_h >= 260
    on_white = in_bar and fmt == "bar_white"
    margin_v = max(60, int(bar_h / 2 - 95)) if in_bar else 420
    fmt_line = ("Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, "
                "Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, "
                "Alignment, MarginL, MarginR, MarginV, Encoding\n")
    if style == "yellow":   # 노란 굵은 글자 + 검은 외곽선
        cap = f"Noto Sans CJK KR,80,&H0000E5FF,&H0000E5FF,&H00000000,&H80000000,1,0,0,0,100,100,0,0,1,7,1,2,40,40,{margin_v},1"
    elif style == "box":    # 검은 박스 안의 흰 글자
        cap = f"Noto Sans CJK KR,72,&H00FFFFFF,&H00FFFFFF,&HA0000000,&HA0000000,1,0,0,0,100,100,0,0,3,14,0,2,40,40,{margin_v},1"
    elif on_white:          # 하얀 띠 위: 어두운 글자
        cap = f"Noto Sans CJK KR,76,&H00101010,&H00101010,&H00FFFFFF,&H00FFFFFF,1,0,0,0,100,100,0,0,1,2,0,2,40,40,{margin_v},1"
    else:                   # 기본: 흰 글자 + 검은 외곽선
        cap = f"Noto Sans CJK KR,76,&H00FFFFFF,&H00FFFFFF,&H00000000,&H80000000,1,0,0,0,100,100,0,0,1,6,1,2,40,40,{margin_v},1"
    ink = "&H00101010" if on_white else "&H00FFFFFF"
    edge = "&H00FFFFFF" if on_white else "&H00000000"
    ttl = (f"Noto Sans CJK KR,62,{ink},{ink},{edge},&H80000000,1,0,0,0,100,100,0,0,1,"
           f"{2 if on_white else 4},0,8,50,50,{max(60, int(bar_h / 2 - 80))},1")
    head = ("[Script Info]\nScriptType: v4.00+\n"
            f"PlayResX: {W}\nPlayResY: {H}\nWrapStyle: 2\n\n[V4+ Styles]\n" + fmt_line
            + f"Style: Default,{cap}\nStyle: Title,{ttl}\n\n"
            "[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n")
    lines = []
    total = max((e for _, e, _ in items), default=0)
    if in_bar and title.strip() and total > 0:
        safe_t = wrap_caption(title).replace("{", "(").replace("}", ")").replace("\n", "\\N")
        lines.append(f"Dialogue: 0,{ass_time(0)},{ass_time(total)},Title,,0,0,0,,{safe_t}")
    for start, end, text in items:
        if not text:
            continue
        safe = text.replace("{", "(").replace("}", ")").replace("\n", "\\N")
        lines.append(f"Dialogue: 1,{ass_time(start)},{ass_time(end)},Default,,0,0,0,,{safe}")
    path.write_text(head + "\n".join(lines) + "\n", encoding="utf-8")


def frame_filter(fmt: str, i: int, cx: float = 0.5) -> str:
    """한 구간의 화면을 1080×1920 에 넣는 필터. 끝에 라벨은 붙이지 않는다."""
    if fmt in ("bar_black", "bar_white"):
        color = "white" if fmt == "bar_white" else "black"
        return (f"scale={W}:{H}:force_original_aspect_ratio=decrease,"
                f"pad={W}:{H}:(ow-iw)/2:(oh-ih)/2:color={color}")
    if fmt == "blur":
        return (f"split[bg{i}][fg{i}];[bg{i}]scale={W}:{H}:force_original_aspect_ratio=increase,"
                f"crop={W}:{H},boxblur=24:4,eq=brightness=-0.12[bb{i}];"
                f"[fg{i}]scale={W}:{H}:force_original_aspect_ratio=decrease[ff{i}];"
                f"[bb{i}][ff{i}]overlay=(W-w)/2:(H-h)/2")
    return (f"scale={W}:{H}:force_original_aspect_ratio=increase,"
            f"crop={W}:{H}:(iw-{W})*{cx}:(ih-{H})/2")


def bar_height(w: int, h: int) -> int:
    """가로를 1080 에 맞춰 넣었을 때 위(아래) 띠 한쪽의 높이."""
    fit_h = min(H, round(W * h / max(w, 1)))
    return max(0, (H - fit_h) // 2)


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


def color_filter(seg: dict) -> str:
    """컷의 밝기·대비·채도. 편집 화면 미리보기(CSS brightness → contrast → saturate)와 같은 식으로 계산한다."""
    b, c, sa = (float(seg.get(k, 1.0)) for k in ("bright", "contrast", "sat"))
    if abs(b - 1) < 0.005 and abs(c - 1) < 0.005 and abs(sa - 1) < 0.005:
        return ""
    lut = f"'clip((val*{b:.3f}/255-0.5)*{c:.3f}+0.5,0,1)*255'"
    m = [0.213 + 0.787 * sa, 0.715 - 0.715 * sa, 0.072 - 0.072 * sa,
         0.213 - 0.213 * sa, 0.715 + 0.285 * sa, 0.072 - 0.072 * sa,
         0.213 - 0.213 * sa, 0.715 - 0.715 * sa, 0.072 + 0.928 * sa]
    names = ("rr", "rg", "rb", "gr", "gg", "gb", "br", "bg", "bb")
    mix = ":".join(f"{n}={v:.4f}" for n, v in zip(names, m))
    return f"format=gbrp,lutrgb=r={lut}:g={lut}:b={lut},colorchannelmixer={mix},format=yuv420p,"


def render_video(src: Path, info: dict, timeline: list[dict], out: Path, workdir: Path,
                 choice: dict | None = None, title: str = "") -> None:
    choice = clean_choice(choice)
    fmt = choice["format"]
    bars = detect_crop(src, info)
    m = re.match(r"crop=(\d+):(\d+):", bars)
    sw, sh = (int(m.group(1)), int(m.group(2))) if m else (info["width"], info["height"])
    subs, t = [], 0.0
    for seg in timeline:
        d = seg_len(seg)
        subs.append((t, t + d, seg["caption"]))
        t += d
    write_ass(subs, workdir / "subs.ass", choice, bar_height(sw, sh), title)

    parts, labels = [], ""
    for i, seg in enumerate(timeline):
        cx = seg.get("crop_x", 0.5)
        speed = seg.get("speed", 1.0)
        gain = seg.get("gain_db", 0.0)
        parts.append(
            f"[0:v]trim=start={seg['in']}:end={seg['out']},setpts=(PTS-STARTPTS)/{speed},{bars}{color_filter(seg)}"
            f"{frame_filter(fmt, i, cx)},fps={FPS},setsar=1[v{i}]"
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


def render_images(images: list[Path], slides: list[dict], out: Path, workdir: Path,
                  choice: dict | None = None, title: str = "") -> None:
    choice = clean_choice(choice)
    fmt = choice["format"]
    first = probe_image(images[slides[0]["image_index"]]) if slides else (W, H)
    subs, t = [], 0.0
    cmd = ["ffmpeg", "-y", "-v", "error"]
    parts, labels = [], ""
    for i, s in enumerate(slides):
        d = s["seconds"]
        subs.append((t, t + d, s["caption"]))
        t += d
        cmd += ["-loop", "1", "-t", str(d), "-i", str(images[s["image_index"]])]
        parts.append(
            f"[{i}:v]{frame_filter(fmt, i)},fps={FPS},setsar=1,format=yuv420p[v{i}]"
        )
        labels += f"[v{i}]"
    write_ass(subs, workdir / "subs.ass", choice, bar_height(*first), title)
    parts.append(f"{labels}concat=n={len(slides)}:v=1:a=0[vc]")
    parts.append("[vc]subtitles=subs.ass[vo]")
    cmd += ["-f", "lavfi", "-t", str(t), "-i", "anullsrc=r=48000:cl=stereo",
            "-filter_complex", ";".join(parts), "-map", "[vo]", "-map", f"{len(slides)}:a",
            *ENCODE, "-shortest", str(out)]
    run(cmd, cwd=workdir)


def probe_image(path: Path) -> tuple[int, int]:
    try:
        w, h = run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                    "stream=width,height", "-of", "csv=p=0", str(path)]).strip().split(",")[:2]
        return int(w), int(h)
    except Exception:
        return W, H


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
    "- post: 올릴 때 쓸 글. description 은 유튜브 설명란에 넣을 2~3문장(영상에 실제로 나오는 내용만), "
    "hashtags 는 # 없이 낱말만 5~8개(게임 이름, 장르, 쇼츠), caption 은 인스타그램 릴스에 쓸 1~2문장. 자막과 같은 말투 규칙을 따른다.\n"
    "- checks: 올리기 전에 사람이 확인할 것 2~3개(예: 음악 저작권, 닉네임 노출).\n"
    "- 각 구간(또는 슬라이드)에는 role(훅/전개/전환/마무리 중 하나)과 why(이 장면을 고른 이유 한 문장)를 단다.\n"
)
BRIEF_FMT = ('"brief": {"concept": "", "audience": "", "hooks": ["", "", ""], "titles": ["", "", ""], '
             '"thumbnail": "", "post": {"description": "", "hashtags": ["", "", "", "", ""], "caption": ""}, "checks": ["", ""]}, '
             '"options": {"format": {"pick": "crop", "why": ""}, "caption_style": {"pick": "outline", "why": ""}, '
             '"bgm": [{"mood": "", "why": ""}, {"mood": "", "why": ""}, {"mood": "", "why": ""}]}')
OPTION_RULES = (
    "만드는 방식도 추천한다(options). 고객이 기획안 화면에서 이 가운데 고른다.\n"
    "- format.pick: crop(세로로 꽉 채워 자르기) / bar_black(원본을 자르지 않고 넣고 위아래 검정 띠) / "
    "bar_white(위아래 하양 띠) / blur(원본을 자르지 않고 넣고 뒤를 흐린 화면으로 채움) 중 하나. "
    "화면 좌우의 정보(점수판, 메뉴)가 중요하면 crop 이 아닌 것을 고른다. why 에 이유 한 문장.\n"
    "- caption_style.pick: outline(흰 글자에 검은 외곽선) / yellow(노란 굵은 글자) / box(검은 박스 자막) 중 하나와 이유.\n"
    "- bgm: 어울리는 배경 음악 분위기 3개. mood 는 장르·빠르기·느낌을 한 줄로, why 는 이유 한 문장. "
    "특정 곡 제목이나 가수 이름은 쓰지 않는다.\n"
)


def clean_options(plan: dict) -> dict:
    o = plan.get("options") if isinstance(plan.get("options"), dict) else {}

    def pick(key: str, allowed: tuple, default: str) -> dict:
        v = o.get(key) if isinstance(o.get(key), dict) else {}
        return {"pick": v.get("pick") if v.get("pick") in allowed else default,
                "why": str(v.get("why", "")).strip()[:160]}

    bgm = [{"mood": str(b.get("mood", "")).strip()[:100], "why": str(b.get("why", "")).strip()[:160]}
           for b in (o.get("bgm") if isinstance(o.get("bgm"), list) else []) if isinstance(b, dict)]
    return {"format": pick("format", FORMATS, "crop"),
            "caption_style": pick("caption_style", CAPTION_STYLES, "outline"),
            "bgm": [b for b in bgm if b["mood"]][:3]}
ROLES = ("훅", "전개", "전환", "마무리")


def clean_brief(plan: dict, parts: list[dict]) -> dict:
    """모델이 준 기획안을 글자 수·개수 범위로 맞춘다. flow 는 실제로 쓴 구간과 같은 순서다."""
    b = plan.get("brief") if isinstance(plan.get("brief"), dict) else {}

    def text(v: object, n: int) -> str:
        return str(v).strip()[:n] if isinstance(v, (str, int, float)) else ""

    def texts(v: object, n: int, count: int) -> list[str]:
        return [t for t in (text(x, n) for x in (v if isinstance(v, list) else [])) if t][:count]

    post = b.get("post") if isinstance(b.get("post"), dict) else {}

    return {
        "concept": text(b.get("concept"), 200),
        "audience": text(b.get("audience"), 200),
        "hooks": texts(b.get("hooks"), 80, 3),
        "titles": texts(b.get("titles"), 60, 3),
        "thumbnail": text(b.get("thumbnail"), 200),
        "checks": texts(b.get("checks"), 120, 4),
        "post": {"description": text(post.get("description"), 400),
                 "hashtags": [re.sub(r"[#\s]", "", h)[:30] for h in texts(post.get("hashtags"), 40, 10) if re.sub(r"[#\s]", "", h)],
                 "caption": text(post.get("caption"), 300)},
        "trend": {k: text((b.get("trend") or {}).get(k) if isinstance(b.get("trend"), dict) else "", 200)
                  for k in ("length", "title", "edit", "sound")},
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



# ───────────────────────── 트렌드 근거 (12/17) ─────────────────────────
# 사이트가 신청을 받을 때 YouTube Data API 로 받아 둔 "이 게임의 인기 쇼츠 요약"(web/src/lib/game-trend.ts)을 읽는다.
# 길이·제목 형식 같은 숫자만 있다. 컷 템포·자막 모양·음악 분위기는 API 로 알 수 없어, 사람이 승인한 뒤 vidIQ 로
# 관찰해 모은 요약(config/style_trend.json)이 있을 때만 쓴다. 둘 다 없으면 예전처럼 올린 화면만 보고 쓴다.

TREND_MAX_AGE = 7 * 86400
STYLE_FILE = Path(__file__).resolve().parent.parent / "config" / "style_trend.json"


def trend_path(game: str) -> str:
    return "trend/" + hashlib.sha1(" ".join(game.split()).encode("utf-8")).hexdigest() + ".json"


def load_style() -> dict | None:
    """인기 쇼츠의 편집·소리 스타일 요약. 파일이 없거나 본 영상이 없으면 None."""
    try:
        raw = json.loads(STYLE_FILE.read_text(encoding="utf-8"))
        if not isinstance(raw, dict) or int(raw.get("videos", 0)) < 1:
            return None
        return {"videos": int(raw["videos"]), "cut_sec": float(raw.get("cut_sec", 0)),
                "caption": str(raw.get("caption", ""))[:80], "music": str(raw.get("music", ""))[:80],
                "collected_at": str(raw.get("collected_at", ""))[:10]}
    except (OSError, ValueError, TypeError):
        return None


def load_trend(sb: "Supabase | None", game: str, work: Path) -> dict | None:
    """이 게임의 인기 쇼츠 요약. 없거나 7일이 넘었거나 영상이 5개 미만이면 None."""
    if sb is None:
        return None
    try:
        dest = work / "trend.json"
        sb.download(trend_path(game), dest)
        t = json.loads(dest.read_text(encoding="utf-8"))
        at = time.mktime(time.strptime(str(t.get("fetched_at", ""))[:19], "%Y-%m-%dT%H:%M:%S")) - time.timezone
        d = t.get("duration") or {}
        if time.time() - at > TREND_MAX_AGE or int(t.get("count", 0)) < 5 or not d.get("median"):
            return None
        ti = t.get("title") or {}
        return {
            "days": int(t.get("days", 14)), "count": int(t["count"]), "fetched_at": str(t["fetched_at"])[:19],
            "source": "YouTube Data API v3",
            "duration": {k: int(d.get(k, 0)) for k in ("median", "p25", "p75")},
            "title": {k: int(ti.get(k, 0)) for k in ("median_len", "with_number_pct", "with_question_pct", "with_hashtag_pct")},
            "tags": [str(x)[:30] for x in (t.get("tags") or [])][:8],
            "top": [{"title": str(v.get("title", ""))[:100], "url": str(v.get("url", "")),
                     "views": int(v.get("views", 0)), "seconds": int(v.get("seconds", 0))}
                    for v in (t.get("top") or []) if isinstance(v, dict)][:5],
        }
    except (WorkerError, OSError, ValueError, TypeError, KeyError):
        return None


def trend_prompt(game: str, trend: dict | None) -> tuple[str, str]:
    """기획 프롬프트에 붙일 트렌드 설명과, 출력 형식에 더할 brief.trend 조각."""
    if not trend:
        return "", ""
    d, ti, st = trend["duration"], trend["title"], trend.get("style")
    lines = [
        f"참고 데이터: 최근 {trend['days']}일 동안 올라온 '{game}' 쇼츠 가운데 조회수 상위 {trend['count']}개(YouTube Data API).",
        f"- 길이: 중앙값 {d['median']}초, 가운데 절반은 {d['p25']}~{d['p75']}초.",
        f"- 제목: 글자 수 중앙값 {ti['median_len']}자, 숫자가 든 제목 {ti['with_number_pct']}%, "
        f"물음표 {ti['with_question_pct']}%, 해시태그 {ti['with_hashtag_pct']}%.",
    ]
    if trend["tags"]:
        lines.append("- 자주 붙은 태그: " + ", ".join(trend["tags"]) + ".")
    if trend["top"]:
        lines.append("- 조회수 상위 제목: " + " / ".join(v["title"] for v in trend["top"]) + ".")
    keys = ['"length": ""', '"title": ""', '"edit": ""']
    asks = ["length(합계 길이 추천 한 문장)", "title(제목 형식 추천 한 문장)", "edit(컷 수와 컷 길이 추천 한 문장)"]
    if st:
        lines.append(f"- 편집·소리 스타일(인기 쇼츠 {st['videos']}개를 직접 보고 요약, {st['collected_at']}): "
                     f"컷 길이 중앙값 {st['cut_sec']}초, 자막 {st['caption']}, 음악 {st['music']}.")
        keys.append('"sound": ""')
        asks.append("sound(배경 음악·소리 추천 한 문장)")
    lines += [
        "이 데이터는 형식을 참고하는 용도다. 다른 영상의 제목이나 문장을 베끼지 않는다. 조회수를 예측하거나 약속하지 않는다.",
        "- 합계 길이는 위 길이 중앙값에 가깝게 잡는다. 단, 아래 구간·합계 범위 규칙이 먼저다.",
        "- 제목 후보는 위 제목 형식(길이, 숫자·물음표 쓰임)을 참고해 쓴다.",
        "- brief.trend 에 위 숫자를 근거로 한 추천을 쓴다: " + ", ".join(asks) + ". 각 문장에 근거 숫자를 하나 이상 넣는다.",
    ]
    if st:
        lines.append("- 컷 길이, caption_style, bgm 추천은 위 편집·소리 스타일을 참고하되, 올린 화면에 맞지 않으면 화면을 따른다.")
    return "\n".join(lines) + "\n", ', "trend": {' + ", ".join(keys) + "}"


def brief_fmt(extra: str) -> str:
    """BRIEF_FMT 의 brief 객체 안에 trend 조각을 끼운다."""
    return BRIEF_FMT.replace('"checks": ["", ""]}', '"checks": ["", ""]' + extra + "}", 1) if extra else BRIEF_FMT


def plan_video(game: str, note: str, duration: float, frames: list[tuple[float, Path]],
               budget: Budget, trend: dict | None = None) -> dict:
    t_text, t_fmt = trend_prompt(game, trend)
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
        + t_text + BRIEF_RULES + OPTION_RULES + RULES + "\n"
        '형식: {"title": "제목", ' + brief_fmt(t_fmt) + ', "segments": [{"start": 0, "end": 3.5, "crop_x": 0.5, '
        '"caption": "자막", "role": "훅", "why": "고른 이유"}]}')})
    return call_claude(content, budget, len(frames))


def plan_images(game: str, note: str, images: list[Path], budget: Budget, trend: dict | None = None) -> dict:
    t_text, t_fmt = trend_prompt(game, trend)
    content: list[dict] = [{"type": "text", "text": (
        f"게임 '{game}' 의 이미지 {len(images)}장으로 세로 쇼츠(슬라이드)를 만든다.\n"
        f"고객 요청: {note or '없음'}\n이미지는 0번부터 순서대로다.")}]
    for i, p in enumerate(images):
        content.append({"type": "text", "text": f"[{i}번]"})
        content.append(img_block(p))
    content.append({"type": "text", "text": (
        "이미지를 보여줄 순서와 시간을 짜라.\n"
        f"- 슬라이드 4~10개, 각 2~5초, 합계 {MIN_TOTAL:.0f}~30초. 이미지가 적으면 같은 이미지를 다른 자막으로 다시 써도 된다.\n"
        + t_text + BRIEF_RULES + OPTION_RULES + RULES + "\n"
        '형식: {"title": "제목", ' + brief_fmt(t_fmt) + ', "slides": [{"image_index": 0, "seconds": 3, '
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
                    "bright": num(s.get("bright"), 0.5, 1.5, 1.0),
                    "contrast": num(s.get("contrast"), 0.5, 1.5, 1.0),
                    "sat": num(s.get("sat"), 0.0, 2.0, 1.0),
                    "caption": wrap_caption(str(s.get("caption", ""))),
                    **({"sfx": s["sfx"]} if isinstance(s.get("sfx"), str) and SFX_ID_RE.match(s["sfx"]) else {})})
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
        q = ("/rest/v1/service_requests?select=*"
             f"&status=eq.{urllib.parse.quote('접수됨')}&auto_status=is.null"
             "&or=(recording_path.not.is.null,image_paths.not.is.null)"
             f"&order=created_at.asc&limit={limit}")
        return json.loads(self._req("GET", q))

    def confirmed(self, limit: int) -> list[dict]:
        """고객이 기획안을 확정해 영상 제작을 기다리는 신청."""
        q = ("/rest/v1/service_requests?select=*&auto_status=eq.confirmed&edit_path=not.is.null"
             f"&order=created_at.asc&limit={limit}")
        return json.loads(self._req("GET", q))

    def rerenders(self, limit: int) -> list[dict]:
        q = ("/rest/v1/service_requests?select=id,recording_path,rerender_edit_path"
             f"&rerender_edit_path=not.is.null&order=created_at.asc&limit={limit}")
        return json.loads(self._req("GET", q))

    def patch(self, rid: int, fields: dict, only_if_unclaimed: bool = False,
              only_if_status: str = "") -> list[dict]:
        q = f"/rest/v1/service_requests?id=eq.{rid}"
        if only_if_unclaimed:
            q += "&auto_status=is.null"
        if only_if_status:
            q += f"&auto_status=eq.{only_if_status}"
        return json.loads(self._req(
            "PATCH", q, json.dumps(fields).encode(),
            {"Content-Type": "application/json", "Prefer": "return=representation"}))

    def download(self, path: str, dest: Path) -> None:
        dest.write_bytes(self._req("GET", f"/storage/v1/object/{BUCKET}/{urllib.parse.quote(path)}"))

    def exists(self, path: str) -> bool:
        try:
            self._req("HEAD", f"/storage/v1/object/{BUCKET}/{urllib.parse.quote(path)}")
            return True
        except WorkerError:
            return False

    def delete(self, path: str) -> None:
        self._req("DELETE", f"/storage/v1/object/{BUCKET}/{urllib.parse.quote(path)}")

    def upload_bytes(self, path: str, data: bytes, content_type: str) -> None:
        self._req("POST", f"/storage/v1/object/{BUCKET}/{urllib.parse.quote(path)}",
                  data, {"Content-Type": content_type, "x-upsert": "true"})

    def upload(self, path: str, src: Path, content_type: str) -> None:
        self._req("POST", f"/storage/v1/object/{BUCKET}/{urllib.parse.quote(path)}",
                  src.read_bytes(), {"Content-Type": content_type, "x-upsert": "true"})


# ───────────────────────── 한 건 처리 ─────────────────────────


def recording_suffix(path: str) -> str:
    """녹화 경로에서 확장자를 얻는다. 조각으로 올린 것은 "…/이름.mp4.parts#3" 꼴이다."""
    base = path.split("#")[0]
    if base.endswith(".parts"):
        base = base[: -len(".parts")]
    return Path(base).suffix or ".mp4"


def download_recording(sb: Supabase, path: str, dest: Path) -> None:
    """녹화 원본을 내려받는다. 50MB 가 넘어 조각으로 올라온 것은 차례로 이어 붙인다."""
    base, _, count = path.partition("#")
    if not (count.isdigit() and base.endswith(".parts")):
        sb.download(path, dest)
        return
    n = int(count)
    if not 1 <= n <= 10:
        raise WorkerError("녹화 조각 수가 허용 범위를 벗어났습니다.")
    part = dest.with_suffix(".part")
    with dest.open("wb") as out:
        for i in range(n):
            sb.download(f"{base}/{i:03d}", part)
            out.write(part.read_bytes())
    part.unlink(missing_ok=True)


COMPACT_OVER_MB = float(os.environ.get("COMPACT_OVER_MB", "120"))  # 이보다 큰 녹화본은 줄여서 보관한다
COMPACT_TARGET_MB = 100
PART_BYTES = 40 * 1024 * 1024


def compact_recording(sb: Supabase, rid: int, path: str, src: Path, info: dict, work: Path) -> tuple[str, Path, dict]:
    """큰 녹화본을 줄여서 보관한다(저장소 전체가 1GB 라서). 조각으로 올라온 원본을 이어 붙인 뒤,
    길이는 그대로 두고 화질만 낮춘 사본을 다시 조각으로 올리고, DB 의 경로를 사본으로 바꾼 다음 원본 조각을 지운다.
    사본을 올리는 데 실패하면 아무것도 지우지 않고 원본을 그대로 쓴다. 돌려주는 값: (경로, 파일, 영상 정보)."""
    base, _, count = path.partition("#")
    if not (count.isdigit() and base.endswith(".parts")) or ".master." in base:
        return path, src, info
    if src.stat().st_size <= COMPACT_OVER_MB * 1024 * 1024:
        return path, src, info
    try:
        total_k = int(COMPACT_TARGET_MB * 8192 / max(info["duration"], 1))
        video_k = max(600, min(8000, total_k - 128))
        height = 1080 if video_k >= 3000 else 720  # 비트레이트가 낮으면 해상도를 낮추는 편이 덜 뭉개진다
        master = work / "master.mp4"
        run(["ffmpeg", "-y", "-v", "error", "-i", str(src), "-vf", f"scale=-2:'min({height},ih)'",
             "-c:v", "libx264", "-preset", "veryfast", "-b:v", f"{video_k}k", "-maxrate", f"{int(video_k * 1.3)}k",
             "-bufsize", f"{video_k * 2}k", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k",
             "-movflags", "+faststart", str(master)])
        new_info = probe(master)
        if abs(new_info["duration"] - info["duration"]) > 0.5 or master.stat().st_size >= src.stat().st_size:
            return path, src, info
        data = master.read_bytes()
        n = (len(data) + PART_BYTES - 1) // PART_BYTES
        new_base = base[: -len(".parts")] + ".master.mp4.parts"
        for i in range(n):
            sb.upload_bytes(f"{new_base}/{i:03d}", data[i * PART_BYTES:(i + 1) * PART_BYTES], "application/octet-stream")
        new_path = f"{new_base}#{n}"
        sb.patch(rid, {"recording_path": new_path})
    except Exception as e:  # 줄이기에 실패해도 제작은 원본으로 계속한다
        print(f"[{rid}] 녹화본 줄이기 실패, 원본을 그대로 씁니다: {str(e)[:160]}")
        return path, src, info
    for i in range(int(count)):  # 사본이 올라가고 경로까지 바뀐 뒤에만 원본 조각을 지운다
        try:
            sb.delete(f"{base}/{i:03d}")
        except WorkerError as e:
            print(f"[{rid}] 원본 조각 {i} 삭제 실패: {str(e)[:120]}")
    print(f"[{rid}] 녹화본 {src.stat().st_size / 1048576:.0f}MB → {len(data) / 1048576:.0f}MB 로 줄여 보관")
    return new_path, master, new_info


def ensure_preview(sb: Supabase, path: str, src: Path, info: dict, work: Path) -> None:
    """조각으로 올라온 큰 녹화본은 브라우저가 바로 재생할 수 없어, 편집 화면용 가벼운 사본을 만들어 둔다.
    길이·프레임 순서는 원본과 같아 편집 화면의 시각(초)이 그대로 맞는다. 렌더는 항상 원본으로 한다."""
    base, _, count = path.partition("#")
    if not (count.isdigit() and base.endswith(".parts")):
        return
    target = f"{base}/preview.mp4"
    if sb.exists(target):
        return
    out = work / "preview.mp4"
    for budget_mb in (38, 24):  # 저장소의 파일당 50MB 한도 안에 들게 길이에 맞춰 비트레이트를 잡는다
        total_k = int(budget_mb * 8192 / max(info["duration"], 1))
        video_k = max(250, min(2500, total_k - 96))
        run(["ffmpeg", "-y", "-v", "error", "-i", str(src), "-vf", "scale=-2:'min(720,ih)'",
             "-c:v", "libx264", "-preset", "veryfast", "-b:v", f"{video_k}k", "-maxrate", f"{video_k}k",
             "-bufsize", f"{video_k * 2}k", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "96k",
             "-movflags", "+faststart", str(out)])
        if out.stat().st_size < 48 * 1024 * 1024:
            break
    else:
        raise WorkerError("편집 화면용 미리보기를 50MB 안으로 줄이지 못했습니다.")
    sb.upload(target, out, "video/mp4")
    out.unlink(missing_ok=True)


def fetch_sources(sb: Supabase, row: dict, work: Path) -> dict:
    """신청의 원본(녹화 영상 또는 이미지들)을 내려받는다."""
    if row.get("recording_path"):
        src = work / ("source" + recording_suffix(row["recording_path"]))
        download_recording(sb, row["recording_path"], src)
        info = probe(src)
        row["recording_path"], src, info = compact_recording(sb, row["id"], row["recording_path"], src, info, work)
        ensure_preview(sb, row["recording_path"], src, info, work)
        return {"kind": "video", "src": src, "info": info}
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
    return {"kind": "images", "images": images, "paths": paths}


def make_plan(row: dict, srcs: dict, work: Path, budget: Budget, sb: "Supabase | None" = None) -> dict:
    """1단계: 원본을 보고 기획안(컷 목록, 기획안, 형식·자막·음악 추천)을 만든다."""
    edit: dict = {"request_id": row["id"], "output": {"size": f"{W}x{H}", "fps": FPS}, "model": MODEL}
    trend = load_trend(sb, row["game"], work)
    if trend:
        trend["style"] = load_style()
        edit["trend"] = trend
    if srcs["kind"] == "video":
        info = srcs["info"]
        frames = extract_frames(srcs["src"], info["duration"], work)
        plan = plan_video(row["game"], row.get("note") or "", info["duration"], frames, budget, trend)
        timeline = clean_timeline(plan, info["duration"])
        edit.update(source=row["recording_path"], kind="video", timeline=timeline,
                    brief=clean_brief(plan, timeline))
    else:
        plan = plan_images(row["game"], row.get("note") or "", srcs["images"], budget, trend)
        slides = clean_slides(plan, len(srcs["images"]))
        for sl, raw_sl in zip(slides, plan.get("slides", [])):
            if isinstance(raw_sl, dict):  # 순서가 같을 때만 맞는 참고용 정보
                sl.setdefault("role", raw_sl.get("role"))
                sl.setdefault("why", raw_sl.get("why"))
        edit.update(source=srcs["paths"], kind="images", slides=slides, brief=clean_brief(plan, slides))
    options = clean_options(plan)
    parts = edit.get("timeline") or edit.get("slides") or []
    tone = tone_check([str(x.get("caption", "")) for x in parts] + edit["brief"]["hooks"] + edit["brief"]["titles"])
    if not tone["passed"]:
        print(f"[{row['id']}] 말투 검사에 걸린 표현: {tone}")
    edit.update(title=str(plan.get("title", ""))[:80], options=options, tone=tone,
                choice={"format": options["format"]["pick"], "caption_style": options["caption_style"]["pick"],
                        "bgm": options["bgm"][0]["mood"] if options["bgm"] else ""},
                cost_krw=round(budget.spent, 1))
    return edit


def make_video(edit: dict, srcs: dict, out: Path, work: Path) -> dict:
    """2단계: 기획안(고객이 고친 것 포함)대로 영상을 만든다. Claude 호출 없음."""
    choice = clean_choice(edit.get("choice"))
    title = str(edit.get("title", ""))[:80]
    if srcs["kind"] == "video":
        timeline = clean_user_timeline(edit.get("timeline"), srcs["info"]["duration"])
        for seg in timeline:
            seg["caption"] = wrap_caption(humanize(seg.get("caption", "")))
        if not timeline:
            raise WorkerError("쓸 수 있는 구간이 없습니다.")
        render_video(srcs["src"], srcs["info"], timeline, out, work, choice, title)
        expected = sum(seg_len(x) for x in timeline)
        edit["_items"] = caption_items(timeline)
        edit["_sfx"] = sfx_items(timeline)
    else:
        slides = [x for x in (edit.get("slides") or []) if isinstance(x, dict)
                  and isinstance(x.get("image_index"), int) and 0 <= x["image_index"] < len(srcs["images"])]
        for sl in slides:
            sl["seconds"] = max(1.5, min(8.0, float(sl.get("seconds", 3))))
            sl["caption"] = wrap_caption(humanize(str(sl.get("caption", ""))))
        if not slides:
            raise WorkerError("쓸 수 있는 슬라이드가 없습니다.")
        render_images(srcs["images"], slides, out, work, choice, title)
        expected = sum(x["seconds"] for x in slides)
        edit["_items"] = caption_items(slides)
        edit["_sfx"] = sfx_items(slides)
    check = qa(out, expected)
    if not check["passed"]:
        raise WorkerError(f"검수 실패: {json.dumps(check, ensure_ascii=False)}")
    return check


def finish(sb: Supabase, rid: int, edit: dict, out: Path, work: Path, check: dict, cost: float) -> None:
    edit.update(qa=check, choice=clean_choice(edit.get("choice")))
    voiced = add_voice(out, edit.pop("_items", []), edit["choice"], work)
    if voiced:
        edit["voice"] = voiced
        print(f"[{rid}] 내레이션: {voiced['status']} · {voiced['chars']}자" + (f" · {voiced.get('reason')}" if voiced.get("reason") else ""))
    n_sfx = add_sfx(sb, out, edit.pop("_sfx", []), work)
    if n_sfx:
        edit["sfx_used"] = n_sfx
        print(f"[{rid}] 효과음 {n_sfx}개를 넣음")
    had_track = "track" in edit["choice"] and "music_path" not in edit["choice"]
    music = add_music(sb, out, edit["choice"], work)
    if music:
        print(f"[{rid}] 음악을 넣음: " + ("고객이 올린 파일" if music == "upload" else "공개 음악 " + edit["choice"]["track"]["title"]))
    elif had_track:
        edit["choice"].pop("track")  # 못 넣었으면 기록에서도 빼서 올릴 글에 출처가 잘못 붙지 않게 한다
    stamp = int(time.time())
    video_path = f"finals/auto-{rid}-{stamp}.mp4"
    edit_path = f"edits/auto-{rid}-{stamp}.json"
    ej = work / "edit.json"
    ej.write_text(json.dumps(edit, ensure_ascii=False, indent=2), encoding="utf-8")
    sb.upload(video_path, out, "video/mp4")
    sb.upload(edit_path, ej, "application/json")
    sb.patch(rid, {"status": "완료", "video_url": video_path, "edit_path": edit_path,
                   "auto_status": "done", "auto_error": None, "auto_cost_krw": round(cost, 1)})
    print(f"[{rid}] 완료 · {check['duration']:.1f}초 · API {cost:.0f}원")


def process(sb: Supabase, row: dict) -> None:
    """새 신청: 기획안을 만든다. 고객이 '기획안 먼저 확인'을 골랐으면 여기서 멈추고 확정을 기다린다."""
    rid = row["id"]
    if not sb.patch(rid, {"auto_status": "running", "status": "작업중"}, only_if_unclaimed=True):
        return  # 다른 실행이 먼저 가져감
    print(f"[{rid}] 시작")
    budget = Budget()
    try:
        with tempfile.TemporaryDirectory() as td:
            work = Path(td)
            srcs = fetch_sources(sb, row, work)
            edit = make_plan(row, srcs, work, budget, sb)
            if row.get("wants_review") is not False:  # 열이 없던 때의 신청(None)도 확인을 거친다
                edit_path = f"edits/auto-{rid}-{int(time.time())}.json"
                ej = work / "plan.json"
                ej.write_text(json.dumps(edit, ensure_ascii=False, indent=2), encoding="utf-8")
                sb.upload(edit_path, ej, "application/json")
                sb.patch(rid, {"status": "접수됨", "edit_path": edit_path, "auto_status": "planned",
                               "auto_error": None, "auto_cost_krw": round(budget.spent, 1)})
                print(f"[{rid}] 기획안 완료 · 확정 대기 · API {budget.spent:.0f}원")
                return
            out = work / "final.mp4"
            check = make_video(edit, srcs, out, work)
            finish(sb, rid, edit, out, work, check, budget.spent)
    except Exception as e:  # 한 건 실패가 다음 건을 막지 않게
        msg = str(e)[:300]
        print(f"[{rid}] 실패: {msg}")
        sb.patch(rid, {"status": "접수됨", "auto_status": "failed", "auto_error": msg,
                       "auto_cost_krw": round(budget.spent, 1)})


def produce(sb: Supabase, row: dict) -> None:
    """고객이 확정한 기획안으로 영상을 만든다."""
    rid = row["id"]
    if not sb.patch(rid, {"auto_status": "running", "status": "작업중"}, only_if_status="confirmed"):
        return
    print(f"[{rid}] 확정된 기획안으로 제작")
    try:
        with tempfile.TemporaryDirectory() as td:
            work = Path(td)
            ej = work / "confirmed.json"
            sb.download(row["edit_path"], ej)
            edit = json.loads(ej.read_text(encoding="utf-8"))
            srcs = fetch_sources(sb, row, work)
            out = work / "final.mp4"
            check = make_video(edit, srcs, out, work)
            finish(sb, rid, edit, out, work, check, float(row.get("auto_cost_krw") or 0))
    except Exception as e:
        msg = str(e)[:300]
        print(f"[{rid}] 실패: {msg}")
        # 기획안은 그대로 두고 다시 확정할 수 있게 확인 단계로 돌린다.
        sb.patch(rid, {"status": "접수됨", "auto_status": "planned", "auto_error": msg})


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
            src = work / ("source" + recording_suffix(row["recording_path"]))
            download_recording(sb, row["recording_path"], src)
            info = probe(src)
            timeline = clean_user_timeline(edit.get("timeline"), info["duration"])
            out = work / "final.mp4"
            render_video(src, info, timeline, out, work, edit.get("choice"), str(edit.get("title", "")))
            check = qa(out, sum(seg_len(s) for s in timeline))
            if not check["passed"]:
                raise WorkerError(f"검수 실패: {json.dumps(check, ensure_ascii=False)}")
            voiced = add_voice(out, caption_items(timeline), edit.get("choice"), work)
            if voiced:
                print(f"[{rid}] 내레이션: {voiced['status']} · {voiced['chars']}자")
            add_sfx(sb, out, sfx_items(timeline), work)
            add_music(sb, out, edit.get("choice"), work)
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
    ap.add_argument("--prepare", action="store_true", help="신청을 처리하지 않고 TTS 표시와 효과음만 준비한다")
    a = ap.parse_args()

    if a.local:
        src = Path(a.local).resolve()
        info = probe(src)
        plan = json.loads(Path(a.plan_file).read_text(encoding="utf-8"))
        timeline = (clean_user_timeline(plan["timeline"], info["duration"]) if "timeline" in plan
                    else clean_timeline(plan, info["duration"]))
        with tempfile.TemporaryDirectory() as td:
            out = Path(a.out).resolve()
            render_video(src, info, timeline, out, Path(td), plan.get("choice"), str(plan.get("title", "")))
        print(json.dumps(qa(out, sum(seg_len(s) for s in timeline)), ensure_ascii=False))
        return 0

    missing = [k for k in ("SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY") if not os.environ.get(k)]
    if missing:
        # 키를 아직 안 넣은 상태에서 5분마다 실패 알림이 가지 않게 조용히 끝낸다.
        print("설정 안 된 키: " + ", ".join(missing) + " — 아무것도 하지 않고 끝냅니다.")
        return 0

    sb = Supabase()
    try:  # 기획안 화면이 "내레이션을 만들 수 있는지" 알 수 있게 표시를 남긴다(키 값은 적지 않는다).
        sb.upload_bytes("status/tts.json", json.dumps({
            "enabled": bool(os.environ.get("ELEVENLABS_API_KEY")),
            "checked_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}).encode(), "application/json")
    except WorkerError as e:
        print(f"TTS 표시를 남기지 못함: {e}")
    try:
        ensure_sfx(sb)
    except WorkerError as e:
        print(f"효과음 준비 실패: {e}")
    if a.prepare:
        return 0
    rows = sb.pending(a.limit)
    print(f"대기 중인 신청 {len(rows)}건")
    for row in rows:
        process(sb, row)
    ready = sb.confirmed(a.limit)
    print(f"확정된 기획안 {len(ready)}건")
    for row in ready:
        produce(sb, row)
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
