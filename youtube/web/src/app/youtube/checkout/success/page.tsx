import Link from "next/link";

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
    <main className="mx-auto max-w-lg px-6 py-20 text-center">
      <p className="text-sm font-medium text-accent mb-2">가상(mock) 결제</p>
      <h1 className="text-2xl font-bold mb-4">결제가 완료됐습니다</h1>
      <p className="text-dim mb-8 normal-case leading-relaxed">
        실제 카드 결제는 처리되지 않았습니다. 구글 결제 링크 연동 전까지,
        결제가 성공했다고 가정하고 크레딧을 지급하는 검증용 화면입니다.
      </p>

      <div className="border border-line bg-panel p-5 text-left text-sm space-y-2 mb-8">
        <div className="flex justify-between">
          <span className="text-dim">요금제</span>
          <span className="font-medium">{tier}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-dim">결제 금액</span>
          <span className="font-medium">
            {amount ? `₩${amount.toLocaleString()}` : "무료"}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-dim">지급 크레딧</span>
          <span className="font-medium">{credits}개</span>
        </div>
        <div className="flex justify-between">
          <span className="text-dim">거래 번호</span>
          <span className="text-xs">{ref}</span>
        </div>
      </div>

      <Link
        href={`/youtube/request?credits=${encodeURIComponent(credits)}&ref=${encodeURIComponent(ref)}`}
        className="block w-full bg-accent text-background py-3 text-sm font-semibold tracking-wide hover:opacity-90 mb-3"
      >
        이 크레딧으로 쇼츠 제작 신청하기 →
      </Link>

      <div className="flex justify-center gap-3">
        <Link href="/youtube/my" className="border border-line px-4 py-2 text-sm hover:text-accent">
          내 신청 내역 보기
        </Link>
        <Link href="/youtube" className="border border-line px-4 py-2 text-sm hover:text-accent">
          요금제로 돌아가기
        </Link>
      </div>
    </main>
  );
}
