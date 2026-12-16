import Link from "next/link";
import type { ReactNode } from "react";
import { Boot } from "@/components/Boot";
import { Decode } from "@/components/Decode";
import { CREDIT_PACKS, REQUEST_COST } from "@/lib/account";
import { getPricingTiers } from "@/lib/db";

// getPricingTiers가 connection()을 쓰면서(요금제가 Supabase 연동 후 바뀔 수 있어
// 정적 캐시에 구워지면 안 됨) 이 페이지도 블로킹 렌더가 필요해졌다.
export const instant = false;

const STEPS = [
  { word: "UPLOAD", copy: "게임과 영상 방향을 적고, 직접 녹화한 플레이 영상을 올립니다. 녹화본이 없으면 이미지 몇 장으로도 만들 수 있습니다." },
  { word: "CUT", copy: "에이전트가 녹화본을 보고 쓸 장면을 고른 뒤, 세로 화면으로 자르고 자막을 붙입니다. 접수 후 몇 분 안에 끝납니다." },
  { word: "EXPORT", copy: "결과를 편집 화면에서 열어 컷·속도·소리 크기를 조금씩 고치거나, 그대로 내려받습니다." },
];

const FAQS = [
  {
    q: "새 영상을 만들어주나요?",
    a: "아니요. 올린 녹화본을 분석해서 자르고 이어 붙이는 편집입니다. 다른 사람의 화면·음성·음악은 가져오지 않습니다.",
  },
  {
    q: "크레딧은 어떻게 차감되나요?",
    a: `영상 한 건을 신청할 때 ${REQUEST_COST} 크레딧이 차감됩니다. 남은 크레딧은 화면 왼쪽 위와 마이페이지에서 볼 수 있습니다.`,
  },
  {
    q: "환불은 어떻게 하나요?",
    a: "소비자 보호 정책의 청약철회 규정을 따릅니다. 자세한 내용은 화면 아래 CONSUMER PROTECTION 문서를 확인하세요.",
  },
  {
    q: "지금 결제하면 실제로 돈이 나가나요?",
    a: "아니요. 결제 수단 연동(가맹점 키 발급)이 아직 안 돼 있어, 버튼을 누르면 결제가 된 것으로 치는 가상 결제로 크레딧만 지급됩니다.",
  },
];

/** 구간 머리: 왼쪽 큰 영어 낱말, 오른쪽 기준선에 제목과 설명 (메인·B站 버전과 같은 짜임) */
function Head({ word, title, children }: { word: string; title: string; children?: ReactNode }) {
  return (
    <div className="head" data-reveal>
      <Decode as="h2" className="word" text={word} stagger={0.05} />
      <div lang="ko">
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
    "> 녹화본 → 장면 고르기 → 세로 자르기 → 자막",
    `> 영상 한 건 ${REQUEST_COST} 크레딧 · 가입하면 20 크레딧`,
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
            <p className="hero-copy" lang="ko">
              녹화한 게임 플레이를 올리면 에이전트가 장면을 골라 자르고 자막을 붙여 쇼츠로 만듭니다. 결과는 편집 화면에서
              직접 고칠 수 있습니다.
            </p>
          </div>
          <Boot lines={boot} />
          <div className="hero-actions">
            <Link href="/youtube/request" className="go go--big">
              <small lang="ko">녹화본으로 쇼츠 만들기</small>
              <b>MAKE A SHORT</b>
              <i aria-hidden="true">→</i>
            </Link>
            <Link href="/youtube/my" className="go go--big go--cream">
              <small lang="ko">만든 영상 보기 · 편집 · 내려받기</small>
              <b>MY SHORTS</b>
              <i aria-hidden="true">→</i>
            </Link>
          </div>
        </div>
      </section>

      <section className="sec" id="how">
        <Head word="HOW" title="올리고, 자르고, 내보냅니다">
          새 영상을 지어내지 않습니다. 직접 녹화한 화면을 편집합니다.
        </Head>
        <div className="how__grid" data-reveal>
          {STEPS.map((s, i) => (
            <div className="step" key={s.word}>
              <p className="step__num">0{i + 1}</p>
              <p className="step__word">{s.word}</p>
              <p className="step__copy" lang="ko">
                {s.copy}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="sec" id="pricing">
        <Head word="PRICING" title="월 구독">
          매달 크레딧을 받습니다. 영상 한 건에 {REQUEST_COST} 크레딧입니다.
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
                  {!tier.priceKrw ? "무료" : "매월"} · 크레딧 {tier.credits}개
                </small>
              </h3>
              <ul className="pod__list" lang="ko">
                {tier.perks.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
              <form action="/api/checkout" method="post">
                <input type="hidden" name="tier" value={tier.id} />
                <button type="submit" className={"go go--wide" + (i === 1 ? "" : " go--line")}>
                  {!tier.priceKrw ? "무료로 시작" : "구독하기"}
                </button>
              </form>
            </div>
          ))}
        </div>
      </section>

      <section className="sec" id="credits">
        <Head word="CREDITS" title="추가 크레딧">
          월 구독과 별개로 필요할 때 한 번 사서 씁니다. 구독 크레딧에 더해집니다.
        </Head>
        <div className="podium" data-reveal>
          {CREDIT_PACKS.map((pack, i) => (
            <div key={pack.id} className="pod">
              <div className="pod__top">
                <span className="pod__n">+{pack.credits.toLocaleString()} CR</span>
                <span className="pod__score">₩{pack.priceKrw.toLocaleString()}</span>
              </div>
              <h3 className="pod__name">{pack.name}</h3>
              <ul className="pod__list" lang="ko">
                <li>크레딧 1개당 약 ₩{Math.round(pack.priceKrw / pack.credits)}</li>
                <li>영상 약 {Math.floor(pack.credits / REQUEST_COST)}건</li>
              </ul>
              <form action="/api/checkout" method="post">
                <input type="hidden" name="pack" value={pack.id} />
                <button type="submit" className={"go go--wide go--line" + (i === 0 ? "" : "")}>
                  구매
                </button>
              </form>
            </div>
          ))}
        </div>
        <p className="note" lang="ko" style={{ marginTop: 28 }}>
          결제 수단 연동(가맹점 키 발급)은 아직 안 돼 있습니다. 지금은 버튼을 누르면 결제가 된 것으로 치는 가상 결제로
          크레딧이 지급되며, 실제 카드 결제는 일어나지 않습니다.
        </p>
      </section>

      <section className="sec" id="faq">
        <Head word="FAQ" title="자주 묻는 질문" />
        <div data-reveal lang="ko">
          {FAQS.map((f, i) => (
            <details key={f.q} className="faq__item">
              <summary>
                <span className="faq__num">0{i + 1}</span>
                <span className="faq__qt">{f.q}</span>
                <span className="faq__plus" aria-hidden="true" />
              </summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
      </section>
    </main>
  );
}
