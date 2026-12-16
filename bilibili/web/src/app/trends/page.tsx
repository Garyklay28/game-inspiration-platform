import type { Metadata } from "next";
import Link from "next/link";
import { Decode } from "@/components/Decode";
import { NEG_PART, POS_PARTS, ScoreBar, ScoreLegend } from "@/components/ScoreBar";
import { T } from "@/components/T";
import { bigNumber } from "@/lib/site";
import { dataDate, getTrends, isGameKeyword, type Game, type Video } from "@/lib/trends";

export const metadata: Metadata = {
  title: "今日趋势 | CUTSCENE BILIBILI",
  description: "B站游戏区今日趋势：游戏热度排行、各游戏热门视频和热搜关键词。",
};

function Num({ n }: { n: number | null | undefined }) {
  return <T zh={bigNumber(n, "zh")} ko={bigNumber(n, "ko")} />;
}

function day(iso: string | null): string {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Shanghai", month: "2-digit", day: "2-digit" });
}

const pad = (n: number) => String(n).padStart(2, "0");

/** 막대의 공통 눈금: 더하는 세 항목 합의 최댓값을 0.5 단위로 올림 (모든 게임이 같은 비율로 그려진다) */
function scaleMax(games: Game[]): number {
  const m = Math.max(...games.map((g) => g.components.demand + g.components.outlier + g.components.freshness), 0.5);
  return Math.ceil(m * 2) / 2;
}

/** 표 보기: 막대의 숫자를 그대로 글자로 (색을 못 보는 경우·휴대폰에서도 읽을 수 있게) */
function Parts({ g }: { g: Game }) {
  return (
    <dl className="parts">
      {POS_PARTS.map((p) => (
        <div key={p.key}>
          <dt>
            + <T zh={p.zh} ko={p.ko} />
          </dt>
          <dd>{g.components[p.key].toFixed(2)}</dd>
        </div>
      ))}
      <div>
        <dt>
          − <T zh={NEG_PART.zh} ko={NEG_PART.ko} />
        </dt>
        <dd>{g.components.competition.toFixed(2)}</dd>
      </div>
    </dl>
  );
}

function Facts({ g }: { g: Game }) {
  return (
    <p className="facts">
      <T
        zh={`热门视频 ${g.videos_in_pool} 条` + (g.engagement_multiple ? ` · 互动率是全区中位数的 ${g.engagement_multiple} 倍` : "")}
        ko={`인기 영상 ${g.videos_in_pool}개` + (g.engagement_multiple ? ` · 반응률이 전체 중앙값의 ${g.engagement_multiple}배` : "")}
      />
    </p>
  );
}

function Videos({ videos }: { videos: Video[] }) {
  if (!videos.length)
    return (
      <p className="empty">
        <T zh="今天只出现在热搜里，游戏区热门视频中还没有。" ko="오늘은 인기 검색어에만 올랐고, 게임 분야 인기 영상에는 아직 없습니다." />
      </p>
    );
  return (
    <ol className="vids">
      {videos.map((v) => (
        <li key={v.bvid}>
          <a href={`https://www.bilibili.com/video/${v.bvid}`} target="_blank" rel="noopener noreferrer" className="v">
            <span className="v__title">{v.title}</span>
            <span className="v__meta">
              {v.author && <span>@{v.author}</span>}
              <span>
                ▶ <Num n={v.view} />
              </span>
              <span>
                ♥ <Num n={v.like} />
              </span>
              {v.published_at && <span>{day(v.published_at)}</span>}
              <span className="v__go">↗</span>
            </span>
          </a>
        </li>
      ))}
    </ol>
  );
}

function Make({ g }: { g: Game }) {
  return (
    <Link href={`/plan?game=${g.id}`} className="go go--line">
      <T zh="用这款游戏生成策划案 →" ko="이 게임으로 기획안 만들기 →" />
    </Link>
  );
}

function Name({ g }: { g: Game }) {
  return (
    <>
      <T zh={g.zh} ko={g.ko} />
      {g.en && <small>{g.en}</small>}
    </>
  );
}

export const revalidate = 600; // 초

export default async function TrendsPage() {
  const trends = await getTrends();
  const games = trends.games;
  const max = scaleMax(games);
  const top = games.slice(0, 3);
  const rest = games.slice(3);

  return (
    <main className="page">
      <header className="page-head">
        <p className="page-head__kicker">/ BILIBILI · GAME</p>
        <Decode as="h1" className="page-head__title" text="TRENDS" stagger={0.06} />
        <div className="page-head__meta">
          <p>
            <T zh={`数据日期 ${dataDate(trends)}`} ko={`데이터 날짜 ${dataDate(trends)}`} />
          </p>
          <p>
            <T
              zh={`游戏区热门视频 ${trends.videos_collected} 条，其中 ${trends.videos_matched} 条认出了游戏 · 热搜 ${trends.keywords.length} 条`}
              ko={`게임 분야 인기 영상 ${trends.videos_collected}개 중 ${trends.videos_matched}개에서 게임 인식 · 인기 검색어 ${trends.keywords.length}개`}
            />
          </p>
        </div>
      </header>

      <section className="formula" aria-label="Score" data-reveal>
        <div>
          <p className="formula__eq">
            SCORE = <T zh="需求" ko="수요" /> + <T zh="互动率" ko="반응률" /> + <T zh="新鲜度" ko="신선도" /> −{" "}
            <T zh="竞争度" ko="경쟁도" />
          </p>
          <ScoreLegend />
        </div>
        <p className="formula__note">
          <T
            zh="每项 0 到 1。需求看热搜排名和播放量，互动率看点赞投币收藏比，新鲜度看发布时间，竞争度看同款游戏的视频数量。彩色条是加分，下方斜线是扣分，白线是最后的分数。分数只用来排序，不是播放量预测。"
            ko="각 항목은 0~1입니다. 수요는 인기 검색어 순위와 조회수, 반응률은 좋아요·코인·즐겨찾기 비율, 신선도는 게시 시각, 경쟁도는 같은 게임 영상 수로 봅니다. 색 막대는 더하는 점수, 아래 빗금은 빼는 점수, 흰 선이 최종 점수입니다. 점수는 순서를 정하는 참고값이며 조회수 예측이 아닙니다."
          />
        </p>
      </section>

      {/* 1~3위: 큰 카드 */}
      <section className="podium" aria-label="Top 3">
        {top.map((g, i) => (
          <article className={"pod" + (i === 0 ? " pod--first" : "")} key={g.id} data-reveal>
            <div className="pod__top">
              <span className="pod__n">{pad(i + 1)}</span>
              <span className="pod__score">{g.score.toFixed(2)}</span>
            </div>
            <h2 className="pod__name">
              <Name g={g} />
            </h2>
            <ScoreBar c={g.components} score={g.score} max={max} size="lg" />
            <Parts g={g} />
            <Facts g={g} />
            <Videos videos={g.top_videos} />
            <Make g={g} />
          </article>
        ))}
      </section>

      {/* 4위부터: 한 줄 목록, 누르면 펼쳐진다 */}
      <section className="board" aria-label="Games">
        <div className="sec-head">
          <h2>
            / <T zh="其他游戏" ko="다른 게임" />
          </h2>
          <span>
            <T zh="点击展开热门视频" ko="누르면 인기 영상이 펼쳐집니다" />
          </span>
        </div>
        {rest.map((g, i) => (
          <details className="row" key={g.id} data-reveal>
            <summary>
              <span className="row__n">{pad(i + 4)}</span>
              <span className="row__name">
                <Name g={g} />
              </span>
              <span className="row__bar">
                <ScoreBar c={g.components} score={g.score} max={max} />
              </span>
              <span className="row__score">{g.score.toFixed(2)}</span>
              <span className="row__plus" aria-hidden="true" />
            </summary>
            <div className="row__body">
              <div>
                <Parts g={g} />
                <Facts g={g} />
                <Make g={g} />
              </div>
              <Videos videos={g.top_videos} />
            </div>
          </details>
        ))}
      </section>

      <section className="hot" aria-label="Hot search" data-reveal>
        <div className="sec-head">
          <h2>
            / <T zh="B站热搜" ko="빌리빌리 인기 검색어" />
          </h2>
          <span>
            <i className="dot" aria-hidden="true" /> <T zh="游戏相关" ko="게임 관련" />
          </span>
        </div>
        {/* 열기 숫자는 출처(Aside·공개 API)마다 척도가 달라 서로 비교할 수 없으므로 순서만 보여 준다 */}
        <ol className="hot__list">
          {trends.keywords.map((k) => (
            <li key={k.rank} className={"kw" + (isGameKeyword(k) ? " is-game" : "")}>
              <span className="kw__n">{pad(k.rank)}</span>
              <a
                className="kw__word"
                href={`https://search.bilibili.com/all?keyword=${encodeURIComponent(k.keyword)}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                {k.show_name || k.keyword}
              </a>
            </li>
          ))}
        </ol>
      </section>
    </main>
  );
}
