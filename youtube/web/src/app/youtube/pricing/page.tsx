import Link from "next/link";
import { PageHead } from "@/components/PageHead";
import { PricingAll } from "@/components/Pricing";
import { T } from "@/components/T";
import { getPricingTiers } from "@/lib/db";

// 12/21: 전체 요금. 첫 화면에는 대표 요금제만 두고, 월 구독·연간 구독·추가 크레딧은 여기에 모았다.
export const instant = false;

export default async function PricingPage() {
  const tiers = await getPricingTiers();
  return (
    <main className="page">
      <PageHead kicker="/ YOUTUBE / PRICING" word="PRICING">
        <T ko="월 구독, 연간 구독, 추가 크레딧을 모두 볼 수 있습니다." en="All monthly plans, annual plans and extra credits." />
      </PageHead>
      <PricingAll tiers={tiers} />
      <div className="rowcard__acts" style={{ marginTop: 34 }}>
        <Link href="/youtube/account" className="go go--line">
          <T ko="내 구독과 크레딧 보기 →" en="My plan and credits →" />
        </Link>
        <Link href="/youtube" className="go go--line go--cream">
          ← YOUTUBE
        </Link>
      </div>
    </main>
  );
}
