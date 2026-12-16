import Link from "next/link";
import type { ReactNode } from "react";
import { Boot } from "@/components/Boot";
import { Decode } from "@/components/Decode";
import { Engine } from "@/components/Engine";
import { Faq } from "@/components/Faq";
import { Loader } from "@/components/Loader";
import { Sample } from "@/components/Sample";
import { PreviewBar } from "@/components/PreviewBar";
import { T } from "@/components/T";
import { Txt } from "@/components/Txt";
import { dataDate, getTrends, hotVideos } from "@/lib/trends";

// 글은 관리 페이지에서 고친다 (src/lib/texts.ts 의 bili.home.*)
const STEPS = ["TRENDS", "PLAN", "PREVIEW"];

const FAQ = [1, 2, 3, 4].map((n) => ({ q: <Txt k={`bili.home.faq${n}_q`} />, a: <Txt k={`bili.home.faq${n}_a`} /> }));

/** 구간 머리: 왼쪽 큰 영어 낱말, 오른쪽 기준선에 제목과 설명 */
function Head({ word, title, children }: { word: string; title?: ReactNode; children?: ReactNode }) {
  return (
    <div className="head">
      <Decode as="h2" className="word" text={word} stagger={0.05} />
      {title && (
        <div className="head__side">
          <h3 className="title">{title}</h3>
          <p className="note">{children}</p>
        </div>
      )}
    </div>
  );
}

export const revalidate = 600; // 초

export default async function Home() {
  const trends = await getTrends();
  const top = trends.games.slice(0, 5);
  const max = Math.max(...trends.games.map((g) => g.score), 1);
  const vids = hotVideos(12, trends);
  const first = trends.games[0];

  // 터미널에 칠 줄: 오늘 데이터 그대로
  const bootZh = [
    "> cutscene --platform bilibili",
    `> 游戏区热门 ${trends.videos_collected} 条 · 认出游戏 ${trends.videos_matched} 条`,
    `> 打分 ${trends.games.length} 款 · 第一 ${first?.zh ?? "-"} ${first?.score.toFixed(2) ?? ""}`,
    "> ready.",
  ];
  const bootKo = [
    "> cutscene --platform bilibili",
    `> 게임 분야 인기 영상 ${trends.videos_collected}개 · 게임 인식 ${trends.videos_matched}개`,
    `> 게임 ${trends.games.length}개 채점 · 1위 ${first?.ko ?? "-"} ${first?.score.toFixed(2) ?? ""}`,
    "> ready.",
  ];

  return (
    <main>
      <PreviewBar />
      <Loader />

      {/* 1. 히어로: 메인 사이트의 CRT 화면을 B站 색(파랑)으로 + 터미널 타자 */}
      <section className="hero">
        <div className="hero__crt" aria-hidden="true" />
        <div className="hero__shade" aria-hidden="true" />
        <div className="grain" aria-hidden="true" />
        <div className="hero__in">
          <div>
            <h1 className="hero-title">
              <Decode as="span" className="hero-title__line" text="DECODING" stagger={0.075} waitEnter />
              <Decode as="span" className="hero-title__line hero-title__line--pink" text="BILIBILI" stagger={0.075} waitEnter />
            </h1>
            <p className="hero-copy">
              <Txt k="bili.home.hero" />
            </p>
          </div>
          <Boot zh={bootZh} ko={bootKo} />
          <div className="hero-actions">
            <Link href="/trends" className="go go--big go--blue">
              <small>
                <Txt k="bili.home.go_trends" />
              </small>
              <b>TODAY&apos;S TRENDS</b>
              <i aria-hidden="true">→</i>
            </Link>
            <Link href="/plan" className="go go--big">
              <small>
                <Txt k="bili.home.go_plan" />
              </small>
              <b>MAKE A PLAN</b>
              <i aria-hidden="true">→</i>
            </Link>
          </div>
        </div>
      </section>

      {/* 2. 하는 일: TRENDS → PLAN → PREVIEW */}
      <section className="sec" id="how">
        <Head word="HOW IT WORKS" />
        <div className="how__grid">
          {STEPS.map((word, i) => (
            <article className="step" key={word} data-reveal>
              <p className="step__num">0{i + 1}</p>
              <Decode as="h3" className="step__word" text={word} stagger={0.05} />
              <p className="step__copy">
                <Txt k={`bili.home.step${i + 1}`} />
              </p>
            </article>
          ))}
        </div>
      </section>

      {/* 3. 구조: 사이트 전체를 한 장으로 (세 단계 × 출처·하는 일·받는 것) */}
      <section className="sec" id="engine">
        <Head word="ENGINE" title={<Txt k="bili.home.engine_title" />}>
          <Txt k="bili.home.engine_note" />
        </Head>
        <Engine />
      </section>

      {/* 4. 실제로 만든 영상 + 구간별 해부 (幕后 를 켜면 에이전트 기록) */}
      <section className="sec" id="sample">
        <Head word="FILM" title={<Txt k="bili.home.film_title" />}>
          <Txt k="bili.home.film_note" />
        </Head>
        <Sample />
      </section>

      {/* 5. 오늘 맛보기 */}
      <section className="sec" id="today">
        <Head word="TODAY" title={<Txt k="bili.home.today_title" />}>
          <T zh={`数据日期 ${dataDate(trends)} · B站游戏区`} ko={`데이터 날짜 ${dataDate(trends)} · 빌리빌리 게임 분야`} />
        </Head>

        <div className="marquee" aria-label="HOT GAME VIDEOS">
          <div className="marquee__strip">
            {[0, 1].map((k) => (
              <div className="marquee__block" key={k} aria-hidden={k === 1}>
                {vids.map((v) => (
                  <a
                    key={v.bvid}
                    className="marquee__item"
                    href={`https://www.bilibili.com/video/${v.bvid}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    tabIndex={k === 1 ? -1 : undefined}
                  >
                    <b>{v.game.en ?? v.game.zh}</b> {v.title}
                    <span className="marquee__slash">/</span>
                  </a>
                ))}
              </div>
            ))}
          </div>
        </div>

        <ol className="rank">
          {top.map((g, i) => (
            <li className={"rank__row" + (i === 0 ? " is-first" : "")} key={g.id} data-reveal>
              <span className="rank__n">{String(i + 1).padStart(2, "0")}</span>
              <span className="rank__name">
                <T zh={g.zh} ko={g.ko} />
                {g.en && <small>{g.en}</small>}
              </span>
              <span className="rank__bar" aria-hidden="true">
                <i style={{ width: `${Math.max(4, (g.score / max) * 100)}%` }} />
              </span>
              <span className="rank__score">{g.score.toFixed(2)}</span>
            </li>
          ))}
        </ol>
        <p className="today__more">
          <Link href="/trends" className="go go--blue">
            <Txt k="bili.home.today_more" />
          </Link>
        </p>
      </section>

      {/* 6. 자주 묻는 질문 */}
      <section className="sec sec--split" id="faq">
        <Decode as="h2" className="word" text="FAQ" stagger={0.08} />
        <Faq items={FAQ} />
      </section>
    </main>
  );
}
