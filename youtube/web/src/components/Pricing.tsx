import Link from "next/link";
import { T } from "./T";
import { Agree } from "./Agree";
import { ANNUAL_PAID_MONTHS, CREDIT_PACKS, REQUEST_COST, annualOf } from "@/lib/account";
import type { PricingTier } from "@/lib/mock-data";

// 12/21: 요금 표시. 첫 화면에는 대표 요금제 하나만(FeaturedPlan), 전체 상품은 /youtube/pricing 에서 보여 준다
// (월 구독, 연간 구독, 추가 크레딧).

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
const won = (n: number) => `₩${n.toLocaleString()}`;
const FEATURED = "plus";

function Perks({ tier }: { tier: PricingTier }) {
  return (
    <ul className="pod__list">
      {tier.perks.map((p) => (
        <li key={p}>
          <T ko={p} en={PERK_EN[p] ?? p} />
        </li>
      ))}
    </ul>
  );
}

/** 첫 화면: 대표 요금제 하나와 "더 자세히 보기". */
export function FeaturedPlan({ tiers }: { tiers: PricingTier[] }) {
  const tier = tiers.find((t) => t.id === FEATURED) ?? tiers.find((t) => t.priceKrw) ?? tiers[0];
  if (!tier) return null;
  const videos = Math.floor(tier.credits / REQUEST_COST);
  const perVideo = tier.priceKrw && videos ? Math.round(tier.priceKrw / videos) : 0;
  return (
    <div className="featured" data-reveal>
      <div className="pod pod--first">
        <div className="pod__top">
          <span className="pod__n">
            <T ko="대표 요금제" en="Most picked" />
          </span>
          <span className="pod__score">{won(tier.priceKrw ?? 0)}</span>
        </div>
        <h3 className="pod__name">
          {tier.name}
          <small style={{ display: "block", marginTop: 6, fontSize: "var(--t-note)", fontWeight: 400, color: "var(--faint)" }}>
            <T ko={`매월 · 크레딧 ${tier.credits}개 · 영상 약 ${videos}건`} en={`Per month · ${tier.credits} credits · about ${videos} videos`} />
          </small>
        </h3>
        <Perks tier={tier} />
        <form action="/api/checkout" method="post">
          <input type="hidden" name="tier" value={tier.id} />
          <Agree id="agree-featured" />
          <button type="submit" className="go go--wide">
            <T ko="구독하기" en="Subscribe" />
          </button>
        </form>
      </div>
      <div className="featured__side">
        {perVideo > 0 && (
          <p className="featured__big">
            <T ko={`영상 한 건에 약 ${won(perVideo)}`} en={`About ${won(perVideo)} per video`} />
          </p>
        )}
        <p className="note">
          <T
            ko="처음에는 무료 크레딧 20개로 영상 한 건을 만들어 볼 수 있습니다. 연간 구독과 추가 크레딧은 전체 요금에서 볼 수 있습니다."
            en="Start with 20 free credits, enough for one video. Annual plans and extra credits are on the full pricing page."
          />
        </p>
        <Link href="/youtube/pricing" className="go go--line">
          <T ko="더 자세히 보기 →" en="See all plans →" />
        </Link>
      </div>
    </div>
  );
}

/** 전체 상품: 월 구독, 연간 구독, 추가 크레딧. */
export function PricingAll({ tiers }: { tiers: PricingTier[] }) {
  const paid = tiers.filter((t) => t.priceKrw);
  return (
    <>
      <section className="admin-sec" id="monthly">
        <h2 className="ledger__title">
          <T ko="월 구독" en="Monthly plans" />
        </h2>
        <p className="note">
          <T ko={`매달 크레딧을 받습니다. 영상 한 건에 ${REQUEST_COST} 크레딧입니다.`} en={`Get credits every month. One video costs ${REQUEST_COST} credits.`} />
        </p>
        <div className="podium" style={{ marginTop: 22 }}>
          {tiers.map((tier, i) => (
            <div key={tier.id} className={"pod" + (tier.id === FEATURED ? " pod--first" : "")}>
              <div className="pod__top">
                <span className="pod__n">0{i + 1}</span>
                <span className="pod__score">{won(tier.priceKrw ?? 0)}</span>
              </div>
              <h3 className="pod__name">
                {tier.name}
                <small style={{ display: "block", marginTop: 6, fontSize: "var(--t-note)", fontWeight: 400, color: "var(--faint)" }}>
                  <T ko={`${!tier.priceKrw ? "무료" : "매월"} · 크레딧 ${tier.credits}개`} en={`${!tier.priceKrw ? "Free" : "Per month"} · ${tier.credits} credits`} />
                </small>
              </h3>
              <Perks tier={tier} />
              <form action="/api/checkout" method="post">
                <input type="hidden" name="tier" value={tier.id} />
                <Agree id={`agree-tier-${tier.id}`} />
                <button type="submit" className={"go go--wide" + (tier.id === FEATURED ? "" : " go--line")}>
                  {!tier.priceKrw ? <T ko="무료로 시작" en="Start free" /> : <T ko="구독하기" en="Subscribe" />}
                </button>
              </form>
            </div>
          ))}
        </div>
      </section>

      <section className="admin-sec" id="annual">
        <h2 className="ledger__title">
          <T ko="연간 구독" en="Annual plans" />
        </h2>
        <p className="note">
          <T
            ko={`1년 치를 한 번에 결제하면 ${ANNUAL_PAID_MONTHS}개월 값만 냅니다. 12개월 치 크레딧을 결제할 때 한 번에 받습니다.`}
            en={`Pay for a year at once and pay for only ${ANNUAL_PAID_MONTHS} months. You get 12 months of credits at checkout.`}
          />
        </p>
        <div className="podium podium--2" style={{ marginTop: 22 }}>
          {paid.map((tier) => {
            const y = annualOf(tier);
            const saved = (tier.priceKrw ?? 0) * 12 - y.priceKrw;
            return (
              <div key={tier.id} className={"pod" + (tier.id === FEATURED ? " pod--first" : "")}>
                <div className="pod__top">
                  <span className="pod__n">
                    <T ko={`${12 - ANNUAL_PAID_MONTHS}개월 무료`} en={`${12 - ANNUAL_PAID_MONTHS} months free`} />
                  </span>
                  <span className="pod__score">{won(y.priceKrw)}</span>
                </div>
                <h3 className="pod__name">
                  <T ko={`${tier.name} 연간`} en={`${tier.name} annual`} />
                  <small style={{ display: "block", marginTop: 6, fontSize: "var(--t-note)", fontWeight: 400, color: "var(--faint)" }}>
                    <T ko={`매년 · 크레딧 ${y.credits.toLocaleString()}개`} en={`Per year · ${y.credits.toLocaleString()} credits`} />
                  </small>
                </h3>
                <ul className="pod__list">
                  <li>
                    <T ko={`한 달에 약 ${won(Math.round(y.priceKrw / 12))}`} en={`About ${won(Math.round(y.priceKrw / 12))} a month`} />
                  </li>
                  <li>
                    <T ko={`월 구독보다 1년에 ${won(saved)} 적게 냅니다`} en={`${won(saved)} less per year than monthly`} />
                  </li>
                  <li>
                    <T ko={`영상 약 ${Math.floor(y.credits / REQUEST_COST)}건`} en={`About ${Math.floor(y.credits / REQUEST_COST)} videos`} />
                  </li>
                </ul>
                <form action="/api/checkout" method="post">
                  <input type="hidden" name="tier" value={tier.id} />
                  <input type="hidden" name="billing" value="annual" />
                  <Agree id={`agree-annual-${tier.id}`} />
                  <button type="submit" className={"go go--wide" + (tier.id === FEATURED ? "" : " go--line")}>
                    <T ko="연간 구독하기" en="Subscribe yearly" />
                  </button>
                </form>
              </div>
            );
          })}
        </div>
      </section>

      <section className="admin-sec" id="credits">
        <h2 className="ledger__title">
          <T ko="추가 크레딧" en="Extra credits" />
        </h2>
        <p className="note">
          <T ko="구독과 별개로 필요할 때 한 번 사서 씁니다. 구독 크레딧에 더해집니다." en="Buy once whenever you need more. They add to your plan credits." />
        </p>
        <div className="podium" style={{ marginTop: 22 }}>
          {CREDIT_PACKS.map((pack) => (
            <div key={pack.id} className="pod">
              <div className="pod__top">
                <span className="pod__n">+{pack.credits.toLocaleString()} CR</span>
                <span className="pod__score">{won(pack.priceKrw)}</span>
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
                <button type="submit" className="go go--wide go--line">
                  <T ko="구매" en="Buy" />
                </button>
              </form>
            </div>
          ))}
        </div>
        <p className="note" style={{ marginTop: 28 }}>
          <T
            ko="결제 수단 연동(가맹점 키 발급)은 아직 안 돼 있습니다. 지금은 버튼을 누르면 결제가 된 것으로 치는 가상 결제로 크레딧이 지급되고, 카드에서 돈이 나가지 않습니다."
            en="Payment is not connected yet. For now the buttons run a simulated payment that grants credits, and no card is charged."
          />
        </p>
      </section>
    </>
  );
}
