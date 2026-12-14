import Link from "next/link";
import { Boot } from "@/components/Boot";
import { Decode } from "@/components/Decode";
import { Faq } from "@/components/Faq";
import { Loader } from "@/components/Loader";
import { Sample } from "@/components/Sample";
import { Shots } from "@/components/Shots";
import { T } from "@/components/T";
import { bigNumber } from "@/lib/site";
import { mmss, showcase } from "@/lib/showcase";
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
        zh="按积分计费：注册送 30 积分，一份策划案 10 积分，批准后写分镜再扣 5 积分，自动成片 10 积分，换声音重做 3 积分，没做成会退回。目前还不能充值。B站版的账号和积分与 YouTube 版分开。"
        ko="크레딧제입니다. 가입하면 30 크레딧을 드리고, 기획안 하나에 10, 승인 뒤 콘티에 5, 자동 영상에 10, 목소리만 바꿔 다시 만들면 3 크레딧이 차감되며 완성하지 못하면 돌려드립니다. 충전은 아직 없습니다. B站 버전의 계정과 크레딧은 YouTube 버전과 따로입니다."
      />
    ),
  },
];

export const revalidate = 600; // 초

export default async function Home() {
  const trends = await getTrends();
  const top = trends.games.slice(0, 5);
  const max = Math.max(...trends.games.map((g) => g.score), 1);
  const vids = hotVideos(12, trends);
  const first = trends.games[0];
  const { dissect: dx, storyboard: sb } = showcase;
  const segTotal = dx.segments[dx.segments.length - 1]?.end || dx.video.duration_sec;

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
        <h1 className="hero-title">
          <Decode as="span" className="hero-title__line" text="DECODING" stagger={0.075} waitEnter />
          <Decode as="span" className="hero-title__line hero-title__line--pink" text="BILIBILI" stagger={0.075} waitEnter />
        </h1>
        <Boot zh={bootZh} ko={bootKo} />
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
        <div className="hero-actions">
          <Link href="/trends" className="hero-actions__go">
            TODAY&apos;S TRENDS →
          </Link>
          <Link href="/plan" className="hero-actions__go">
            MAKE A PLAN →
          </Link>
        </div>
        <div className="hero-rule" aria-hidden="true" />
      </section>

      {/* 2. 하는 일: TRENDS → PLAN → PREVIEW */}
      <section className="how" id="how">
        <div className="how__head">
          <Decode as="p" className="panel__label" text="/ HOW IT WORKS" />
          <div className="panel__bar">
            <span className="slashes" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          </div>
        </div>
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
      <section className="ex" id="sample">
        <div className="ex__head">
          <p className="ex__label">
            / <T zh="样片和案例分析" ko="샘플 영상과 사례 분석" />
          </p>
          <Decode as="h2" className="ex__word" text="FILM" stagger={0.06} />
          <p className="ex__note">
            <T
              zh="用一份 GTA6 策划案做出来的真实成片，含剧情剧透。策划案、分镜、配音、字幕、信息卡和剪辑由程序自动完成；这是开发时的测试片，录像片段是手动挑选的。"
              ko="GTA6 기획안 하나로 실제로 만든 영상입니다(스포일러 있음). 기획안·콘티·음성·자막·정보 카드·편집은 프로그램이 자동으로 했고, 개발 중 시험 영상이라 녹화 조각은 손으로 골랐습니다."
            />
          </p>
        </div>
        <Sample />
      </section>

      {/* 4. 오늘 맛보기 */}
      <section className="today">
        <div className="today__head">
          <Decode as="h2" className="today__title" text="TODAY" stagger={0.06} />
          <p className="today__meta">
            <T zh={`数据日期 ${dataDate(trends)} · B站游戏区`} ko={`데이터 날짜 ${dataDate(trends)} · B站 게임 분야`} />
          </p>
        </div>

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
        <Link href="/trends" className="today__more">
          <T zh="查看全部趋势 →" ko="전체 트렌드 보기 →" />
        </Link>
      </section>

      {/* 5. 인기 영상 해부 예시 (과거 실제 실행 결과) */}
      <section className="ex" id="dissect">
        <div className="ex__head">
          <p className="ex__label">
            / <T zh="爆款拆解示例" ko="인기 영상 해부 예시" />
          </p>
          <Decode as="h2" className="ex__word" text="DISSECT" stagger={0.06} />
          <p className="ex__note">
            <T
              zh={`真实运行结果：${dx.fetched_at.slice(0, 10)} 抓取${dx.game_zh}近 14 天的热门视频 ${dx.videos_dissected} 条，AI 逐段拆解开场、结构和节奏。下面是其中一条。`}
              ko={`실제 실행 결과: ${dx.fetched_at.slice(0, 10)} 원신 최근 14일 인기 영상 ${dx.videos_dissected}개를 모아 AI 가 시작·구성·리듬을 구간별로 해부했습니다. 아래는 그중 한 편입니다(내용은 AI 원문, 중국어).`}
            />
          </p>
        </div>

        <div className="dis" data-reveal>
          <a className="dis__video" href={`https://www.bilibili.com/video/${dx.video.bvid}`} target="_blank" rel="noopener noreferrer">
            <span className="dis__kind">{dx.video.video_kind}</span>
            <span className="dis__title">{dx.video.title}</span>
            <span className="dis__meta">
              <span>@{dx.video.author}</span>
              <span>
                ▶ <T zh={bigNumber(dx.video.view, "zh")} ko={bigNumber(dx.video.view, "ko")} />
              </span>
              <span>{mmss(dx.video.duration_sec)}</span>
              <span>
                <T zh="互动率" ko="반응률" /> {dx.video.engagement_rate_pct}%
              </span>
              <span className="v__go">↗</span>
            </span>
          </a>

          <div className="dis__hook">
            <span className="tag tag--pink">
              <T zh="开场钩子" ko="시작 훅" /> · {dx.hook.type} · {dx.hook.start}–{dx.hook.end}s
            </span>
            <q>{dx.hook.quote_zh}</q>
          </div>

          <div className="tl" aria-hidden="true">
            {dx.segments.map((s, i) => (
              <i key={i} className={i === 0 ? "is-hook" : ""} style={{ flexGrow: Math.max(1, s.end - s.start) }}>
                <b>{i + 1}</b>
              </i>
            ))}
          </div>
          <div className="tl__axis" aria-hidden="true">
            <span>00:00</span>
            <span>{mmss(segTotal)}</span>
          </div>

          <ol className="segs">
            {dx.segments.map((s, i) => (
              <li key={i}>
                <span className="segs__n">{i + 1}</span>
                <span className="segs__t">
                  {mmss(s.start)}–{mmss(s.end)}
                </span>
                <span className="segs__role">{s.role}</span>
                <p>{s.what_zh}</p>
              </li>
            ))}
          </ol>
        </div>

        <div className="tips" data-reveal>
          <p className="tips__label">
            <T zh={`从 ${dx.videos_dissected} 条热门归纳的做法`} ko={`인기 영상 ${dx.videos_dissected}개에서 뽑은 방법`} />
          </p>
          <div className="tips__grid">
            {dx.tips.map((t, i) => (
              <div className="tip" key={i}>
                <span className="tip__topic">
                  0{i + 1} · {t.topic}
                </span>
                <p>{t.tip_zh}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 6. 콘티 미리보기 예시 (과거 실제 실행 결과) */}
      <section className="ex" id="preview">
        <div className="ex__head">
          <p className="ex__label">
            / <T zh="分镜预览示例" ko="콘티 미리보기 예시" />
          </p>
          <Decode as="h2" className="ex__word" text="PREVIEW" stagger={0.06} />
          <p className="ex__note">
            <T
              zh={`真实运行结果：${sb.plan_id.slice(5, 13).replace(/(\d{4})(\d{2})(\d{2})/, "$1-$2-$3")} 为${sb.game_zh}生成的策划案草稿，共 ${sb.shots.length} 个镜头、${sb.duration_sec} 秒。每个镜头写清时间、画面、台词、字幕和素材来源。`}
              ko={`실제 실행 결과: ${sb.plan_id.slice(5, 13).replace(/(\d{4})(\d{2})(\d{2})/, "$1-$2-$3")} 원신으로 만든 기획안 초안, 컷 ${sb.shots.length}개·${sb.duration_sec}초입니다. 컷마다 시간·화면·대사·자막·소재 출처가 적혀 있습니다(내용은 AI 원문, 중국어).`}
            />
          </p>
        </div>

        <div className="sbd" data-reveal>
          <p className="sbd__title">{sb.title}</p>
          <p className="sbd__hook">
            <span className="tag tag--pink">
              <T zh="开场钩子" ko="시작 훅" /> · {sb.hook.type}
            </span>
            <q>{sb.hook.line_zh}</q>
          </p>
        </div>

        <Shots shots={sb.shots} />
      </section>

      {/* 7. 자주 묻는 질문 */}
      <section className="faq" id="faq">
        <Decode as="h2" className="faq__title" text="FAQ" stagger={0.08} />
        <Faq items={FAQ} />
      </section>
    </main>
  );
}
