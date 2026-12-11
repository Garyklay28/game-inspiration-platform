"""B站 웹사이트(今日趋势 페이지)용 데이터를 만든다 — LLM 없이 1~4단계만 실행하므로 무료.

    python scripts/export_web_trends.py --out ../game-inspiration-platform/bilibili/web/src/data/trends.json

데이터는 수집 에이전트와 같은 순서로 읽는다(Aside 크롤러 결과 1순위, 없으면 공개 API).
나중에 B站 Supabase 가 생기면 이 JSON 대신 topic_scores·videos 표를 읽는다(행 모양은 team_db 와 같다).
"""
import argparse
import contextlib
import io
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from bili_agent.agents.supervisor import BiliSupervisor  # noqa: E402
from bili_agent.contracts import BiliTask  # noqa: E402

TOP_VIDEOS = 3
VIDEO_FIELDS = ("bvid", "title", "author", "view", "like", "coin", "favorite", "reply", "danmaku", "duration_sec")


def _iso(ts):
    return datetime.fromtimestamp(ts, timezone.utc).isoformat() if ts else None


def build() -> dict:
    sup = BiliSupervisor()
    with contextlib.redirect_stdout(io.StringIO()):
        sup.run_dry(BiliTask(intent="trend_scan"))
    ws = sup.last_ws

    by_game = {}
    for v in ws.videos:
        for gid in v.get("game_ids") or []:
            by_game.setdefault(gid, []).append(v)

    games = []
    for s in ws.cache.get("game_scores") or []:
        g = ws.alias.resolve_id(s["game_id"]) or {}
        vids = sorted(by_game.get(s["game_id"], []), key=lambda v: v.get("view") or 0, reverse=True)[:TOP_VIDEOS]
        games.append({
            "id": s["game_id"], "zh": s.get("game_zh") or g.get("zh"), "ko": s.get("game_ko") or g.get("ko"),
            "en": g.get("en"), "score": s["score"], "components": s["components"],
            "videos_in_pool": s["videos_in_pool"], "engagement_multiple": s.get("engagement_multiple"),
            "top_videos": [dict({k: v.get(k) for k in VIDEO_FIELDS}, published_at=_iso(v.get("pubdate"))) for v in vids],
        })
    games.sort(key=lambda x: x["score"], reverse=True)

    snap = (ws.cache.get("raw_snapshots") or [{}])[0]
    return {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "source": snap.get("source"),
        "source_file": snap.get("file"),
        "videos_collected": len(ws.raw_videos),
        "videos_matched": sum(1 for v in ws.videos if v.get("game_ids")),
        "games": games,
        "keywords": [dict(k, game_ids=[g["game_id"] for g in ws.alias.find_in_text(k["keyword"])]) for k in ws.keywords[:30]],
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True, help="저장할 JSON 경로")
    args = ap.parse_args()
    data = build()
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    print("저장: %s (게임 %d개, 핫키워드 %d개, 데이터 %s)" % (
        out, len(data["games"]), len(data["keywords"]), data["source_file"] or data["source"]))


if __name__ == "__main__":
    main()
