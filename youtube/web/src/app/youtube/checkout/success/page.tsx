import Link from "next/link";
import { PageHead } from "@/components/PageHead";
import { T } from "@/components/T";

// 가상 결제 성공 화면 (12/15). /api/checkout 이 recordVirtualPayment() 로 기록을
// 남긴 뒤 여기로 리다이렉트한다. 실제 카드결제가 아니라는 점을 화면에도 명시한다.
// searchParams를 읽는 라우트라 prerender가 안 됨 — admin/youtube 페이지와 동일하게
// instant=false로 블로킹 라우트 허용(12/15, 동일 Vercel 배포 에러 재발 방지).
export const instant = false;

export default async function CheckoutSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const sp = await searchParams;
  const tier = typeof sp.tier === "string" ? sp.tier : "-";
  const credits = typeof sp.credits === "string" ? sp.credits : "-";
  const amount = typeof sp.amount === "string" ? Number(sp.amount) : 0;
  const ref = typeof sp.ref === "string" ? sp.ref : "-";

  return (
    <main className="page">
      <PageHead kicker="/ YOUTUBE / CHECKOUT" word="PAID">
        <T
          ko="결제가 완료됐습니다. 실제 카드 결제는 일어나지 않았습니다. 결제 수단 연동 전까지는 결제가 된 것으로 치고 크레딧을 지급하는 가상 결제입니다."
          en="Payment complete. No card was charged. Until payment is connected, this is a simulated payment that only grants credits."
        />
      </PageHead>

      <div className="page-body">
        <div>
          <p className="acct__label">
            <T ko="지급된 크레딧" en="Credits added" />
          </p>
          <p className="acct__num">+{credits}</p>
        </div>
        <div>
          <ul className="acct__prices">
            <li>
              <span>
                <T ko="구매 항목" en="Item" />
              </span>
              <span>{tier}</span>
            </li>
            <li>
              <span>
                <T ko="결제 금액" en="Amount" />
              </span>
              <span>{amount ? `₩${amount.toLocaleString()}` : <T ko="무료" en="Free" />}</span>
            </li>
            <li>
              <span>
                <T ko="거래 번호" en="Reference" />
              </span>
              <span>{ref}</span>
            </li>
          </ul>
          <div className="rowcard__acts" style={{ marginTop: 26 }}>
            <Link href={`/youtube/request?ref=${encodeURIComponent(ref)}`} className="go">
              <T ko="이 크레딧으로 쇼츠 만들기 →" en="Make a Short with these credits →" />
            </Link>
            <Link href="/youtube/account" className="go go--line">
              <T ko="마이페이지" en="Account" />
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
