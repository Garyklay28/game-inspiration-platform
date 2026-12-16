import Link from "next/link";
import { getPricingTiers, getRequests } from "@/lib/db";
import { PageHead } from "@/components/PageHead";
import { LEGAL } from "@/lib/site";
import { REQUEST_COST, getAccountStats, getCurrentAccount } from "@/lib/account";
import BarChart from "./BarChart";

// 12/16: 교수님 피드백 반영 — 만든 영상 수와 환불 규정 링크를 추가.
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
      <main className="page">
        <PageHead kicker="/ YOUTUBE / ACCOUNT" word="ACCOUNT">
          이메일을 적으면 계정이 만들어지고 체험 크레딧 20개를 받습니다.
        </PageHead>
        <div className="page-body" lang="ko">
          <p className="page-body__side">
            지금은 비밀번호 없이 이메일만으로 구분하는 시험 단계입니다. 같은 이메일을 적은 사람은 같은 계정을 보게 됩니다.
          </p>
          <form action="/api/account/login" method="post" style={{ display: "grid", gap: 18, maxWidth: 560 }}>
            {sp.need === "1" && <p className="msg msg--ok">결제하려면 먼저 계정이 필요합니다.</p>}
            {sp.error === "1" && <p className="msg msg--err">이메일을 다시 확인해주세요.</p>}
            <div className="field">
              <label className="field__label" htmlFor="acct-email">
                이메일
              </label>
              <input id="acct-email" type="email" name="email" required placeholder="you@example.com" />
            </div>
            <button type="submit" className="go">
              시작하기 →
            </button>
          </form>
        </div>
      </main>
    );
  }

  const [stats, tiers, requests] = await Promise.all([getAccountStats(account), getPricingTiers(), getRequests(account.email)]);
  const tier = tiers.find((t) => t.id === account.tierId);
  const made = requests.filter((r) => r.status === "완료").length;
  const tiles = [
    { label: "만든 영상", value: made.toLocaleString(), sub: `신청 ${requests.length}건 중 완료` },
    { label: "이번 달 사용 크레딧", value: (stats?.usedThisMonth ?? 0).toLocaleString(), sub: `누적 ${(stats?.usedTotal ?? 0).toLocaleString()}개` },
    { label: "누적 지급 크레딧", value: (stats?.grantedTotal ?? 0).toLocaleString(), sub: "구독 + 추가 구매" },
    { label: "누적 결제액", value: `₩${(stats?.paidTotalKrw ?? 0).toLocaleString()}`, sub: "가상 결제" },
  ];

  return (
    <main className="page">
      <PageHead kicker="/ YOUTUBE / ACCOUNT" word="ACCOUNT">
        계정, 구독, 크레딧 잔량과 사용·결제 내역입니다.
      </PageHead>

      <div lang="ko">
        <section className="acct" style={{ paddingTop: 0 }}>
          <div>
            <p className="acct__label">남은 크레딧</p>
            <p className="acct__num">{account.balance.toLocaleString()}</p>
            <p className="acct__hint">
              영상 약 {Math.floor(account.balance / REQUEST_COST)}건 · 한 건에 {REQUEST_COST} 크레딧
            </p>
            <div className="rowcard__acts" style={{ marginTop: 22 }}>
              <Link href="/youtube/request" className="go">
                쇼츠 만들기 →
              </Link>
              <Link href="/youtube#credits" className="go go--line">
                크레딧 충전
              </Link>
            </div>
          </div>
          <div style={{ display: "grid", gap: 30 }}>
            <div>
              <p className="acct__label">계정</p>
              <ul className="acct__prices" style={{ marginTop: 12 }}>
                <li>
                  <span>이메일</span>
                  <span>{account.email}</span>
                </li>
                <li>
                  <span>가입일</span>
                  <span>{when(account.createdAt)}</span>
                </li>
                <li>
                  <span>로그인 방식</span>
                  <span>이메일(비밀번호 없음)</span>
                </li>
              </ul>
              <form action="/api/account/logout" method="post" style={{ marginTop: 14 }}>
                <button type="submit" className="linkbtn">
                  이 브라우저에서 나가기
                </button>
              </form>
            </div>
            <div>
              <p className="acct__label">구독</p>
              <ul className="acct__prices" style={{ marginTop: 12 }}>
                <li>
                  <span>요금제</span>
                  <span style={{ color: "var(--accent)", fontWeight: 700 }}>{tier?.name ?? account.tierId}</span>
                </li>
                <li>
                  <span>월 요금</span>
                  <span>{tier?.priceKrw ? `₩${tier.priceKrw.toLocaleString()}` : "무료"}</span>
                </li>
                <li>
                  <span>월 구독 크레딧</span>
                  <span>{tier?.credits ?? "-"}개</span>
                </li>
                <li>
                  <span>환불 규정</span>
                  <span>
                    <a href={LEGAL[2].href} className="linkbtn">
                      청약철회·환불 안내 ↗
                    </a>
                  </span>
                </li>
              </ul>
              <div style={{ marginTop: 14 }}>
                <Link href="/youtube#pricing" className="linkbtn">
                  요금제 바꾸기
                </Link>
              </div>
            </div>
          </div>
        </section>

        <section className="tiles">
          {tiles.map((t) => (
            <div key={t.label} className="tile">
              <p className="tile__label">{t.label}</p>
              <p className="tile__num">{t.value}</p>
              <p className="tile__sub">{t.sub}</p>
            </div>
          ))}
        </section>

        {stats && (
          <>
            <section className="charts">
              <BarChart title="크레딧 사용량" unit="개" data={stats.usageByDay} />
              <BarChart title="지급된 크레딧" unit="개" data={stats.grantedByDay} />
              <BarChart title="결제액" unit="원" data={stats.paidByDay} />
            </section>

            <section className="ledgers">
              <div>
                <h2 className="ledger__title">결제 내역</h2>
                <table className="ledger__table">
                  <thead>
                    <tr>
                      <th>일시</th>
                      <th>종류</th>
                      <th className="num">금액</th>
                      <th className="num">크레딧</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.payments.map((p) => (
                      <tr key={p.ref}>
                        <td>{when(p.createdAt)}</td>
                        <td>
                          {p.kind === "topup" ? "추가 구매" : "구독"} · {p.item}
                        </td>
                        <td className="num">₩{p.amountKrw.toLocaleString()}</td>
                        <td className="num">+{p.credits.toLocaleString()}</td>
                      </tr>
                    ))}
                    {stats.payments.length === 0 && (
                      <tr>
                        <td colSpan={4}>결제 내역이 없습니다.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <div>
                <h2 className="ledger__title">사용 내역</h2>
                <table className="ledger__table">
                  <thead>
                    <tr>
                      <th>일시</th>
                      <th>작업</th>
                      <th className="num">크레딧</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.usage.map((u, i) => (
                      <tr key={i}>
                        <td>{when(u.createdAt)}</td>
                        <td>{ACTION[u.action] ?? u.action}</td>
                        <td className="num">−{u.credits.toLocaleString()}</td>
                      </tr>
                    ))}
                    {stats.usage.length === 0 && (
                      <tr>
                        <td colSpan={3}>사용 내역이 없습니다.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </div>
    </main>
  );
}
