import Link from "next/link";
import { getPricingTiers } from "@/lib/db";
import { REQUEST_COST, getAccountStats, getCurrentAccount } from "@/lib/account";
import BarChart from "./BarChart";

// 12/15: 마이페이지 — 계정 정보, 구독, 크레딧 잔량, 사용량·지급량·결제액 차트와 내역.
// 계정은 이메일 쿠키로 구분한다(비밀번호 로그인 없음 — lib/account.ts 설명 참고).
export const instant = false;

const when = (iso: string) => new Date(iso).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" });
const ACTION: Record<string, string> = { video_edit: "쇼츠 제작 신청", thumbnail_gen: "썸네일 생성", script_gen: "대본 생성" };

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const sp = await searchParams;
  const account = await getCurrentAccount();

  if (!account) {
    return (
      <main className="mx-auto max-w-md px-6 py-16 normal-case">
        <p className="text-[.68rem] tracking-[.1em] text-dim mb-2">/ 계정</p>
        <h1 className="text-2xl font-bold mb-4">이메일로 시작하기</h1>
        <p className="text-sm text-dim mb-6 leading-relaxed">
          이메일을 적으면 계정이 만들어지고 체험 크레딧 20개를 드립니다. 지금은 비밀번호 없이 이메일만으로
          구분하는 시험 단계라, 같은 이메일을 적은 사람은 같은 계정을 보게 됩니다.
        </p>
        {sp.need === "1" && <p className="text-sm text-accent mb-4">결제하려면 먼저 계정이 필요합니다.</p>}
        {sp.error === "1" && <p className="text-sm text-red-400 mb-4">이메일을 다시 확인해주세요.</p>}
        <form action="/api/account/login" method="post" className="flex gap-2">
          <input
            type="email"
            name="email"
            required
            placeholder="you@example.com"
            className="flex-1 border border-line bg-panel px-3 py-2 text-sm"
          />
          <button type="submit" className="bg-accent text-background px-4 py-2 text-sm font-semibold">
            시작
          </button>
        </form>
      </main>
    );
  }

  const [stats, tiers] = await Promise.all([getAccountStats(account), getPricingTiers()]);
  const tier = tiers.find((t) => t.id === account.tierId);
  const tiles = [
    { label: "크레딧 잔량", value: account.balance.toLocaleString(), sub: `신청 약 ${Math.floor(account.balance / REQUEST_COST)}건` },
    { label: "이번 달 사용", value: (stats?.usedThisMonth ?? 0).toLocaleString(), sub: `누적 ${(stats?.usedTotal ?? 0).toLocaleString()}` },
    { label: "누적 지급 크레딧", value: (stats?.grantedTotal ?? 0).toLocaleString(), sub: "구독 + 추가 구매" },
    { label: "누적 결제액", value: `₩${(stats?.paidTotalKrw ?? 0).toLocaleString()}`, sub: "가상 결제" },
  ];

  return (
    <main className="mx-auto max-w-4xl px-6 py-12 normal-case">
      <p className="text-[.68rem] tracking-[.1em] text-dim mb-2">/ 마이페이지</p>
      <h1 className="text-2xl font-bold mb-8">계정과 크레딧</h1>

      <section className="grid gap-4 sm:grid-cols-2 mb-8">
        <div className="border border-line bg-panel p-5 text-sm space-y-2">
          <h2 className="text-xs tracking-[.1em] text-accent mb-2">/ 계정 정보</h2>
          <div className="flex justify-between gap-4"><span className="text-dim">이메일</span><span className="truncate">{account.email}</span></div>
          <div className="flex justify-between gap-4"><span className="text-dim">가입일</span><span>{when(account.createdAt)}</span></div>
          <div className="flex justify-between gap-4"><span className="text-dim">로그인 방식</span><span>이메일(비밀번호 없음)</span></div>
          <form action="/api/account/logout" method="post" className="pt-2">
            <button type="submit" className="border border-line px-3 py-1 text-xs hover:text-accent">이 브라우저에서 나가기</button>
          </form>
        </div>
        <div className="border border-line bg-panel p-5 text-sm space-y-2">
          <h2 className="text-xs tracking-[.1em] text-accent mb-2">/ 구독</h2>
          <div className="flex justify-between gap-4"><span className="text-dim">요금제</span><span className="font-semibold">{tier?.name ?? account.tierId}</span></div>
          <div className="flex justify-between gap-4"><span className="text-dim">월 요금</span><span>{tier?.priceKrw ? `₩${tier.priceKrw.toLocaleString()}` : "무료"}</span></div>
          <div className="flex justify-between gap-4"><span className="text-dim">구독 크레딧</span><span>{tier?.credits ?? "-"}개</span></div>
          <div className="flex gap-2 pt-2">
            <Link href="/youtube" className="border border-line px-3 py-1 text-xs hover:text-accent">요금제 바꾸기</Link>
            <Link href="/youtube#credits" className="border border-line px-3 py-1 text-xs hover:text-accent">추가 크레딧 구매</Link>
          </div>
        </div>
      </section>

      <section className="grid gap-4 grid-cols-2 sm:grid-cols-4 mb-8">
        {tiles.map((t) => (
          <div key={t.label} className="border border-line bg-panel p-4">
            <p className="text-xs text-dim mb-1">{t.label}</p>
            <p className="text-2xl font-bold tabular-nums">{t.value}</p>
            <p className="text-[.7rem] text-dim mt-1">{t.sub}</p>
          </div>
        ))}
      </section>

      {stats && (
        <>
          <section className="grid gap-4 md:grid-cols-3 mb-8">
            <BarChart title="크레딧 사용량" unit="개" data={stats.usageByDay} />
            <BarChart title="지급된 크레딧" unit="개" data={stats.grantedByDay} />
            <BarChart title="결제액" unit="원" data={stats.paidByDay} />
          </section>

          <section className="grid gap-6 md:grid-cols-2">
            <div>
              <h2 className="text-xs tracking-[.1em] text-accent mb-3">/ 결제 내역</h2>
              <table className="w-full text-xs">
                <thead><tr className="text-dim text-left border-b border-line"><th className="py-1.5">일시</th><th>종류</th><th className="text-right">금액</th><th className="text-right pl-3">크레딧</th></tr></thead>
                <tbody>
                  {stats.payments.map((p) => (
                    <tr key={p.ref} className="border-b border-line">
                      <td className="py-1.5">{when(p.createdAt)}</td>
                      <td>{p.kind === "topup" ? "추가 구매" : "구독"} · {p.item}</td>
                      <td className="text-right tabular-nums">₩{p.amountKrw.toLocaleString()}</td>
                      <td className="text-right tabular-nums pl-3">+{p.credits.toLocaleString()}</td>
                    </tr>
                  ))}
                  {stats.payments.length === 0 && <tr><td colSpan={4} className="py-3 text-dim">결제 내역이 없습니다.</td></tr>}
                </tbody>
              </table>
            </div>
            <div>
              <h2 className="text-xs tracking-[.1em] text-accent mb-3">/ 사용 내역</h2>
              <table className="w-full text-xs">
                <thead><tr className="text-dim text-left border-b border-line"><th className="py-1.5">일시</th><th>작업</th><th className="text-right">크레딧</th></tr></thead>
                <tbody>
                  {stats.usage.map((u, i) => (
                    <tr key={i} className="border-b border-line">
                      <td className="py-1.5">{when(u.createdAt)}</td>
                      <td>{ACTION[u.action] ?? u.action}</td>
                      <td className="text-right tabular-nums">−{u.credits.toLocaleString()}</td>
                    </tr>
                  ))}
                  {stats.usage.length === 0 && <tr><td colSpan={3} className="py-3 text-dim">사용 내역이 없습니다.</td></tr>}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </main>
  );
}
