import Link from "next/link";
import type { ReactNode } from "react";
import { Boot } from "@/components/Boot";
import { Decode } from "@/components/Decode";
import { Faq } from "@/components/Faq";
import { Loader } from "@/components/Loader";
import { Sample } from "@/components/Sample";
import { T } from "@/components/T";
import { dataDate, getTrends, hotVideos } from "@/lib/trends";

const STEPS = [
  {
    word: "TRENDS",
    zh: "每天收集 B站热搜、排行榜和游戏区热门视频，按需求、互动率、新鲜度和竞争度给每款游戏打分。",
    ko: "매일 B站 인기 검색어·랭킹·게임 분야 인기 영상을 모아, 수요·반응률·신선도·경쟁도로 게임마다 점수를 매깁니다.",
  },
  {
    word: "PLAN",
    zh: "选一款游戏，代理分析它的热门视频数据，查资料写策划案，经过硬标准检查和评审，最后由你批准。",
    ko: "게임을 고르면 에이전트가 인기 영상 데이터를 분석하고, 자료를 찾아 기획안을 쓴 뒤 기준 검사와 평가를 거쳐 사람이 승인합니다.",
  },
  {
    word: "PREVIEW",
    zh: "批准后生成分镜：每个镜头的时间、画面、台词和素材来源都写清楚。再点一下，就能自动做成带配音和字幕的视频，不用自己录。",
    ko: "승인되면 콘티를 만듭니다. 장면마다 시간·화면·대사·소재 출처를 적습니다. 한 번 더 누르면 녹화 없이 AI 음성과 자막이 든 영상을 자동으로 만듭니다.",
  },
];

const FAQ = [
  {
    q: <T zh="数据从哪里来？" ko="데이터는 어디서 오나요?" />,
    a: (
      <T
        zh="来自 B站公开的热搜、排行榜和游戏区热门视频。我们只统计公开数据，不需要你的 B站账号。每个页面都写着数据日期。"
        ko="B站에 공개된 인기 검색어·랭킹·게임 분야 인기 영상입니다. 공개 데이터만 집계하며 B站 계정은 필요 없습니다. 페이지마다 데이터 날짜를 적어 둡니다."
      />
    ),
  },
  {
    q: <T zh="分数是怎么算的？" ko="점수는 어떻게 계산하나요?" />,
    a: (
      <T
        zh="分数 = 需求 + 互动率 + 新鲜度 − 竞争度，每项 0 到 1。它只用来给游戏排序，不是播放量预测。"
        ko="점수 = 수요 + 반응률 + 신선도 − 경쟁도이며, 각 항목은 0~1입니다. 게임 순서를 정하는 참고값일 뿐 조회수 예측이 아닙니다."
      />
    ),
  },
  {
    q: <T zh="策划案是谁写的？" ko="기획안은 누가 쓰나요?" />,
    a: (
      <T
        zh="由多个 AI 代理分工完成：分析热门视频数据、查资料、写策划案、用代码检查硬标准、评审打分。最后必须经过你批准，才会生成分镜。"
        ko="여러 AI 에이전트가 나눠서 합니다. 인기 영상 데이터 분석, 자료 조사, 기획안 작성, 코드로 기준 검사, 평가까지 거친 뒤 사람이 승인해야 콘티를 만듭니다."
      />
    ),
  },
  {
    q: <T zh="怎么收费？" ko="요금은 어떻게 되나요?" />,
    a: (
      <T
        zh="按积分计费：注册送 30 积分，一份策划案 10 积分，批准后写分镜再扣 5 积分，自动成片 10 积分，换声音或音乐重做 3 积分，没做成会退回。目前还不能充值。B站版的账号和积分与 YouTube 版分开。"
        ko="크레딧제입니다. 가입하면 30 크레딧을 드리고, 기획안 하나에 10, 승인 뒤 콘티에 5, 자동 영상에 10, 목소리나 음악만 바꿔 다시 만들면 3 크레딧이 차감되며 완성하지 못하면 돌려드립니다. 충전은 아직 없습니다. B站 버전의 계정과 크레딧은 YouTube 버전과 따로입니다."
      />
    ),
  },
];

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
    `> 게임 ${trends.games.length}개 점수 · 1위 ${first?.ko ?? "-"} ${first?.score.toFixed(2) ?? ""}`,
    "> ready.",
  ];

  return (
    <main>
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
              <T
                zh={
                  <>
                    B站游戏区今天在火什么？
                    <br />
                    看热搜和排行榜，拆解爆款，
                    <br />
                    生成你下一期视频的策划案和分镜。
                  </>
                }
                ko={
                  <>
                    지금 B站 게임 분야에서 뜨는 것은?
                    <br />
                    인기 검색어와 랭킹을 보고 잘 된 영상을 해부해
                    <br />
                    다음 영상의 기획안과 콘티를 만들어 드립니다.
                  </>
                }
              />
            </p>
          </div>
          <Boot zh={bootZh} ko={bootKo} />
          <div className="hero-actions">
            <Link href="/trends" className="go go--big go--blue">
              <small>
                <T zh="今日趋势" ko="오늘의 트렌드" />
              </small>
              <b>TODAY&apos;S TRENDS</b>
              <i aria-hidden="true">→</i>
            </Link>
            <Link href="/plan" className="go go--big">
              <small>
                <T zh="生成策划案" ko="기획안 만들기" />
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
          {STEPS.map((s, i) => (
            <article className="step" key={s.word} data-reveal>
              <p className="step__num">0{i + 1}</p>
              <Decode as="h3" className="step__word" text={s.word} stagger={0.05} />
              <p className="step__copy">
                <T zh={s.zh} ko={s.ko} />
              </p>
            </article>
          ))}
        </div>
      </section>

      {/* 3. 실제로 만든 영상 + 구간별 해부 */}
      <section className="sec" id="sample">
        <Head word="FILM" title={<T zh="样片和案例分析" ko="샘플 영상과 사례 분석" />}>
          <T
            zh="用一份 GTA6 策划案做出来的真实成片，含剧情剧透。策划案、分镜、配音、字幕、信息卡和剪辑由程序自动完成；这是开发时的测试片，录像片段是手动挑选的。"
            ko="GTA6 기획안 하나로 실제로 만든 영상입니다(스포일러 있음). 기획안·콘티·음성·자막·정보 카드·편집은 프로그램이 자동으로 했고, 개발 중 시험 영상이라 녹화 조각은 손으로 골랐습니다."
          />
        </Head>
        <Sample />
      </section>

      {/* 4. 오늘 맛보기 */}
      <section className="sec" id="today">
        <Head word="TODAY" title={<T zh="今日趋势" ko="오늘의 트렌드" />}>
          <T zh={`数据日期 ${dataDate(trends)} · B站游戏区`} ko={`데이터 날짜 ${dataDate(trends)} · B站 게임 분야`} />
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
            <T zh="查看全部趋势 →" ko="전체 트렌드 보기 →" />
          </Link>
        </p>
      </section>

      {/* 5. 자주 묻는 질문 */}
      <section className="sec sec--split" id="faq">
        <Decode as="h2" className="word" text="FAQ" stagger={0.08} />
        <Faq items={FAQ} />
      </section>
    </main>
  );
}
