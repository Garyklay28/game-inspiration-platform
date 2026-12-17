import Link from "next/link";
import type { ReactNode } from "react";
import { Boot } from "@/components/Boot";
import { Decode } from "@/components/Decode";
import { T } from "@/components/T";
import { Agree } from "@/components/Agree";
import { CREDIT_PACKS, REQUEST_COST } from "@/lib/account";
import { getPricingTiers } from "@/lib/db";

// getPricingTiers가 connection()을 쓰면서(요금제가 Supabase 연동 후 바뀔 수 있어
// 정적 캐시에 구워지면 안 됨) 이 페이지도 블로킹 렌더가 필요해졌다.
export const instant = false;

const STEPS = [
  {
    word: "UPLOAD",
    ko: "게임과 영상 방향을 적고, 직접 녹화한 플레이 영상을 올립니다. 녹화본이 없으면 이미지 몇 장으로도 만들 수 있습니다.",
    en: "Pick the game, describe what you want, and upload your own gameplay recording. No recording? A few images work too.",
  },
  {
    word: "CUT",
    ko: "에이전트가 녹화본을 보고 기획안을 쓰고, 쓸 장면을 골라 세로 화면으로 자르고 자막을 붙입니다. 접수 후 몇 분 안에 끝납니다.",
    en: "The agent watches the recording, writes a plan, picks the scenes, crops them to vertical and adds captions. It takes a few minutes.",
  },
  {
    word: "EXPORT",
    ko: "결과를 편집 화면에서 열어 컷·속도·소리 크기를 조금씩 고치거나, 그대로 내려받습니다.",
    en: "Open the result in the editor to adjust cuts, speed and volume, or download it as it is.",
  },
];

// 12/17: 이 사이트에서 영상이 만들어지는 순서(자주 묻는 질문은 문의 게시판으로 옮겼다).
const FLOW: { no: string; ko: string; en: string; subKo: string; subEn: string; who: "you" | "auto" }[] = [
  { no: "01", ko: "게임 고르고 녹화 올리기", en: "Pick a game, upload", subKo: "녹화본(400MB까지) 또는 이미지", subEn: "A recording (up to 400 MB) or images", who: "you" },
  { no: "02", ko: "기획안 받기", en: "Get the plan", subKo: "컷 구성·자막·형식·음악 추천", subEn: "Cuts, captions, format and music picks", who: "auto" },
  { no: "03", ko: "고치고 확정", en: "Edit and confirm", subKo: "제목·자막·형식·자막 스타일 고르기", subEn: "Title, captions, format, caption style", who: "you" },
  { no: "04", ko: "영상 제작", en: "Render", subKo: "세로 쇼츠로 자르고 자막 넣기", subEn: "Cut to a vertical Short with captions", who: "auto" },
  { no: "05", ko: "편집 화면에서 다듬기", en: "Fine-tune in the editor", subKo: "컷 길이·속도·소리·색 (선택)", subEn: "Cut length, speed, sound, colour (optional)", who: "you" },
  { no: "06", ko: "내려받기", en: "Download", subKo: "MY SHORTS 에서 mp4 받기", subEn: "Get the mp4 from MY SHORTS", who: "you" },
];

// 요금제 혜택 글은 DB(pricing_tiers.perks)에서 한국어로 온다. 아는 문장은 영어로도 보여 준다.
const PERK_EN: Record<string, string> = {
  "체험용 크레딧 20개": "20 trial credits",
  "워터마크 포함 프리뷰(720p)": "Watermarked preview (720p)",
  "BYOK 사용 불가": "BYOK not available",
  "크레딧 300개 (생성 약 15회분, 100크레딧=5회 기준)": "300 credits (about 15 videos)",
  "1080p 최종본 다운로드": "1080p final download",
  "BYOK 폴백 사용 가능": "BYOK fallback available",
  "크레딧 1200개": "1,200 credits",
  "우선 처리 큐": "Priority queue",
  "BYOK 폴백 + 사용량 알림": "BYOK fallback + usage alerts",
};

/** 구간 머리: 왼쪽 큰 영어 낱말, 오른쪽 기준선에 제목과 설명 (메인·B站 버전과 같은 짜임) */
function Head({ word, title, children }: { word: string; title: ReactNode; children?: ReactNode }) {
  return (
    <div className="head" data-reveal>
      <Decode as="h2" className="word" text={word} stagger={0.05} />
      <div>
        <h3 className="title">{title}</h3>
        <p className="note">{children}</p>
      </div>
    </div>
  );
}

// YouTube 버전 첫 화면 — 장유림 담당.
// 하는 일은 "영상 생성"이 아니라 올린 녹화본을 자르고 이어 붙이는 "영상 편집"이다(12/4 피드백).
// 12/16: 메인 사이트(CUTSCENE)·B站 버전과 같은 CRT 디자인으로 다시 짰다.
export default async function YouTubePage() {
  const tiers = await getPricingTiers();
  const boot = [
    "> cutscene --platform youtube",
    "> recording → scenes → vertical crop → captions",
    `> ${REQUEST_COST} credits per video · 20 free credits to start`,
    "> ready.",
  ];

  return (
    <main>
      <section className="hero">
        <div className="hero__crt" aria-hidden="true" />
        <div className="hero__shade" aria-hidden="true" />
        <div className="grain" aria-hidden="true" />
        <div className="hero__in">
          <div>
            <h1 className="hero-title">
              <Decode as="span" className="hero-title__line" text="DECODING" stagger={0.075} />
              <Decode as="span" className="hero-title__line hero-title__line--hot" text="YOUTUBE" stagger={0.075} />
            </h1>
            <p className="hero-copy">
              <T
                ko="녹화한 게임 플레이를 올리면 에이전트가 장면을 골라 자르고 자막을 붙여 쇼츠로 만듭니다. 결과는 편집 화면에서 직접 고칠 수 있습니다."
                en="Upload your gameplay recording. The agent picks the scenes, cuts them and adds captions to make a Short. You can fine-tune the result in the editor."
              />
            </p>
          </div>
          <Boot lines={boot} />
          <div className="hero-actions">
            <Link href="/youtube/request" className="go go--big">
              <small>
                <T ko="녹화본으로 쇼츠 만들기" en="Turn a recording into a Short" />
              </small>
              <b>MAKE A SHORT</b>
              <i aria-hidden="true">→</i>
            </Link>
            <Link href="/youtube/my" className="go go--big go--cream">
              <small>
                <T ko="만든 영상 보기 · 편집 · 내려받기" en="View, edit and download your videos" />
              </small>
              <b>MY SHORTS</b>
              <i aria-hidden="true">→</i>
            </Link>
          </div>
        </div>
      </section>

      <section className="sec" id="how">
        <Head word="HOW" title={<T ko="올리고, 자르고, 내보냅니다" en="Upload, cut, export" />}>
          <T ko="새 영상을 지어내지 않습니다. 직접 녹화한 화면을 편집합니다." en="Nothing is made up. It edits the footage you recorded yourself." />
        </Head>
        <div className="how__grid" data-reveal>
          {STEPS.map((s, i) => (
            <div className="step" key={s.word}>
              <p className="step__num">0{i + 1}</p>
              <p className="step__word">{s.word}</p>
              <p className="step__copy">
                <T ko={s.ko} en={s.en} />
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="sec" id="flow">
        <Head word="FLOW" title={<T ko="이 순서로 만들어집니다" en="How a Short gets made" />} />
        <div className="flow" data-reveal>
          <ol className="flow__row">
            {FLOW.map((f, i) => (
              <li key={f.no} className={"flow__node flow__node--" + f.who}>
                <span className="flow__no">{f.no}</span>
                <strong>
                  <T ko={f.ko} en={f.en} />
                </strong>
                <span className="flow__sub">
                  <T ko={f.subKo} en={f.subEn} />
                </span>
                <em>{f.who === "you" ? <T ko="내가 하는 일" en="You" /> : <T ko="자동" en="Automatic" />}</em>
                {i < FLOW.length - 1 && <i className="flow__arrow" aria-hidden="true" />}
              </li>
            ))}
          </ol>
          <p className="flow__skip">
            <span aria-hidden="true">01 ┄┄▶ 04</span>
            <T
              ko="신청할 때 '바로 영상까지'를 고르면 03(고치고 확정)을 건너뛰고 기획안의 추천대로 만듭니다."
              en="Choose 'Straight to video' when you submit to skip step 03 and render with the plan's recommendations."
            />
          </p>
          <div className="rowcard__acts" style={{ marginTop: 26 }}>
            <Link href="/youtube/request" className="go">
              <T ko="쇼츠 만들기 →" en="Make a Short →" />
            </Link>
            <Link href="/youtube/support#faq" className="go go--line">
              <T ko="자주 묻는 질문 · 문의 게시판 →" en="FAQ & support board →" />
            </Link>
          </div>
        </div>
      </section>

      <section className="sec" id="examples">
        <Head word="EXAMPLES" title={<T ko="이 사이트에서 만든 쇼츠" en="Shorts made on this site" />}>
          <T ko="게임 녹화본을 올려서 받은 영상 세 편입니다. 소리는 영상 아래 버튼으로 켭니다." en="Three videos made from uploaded game recordings. Turn the sound on with the controls." />
        </Head>
        <div className="examples" data-reveal>
          {[1, 2, 3].map((n) => (
            <figure className="examples__item" key={n}>
              <video src={`/examples/example_${n}.mp4`} poster={`/examples/poster_${n}.jpg`} autoPlay muted loop playsInline controls preload="metadata" />
              <figcaption>0{n}</figcaption>
            </figure>
          ))}
        </div>
      </section>

      <section className="sec" id="pricing">
        <Head word="PRICING" title={<T ko="월 구독" en="Monthly plans" />}>
          <T ko={`매달 크레딧을 받습니다. 영상 한 건에 ${REQUEST_COST} 크레딧입니다.`} en={`Get credits every month. One video costs ${REQUEST_COST} credits.`} />
        </Head>
        <div className="podium" data-reveal>
          {tiers.map((tier, i) => (
            <div key={tier.id} className={"pod" + (i === 1 ? " pod--first" : "")}>
              <div className="pod__top">
                <span className="pod__n">0{i + 1}</span>
                <span className="pod__score">{!tier.priceKrw ? "₩0" : `₩${tier.priceKrw.toLocaleString()}`}</span>
              </div>
              <h3 className="pod__name">
                {tier.name}
                <small style={{ display: "block", marginTop: 6, fontSize: "var(--t-note)", fontWeight: 400, color: "var(--faint)" }}>
                  <T
                    ko={`${!tier.priceKrw ? "무료" : "매월"} · 크레딧 ${tier.credits}개`}
                    en={`${!tier.priceKrw ? "Free" : "Per month"} · ${tier.credits} credits`}
                  />
                </small>
              </h3>
              <ul className="pod__list">
                {tier.perks.map((p) => (
                  <li key={p}>
                    <T ko={p} en={PERK_EN[p] ?? p} />
                  </li>
                ))}
              </ul>
              <form action="/api/checkout" method="post">
                <input type="hidden" name="tier" value={tier.id} />
                <Agree id={`agree-tier-${tier.id}`} />
                <button type="submit" className={"go go--wide" + (i === 1 ? "" : " go--line")}>
                  {!tier.priceKrw ? <T ko="무료로 시작" en="Start free" /> : <T ko="구독하기" en="Subscribe" />}
                </button>
              </form>
            </div>
          ))}
        </div>
      </section>

      <section className="sec" id="credits">
        <Head word="CREDITS" title={<T ko="추가 크레딧" en="Extra credits" />}>
          <T ko="월 구독과 별개로 필요할 때 한 번 사서 씁니다. 구독 크레딧에 더해집니다." en="Buy once whenever you need more. They add to your plan credits." />
        </Head>
        <div className="podium" data-reveal>
          {CREDIT_PACKS.map((pack, i) => (
            <div key={pack.id} className="pod">
              <div className="pod__top">
                <span className="pod__n">+{pack.credits.toLocaleString()} CR</span>
                <span className="pod__score">₩{pack.priceKrw.toLocaleString()}</span>
              </div>
              <h3 className="pod__name">
                <T ko={pack.name} en={`${pack.credits.toLocaleString()} credits`} />
              </h3>
              <ul className="pod__list">
                <li>
                  <T ko={`크레딧 1개당 약 ₩${Math.round(pack.priceKrw / pack.credits)}`} en={`About ₩${Math.round(pack.priceKrw / pack.credits)} per credit`} />
                </li>
                <li>
                  <T ko={`영상 약 ${Math.floor(pack.credits / REQUEST_COST)}건`} en={`About ${Math.floor(pack.credits / REQUEST_COST)} videos`} />
                </li>
              </ul>
              <form action="/api/checkout" method="post">
                <input type="hidden" name="pack" value={pack.id} />
                <Agree id={`agree-pack-${pack.id}`} />
                <button type="submit" className={"go go--wide go--line" + (i === 0 ? "" : "")}>
                  <T ko="구매" en="Buy" />
                </button>
              </form>
            </div>
          ))}
        </div>
        <p className="note" style={{ marginTop: 28 }}>
          <T
            ko="결제 수단 연동(가맹점 키 발급)은 아직 안 돼 있습니다. 지금은 버튼을 누르면 결제가 된 것으로 치는 가상 결제로 크레딧이 지급되며, 실제 카드 결제는 일어나지 않습니다."
            en="Payment is not connected yet. For now the buttons run a simulated payment that grants credits, and no card is charged."
          />
        </p>
      </section>
    </main>
  );
}
