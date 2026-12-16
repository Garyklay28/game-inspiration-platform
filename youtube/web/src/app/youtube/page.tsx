import Link from "next/link";
import type { ReactNode } from "react";
import { Boot } from "@/components/Boot";
import { Decode } from "@/components/Decode";
import { T } from "@/components/T";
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

const FAQS = [
  {
    q: { ko: "새 영상을 만들어주나요?", en: "Does it generate new footage?" },
    a: {
      ko: "아니요. 올린 녹화본을 분석해서 자르고 이어 붙이는 편집입니다. 다른 사람의 화면·음성·음악은 가져오지 않습니다.",
      en: "No. It edits the recording you upload by cutting and joining scenes. It never takes other creators' footage, voice or music.",
    },
  },
  {
    q: { ko: "크레딧은 어떻게 차감되나요?", en: "How are credits spent?" },
    a: {
      ko: `영상 한 건을 신청할 때 ${REQUEST_COST} 크레딧이 차감됩니다. 남은 크레딧은 화면 왼쪽 위와 마이페이지에서 볼 수 있습니다.`,
      en: `Each video request costs ${REQUEST_COST} credits. Your balance is shown at the top left and on the account page.`,
    },
  },
  {
    q: { ko: "환불은 어떻게 하나요?", en: "How do refunds work?" },
    a: {
      ko: "소비자 보호 정책의 청약철회 규정을 따릅니다. 자세한 내용은 화면 아래 CONSUMER PROTECTION 문서를 확인하세요.",
      en: "Refunds follow the withdrawal rules in our consumer protection policy. See CONSUMER PROTECTION at the bottom of the page.",
    },
  },
  {
    q: { ko: "지금 결제하면 실제로 돈이 나가나요?", en: "Will I be charged if I pay now?" },
    a: {
      ko: "아니요. 결제 수단 연동(가맹점 키 발급)이 아직 안 돼 있어, 버튼을 누르면 결제가 된 것으로 치는 가상 결제로 크레딧만 지급됩니다.",
      en: "No. Payment is not connected yet, so the button runs a simulated payment that only grants credits. No card is charged.",
    },
  },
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

      <section className="sec" id="faq">
        <Head word="FAQ" title={<T ko="자주 묻는 질문" en="Frequently asked questions" />} />
        <div data-reveal>
          {FAQS.map((f, i) => (
            <details key={f.q.ko} className="faq__item">
              <summary>
                <span className="faq__num">0{i + 1}</span>
                <span className="faq__qt">
                  <T ko={f.q.ko} en={f.q.en} />
                </span>
                <span className="faq__plus" aria-hidden="true" />
              </summary>
              <p>
                <T ko={f.a.ko} en={f.a.en} />
              </p>
            </details>
          ))}
        </div>
      </section>
    </main>
  );
}
