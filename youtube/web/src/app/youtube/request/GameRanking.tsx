"use client";

import { T } from "@/components/T";
import { GAME_RANKING, GAME_RANKING_SOURCE, GAME_RANKING_UPDATED } from "@/lib/game-ranking";

// 신청 화면 왼쪽의 게임 순위. 줄을 누르면 오른쪽 "게임" 칸에 그 게임이 들어간다(GameField 가 듣는다).
const man = (n: number) => (n >= 100000000 ? `${(n / 100000000).toFixed(1)}억` : `${Math.round(n / 10000).toLocaleString()}만`);
const short = (n: number) => (n >= 1000000 ? `${(n / 1000000).toFixed(1)}M` : `${Math.round(n / 1000)}K`);

export default function GameRanking() {
  const top = GAME_RANKING[0].views;
  return (
    <section className="rank">
      <h2 className="rank__title">
        <T ko="지금 유튜브에서 많이 보는 게임 TOP 20" en="Most watched games on YouTube · Top 20" />
      </h2>
      <p className="rank__basis">
        <T
          ko={`최근 7일 동안 올라온 영상의 조회수 합계 · ${GAME_RANKING_UPDATED} 기준`}
          en={`Views on videos uploaded in the last 7 days · as of ${GAME_RANKING_UPDATED}`}
        />
      </p>
      <ol className="rank__list">
        {GAME_RANKING.map((g) => (
          <li key={g.rank}>
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent("cutscene-pick-game", { detail: g.rank === 1 ? "" : `${g.ko} (${g.name})` }))}
              title={g.rank === 1 ? "아래 목록에서 로블록스 게임을 고르세요" : "이 게임으로 신청하기"}
            >
              <span className={"rank__no" + (g.rank <= 3 ? " hot" : "")}>{String(g.rank).padStart(2, "0")}</span>
              <span className="rank__name" lang="ko">
                <T ko={g.ko} en={g.name} />
                <i style={{ width: `${Math.max(3, (g.views / top) * 100)}%` }} />
              </span>
              <span className="rank__views">
                <T ko={man(g.views)} en={short(g.views)} />
              </span>
            </button>
          </li>
        ))}
      </ol>
      <p className="rank__src">
        <T
          ko="순위는 자동으로 바뀌지 않고, 위 날짜에 출처의 표를 옮겨 적은 것입니다. 출처가 추적하는 채널 기준이라 유튜브 전체 수치와는 다를 수 있습니다. "
          en="This list is not live; it was copied from the source on the date above. It covers the channels the source tracks, not all of YouTube. "
        />
        <a href={GAME_RANKING_SOURCE.url} target="_blank" rel="noreferrer">
          {GAME_RANKING_SOURCE.name} ↗
        </a>
      </p>
    </section>
  );
}
