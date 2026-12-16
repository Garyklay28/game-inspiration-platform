"use client";

import { T } from "@/components/T";
import type { LiveRanking } from "@/lib/game-live";

// 신청 화면 왼쪽의 게임 순위. 줄을 누르면 오른쪽 "게임" 칸에 그 게임이 들어간다(GameField 가 듣는다).
const man = (n: number) => (n >= 100000000 ? `${(n / 100000000).toFixed(1)}억` : `${Math.round(n / 10000).toLocaleString()}만`);
const short = (n: number) => (n >= 1000000 ? `${(n / 1000000).toFixed(1)}M` : `${Math.round(n / 1000)}K`);

export default function GameRanking({ data }: { data: LiveRanking }) {
  const top = data.games[0]?.views || 1;
  const when = data.live
    ? new Date(data.updatedAt).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })
    : data.updatedAt;
  return (
    <section className="rank">
      <h2 className="rank__title">
        <T ko={`지금 유튜브에서 많이 보는 게임 TOP ${data.games.length}`} en={`Most watched games on YouTube · Top ${data.games.length}`} />
        {data.live && <em className="rank__live">LIVE</em>}
      </h2>
      <p className="rank__basis">
        <T
          ko={`${data.basisKo} · ${when} 기준${data.live ? " · 15분마다 갱신" : ""}`}
          en={`${data.basisEn} · as of ${when}${data.live ? " · refreshed every 15 min" : ""}`}
        />
      </p>
      <ol className="rank__list">
        {data.games.map((g) => (
          <li key={g.rank}>
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent("cutscene-pick-game", { detail: g.pick }))}
              title={g.pick ? "이 게임으로 신청하기" : "오른쪽 목록에서 로블록스 게임을 고르세요"}
            >
              <span className={"rank__no" + (g.rank <= 3 ? " hot" : "")}>{String(g.rank).padStart(2, "0")}</span>
              <span className="rank__name" lang="ko">
                <T ko={g.ko} en={g.name} />
                {g.roblox && g.pick && <em className="rank__rbx">로블록스</em>}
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
        {data.live ? (
          <T
            ko="유튜브가 영상의 게임 이름을 알려 주지 않아, 제목과 태그에 든 게임 이름으로 묶었습니다. 목록에 없는 게임은 순위에 잡히지 않습니다. "
            en="YouTube does not label a video's game, so videos are grouped by game names found in titles and tags. Games not on our list are not counted. "
          />
        ) : (
          <T
            ko="지금은 실시간 순위를 받아 오지 못해, 위 날짜에 옮겨 적어 둔 목록을 보여 줍니다. 출처가 추적하는 채널 기준입니다. "
            en="Live data is unavailable right now, so this is a list copied on the date above. It covers the channels the source tracks. "
          />
        )}
        <a href={data.source.url} target="_blank" rel="noreferrer">
          {data.source.name} ↗
        </a>
      </p>
    </section>
  );
}
