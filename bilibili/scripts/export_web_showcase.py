"""B站 웹사이트 홈의 '예시' 두 칸(인기 영상 해부 · 콘티 미리보기)에 넣을 실제 실행 결과를 뽑는다.

    python scripts/export_web_showcase.py \
        --playbook outputs/playbook_genshin_impact_20261203-194157.json --bvid BV19KysznE7U \
        --report outputs/report_step3_genshin_20261203-004922.json \
        --out ../game-inspiration-platform/bilibili/web/src/data/showcase.json

지어낸 예시를 쓰지 않으려고 과거 실행 결과 파일에서 그대로 복사한다(원본 파일 이름도 함께 저장).
"""
import argparse
import json
from pathlib import Path


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--playbook", required=True, help="做法手册 JSON (w8 해부 결과)")
    ap.add_argument("--bvid", required=True, help="해부 예시로 보여 줄 영상")
    ap.add_argument("--report", required=True, help="콘티(shots)가 들어 있는 보고서 JSON")
    ap.add_argument("--out", required=True)
    args = ap.parse_args()

    pb = json.loads(Path(args.playbook).read_text(encoding="utf-8"))
    v = next(x for x in pb["videos"] if x.get("bvid") == args.bvid)
    s = pb["summary"]
    dissect = {
        "source_file": Path(args.playbook).name,
        "game_zh": s["game"].get("zh") if isinstance(s["game"], dict) else s["game"], "fetched_at": s["fetched_at"], "videos_dissected": s["videos"],
        "video": dict({k: v.get(k) for k in ("bvid", "title", "author", "video_kind")},
                      **{k: (v.get("metrics") or {}).get(k) for k in ("view", "like", "duration_sec", "engagement_rate_pct")}),
        "why_it_works": [w["claim_zh"] for w in v.get("why_it_works") or []],
        "hook": v["hook"],
        "segments": [{k: g.get(k) for k in ("role", "start", "end", "what_zh", "quote_zh")} for g in v["segments"]],
        "tips": s["tips"],
    }

    rep = json.loads(Path(args.report).read_text(encoding="utf-8"))
    p = rep["plan"]
    hook = next((h for h in p["hooks"] if h.get("type") == p["selected_hook"]), {})
    storyboard = {
        "source_file": Path(args.report).name, "plan_id": p["plan_id"], "game_zh": p["game"].get("zh") if isinstance(p["game"], dict) else p["game"],
        "title": p["titles"][0], "duration_sec": p["target_duration_sec"], "content_type": p["content_type"],
        "hook": {"type": hook.get("type"), "line_zh": hook.get("line_zh")},
        "shots": [{k: x.get(k) for k in ("no", "start_sec", "end_sec", "source", "visual_zh", "framing_zh", "line_zh", "screen_text_zh", "audio_zh")}
                  for x in p["shots"]],
    }

    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps({"dissect": dissect, "storyboard": storyboard}, ensure_ascii=False, indent=1), encoding="utf-8")
    print("저장: %s (해부 구간 %d개, 콘티 %d컷)" % (out, len(dissect["segments"]), len(storyboard["shots"])))


if __name__ == "__main__":
    main()
