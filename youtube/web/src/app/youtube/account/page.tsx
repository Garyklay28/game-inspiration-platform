import Link from "next/link";
import { getPricingTiers, getRequests } from "@/lib/db";
import { PageHead } from "@/components/PageHead";
import { LEGAL } from "@/lib/site";
import { Agree } from "@/components/Agree";
import { REQUEST_COST, getAccountStats, getCurrentAccount } from "@/lib/account";
import BarChart from "./BarChart";
import { T } from "@/components/T";

// 12/16: 교수님 피드백 반영 — 만든 영상 수와 환불 규정 링크를 추가.
// 12/15: 마이페이지 — 계정 정보, 구독, 크레딧 잔량, 사용량·지급량·결제액 차트와 내역.
// 계정은 이메일 쿠키로 구분한다(비밀번호 로그인 없음 — lib/account.ts 설명 참고).
export const instant = false;

const when = (iso: string) => new Date(iso).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" });
const ACTION: Record<string, { ko: string; en: string }> = {
  video_edit: { ko: "쇼츠 제작 신청", en: "Short request" },
  thumbnail_gen: { ko: "썸네일 생성", en: "Thumbnail" },
  script_gen: { ko: "대본 생성", en: "Script" },
};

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
          <T ko="이메일을 적으면 계정이 만들어지고 체험 크레딧 20개를 받습니다." en="Enter your email to create an account and get 20 trial credits." />
        </PageHead>
        <div className="page-body">
          <p className="page-body__side">
            <T ko="지금은 비밀번호 없이 이메일만으로 구분하는 시험 단계입니다. 같은 이메일을 적은 사람은 같은 계정을 보게 됩니다." en="This is a test stage with no password. Anyone who enters the same email sees the same account." />
          </p>
          <form action="/api/account/login" method="post" style={{ display: "grid", gap: 18, maxWidth: 560 }}>
            {sp.need === "1" && <p className="msg msg--ok">
                <T ko="먼저 계정이 필요합니다." en="You need an account first." />
              </p>}
            {sp.error === "1" && <p className="msg msg--err">
                <T ko="이메일을 다시 확인해주세요." en="Please check your email address." />
              </p>}
            <div className="field">
              <label className="field__label" htmlFor="acct-email">
                <T ko="이메일" en="Email" />
              </label>
              <input id="acct-email" type="email" name="email" required placeholder="you@example.com" />
            </div>
            <Agree id="agree-login" />
            <button type="submit" className="go">
              <T ko="시작하기 →" en="Start →" />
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
    { ko: "만든 영상", en: "Videos made", value: made.toLocaleString(), subKo: `신청 ${requests.length}건 중 완료`, subEn: `of ${requests.length} requests` },
    {
      ko: "이번 달 사용 크레딧",
      en: "Credits used this month",
      value: (stats?.usedThisMonth ?? 0).toLocaleString(),
      subKo: `누적 ${(stats?.usedTotal ?? 0).toLocaleString()}개`,
      subEn: `${(stats?.usedTotal ?? 0).toLocaleString()} all time`,
    },
    { ko: "누적 지급 크레딧", en: "Credits received", value: (stats?.grantedTotal ?? 0).toLocaleString(), subKo: "구독 + 추가 구매", subEn: "Plan + extra packs" },
    { ko: "누적 결제액", en: "Total paid", value: `₩${(stats?.paidTotalKrw ?? 0).toLocaleString()}`, subKo: "가상 결제", subEn: "Simulated payments" },
  ];

  return (
    <main className="page">
      <PageHead kicker="/ YOUTUBE / ACCOUNT" word="ACCOUNT">
        <T ko="계정, 구독, 크레딧 잔량과 사용·결제 내역입니다." en="Your account, plan, credit balance, and usage and payment history." />
      </PageHead>

      <div>
        <section className="acct" style={{ paddingTop: 0 }}>
          <div>
            <p className="acct__label">
              <T ko="남은 크레딧" en="Credits left" />
            </p>
            <p className="acct__num">{account.balance.toLocaleString()}</p>
            <p className="acct__hint">
              <T
                ko={`영상 약 ${Math.floor(account.balance / REQUEST_COST)}건 · 한 건에 ${REQUEST_COST} 크레딧`}
                en={`About ${Math.floor(account.balance / REQUEST_COST)} videos · ${REQUEST_COST} credits each`}
              />
            </p>
            <div className="rowcard__acts" style={{ marginTop: 22 }}>
              <Link href="/youtube/request" className="go">
                <T ko="쇼츠 만들기 →" en="Make a Short →" />
              </Link>
              <Link href="/youtube/pricing#credits" className="go go--line">
                <T ko="크레딧 충전" en="Get credits" />
              </Link>
            </div>
          </div>
          <div style={{ display: "grid", gap: 30 }}>
            <div>
              <p className="acct__label">
                <T ko="계정" en="Account" />
              </p>
              <ul className="acct__prices" style={{ marginTop: 12 }}>
                <li>
                  <span>
                    <T ko="이메일" en="Email" />
                  </span>
                  <span>{account.email}</span>
                </li>
                <li>
                  <span>
                    <T ko="가입일" en="Joined" />
                  </span>
                  <span>{when(account.createdAt)}</span>
                </li>
                <li>
                  <span>
                    <T ko="로그인 방식" en="Sign-in" />
                  </span>
                  <span>
                    <T ko="이메일(비밀번호 없음)" en="Email only (no password)" />
                  </span>
                </li>
              </ul>
              <form action="/api/account/logout" method="post" style={{ marginTop: 14 }}>
                <button type="submit" className="linkbtn">
                  <T ko="이 브라우저에서 나가기" en="Sign out of this browser" />
                </button>
              </form>
            </div>
            <div>
              <p className="acct__label">
                <T ko="구독" en="Plan" />
              </p>
              <ul className="acct__prices" style={{ marginTop: 12 }}>
                <li>
                  <span>
                    <T ko="요금제" en="Plan" />
                  </span>
                  <span style={{ color: "var(--accent)", fontWeight: 700 }}>{tier?.name ?? account.tierId}</span>
                </li>
                <li>
                  <span>
                    <T ko="월 요금" en="Monthly price" />
                  </span>
                  <span>{tier?.priceKrw ? `₩${tier.priceKrw.toLocaleString()}` : <T ko="무료" en="Free" />}</span>
                </li>
                <li>
                  <span>
                    <T ko="월 구독 크레딧" en="Monthly credits" />
                  </span>
                  <span>{tier?.credits ?? "-"}</span>
                </li>
                <li>
                  <span>
                    <T ko="환불 규정" en="Refund policy" />
                  </span>
                  <span>
                    <a href={LEGAL[2].href} className="linkbtn">
                      <T ko="청약철회·환불 안내 ↗" en="Withdrawal & refunds ↗" />
                    </a>
                  </span>
                </li>
              </ul>
              <div style={{ marginTop: 14 }}>
                <Link href="/youtube/pricing" className="linkbtn">
                  <T ko="구독 정보 자세히 보기" en="See plan details" />
                </Link>
              </div>
            </div>
          </div>
        </section>

        <section className="tiles">
          {tiles.map((t) => (
            <div key={t.ko} className="tile">
              <p className="tile__label">
                <T ko={t.ko} en={t.en} />
              </p>
              <p className="tile__num">{t.value}</p>
              <p className="tile__sub">
                <T ko={t.subKo} en={t.subEn} />
              </p>
            </div>
          ))}
        </section>

        {stats && (
          <>
            <section className="charts">
              <BarChart title="크레딧 사용량" titleEn="Credits used" unit="개" unitEn="" data={stats.usageByDay} />
              <BarChart title="지급된 크레딧" titleEn="Credits received" unit="개" unitEn="" data={stats.grantedByDay} />
              <BarChart title="결제액" titleEn="Payments" unit="원" unitEn=" KRW" data={stats.paidByDay} />
            </section>

            <section className="ledgers">
              <div>
                <h2 className="ledger__title">
                  <T ko="결제 내역" en="Payments" />
                </h2>
                <table className="ledger__table">
                  <thead>
                    <tr>
                      <th>
                        <T ko="일시" en="Date" />
                      </th>
                      <th>
                        <T ko="종류" en="Type" />
                      </th>
                      <th className="num">
                        <T ko="금액" en="Amount" />
                      </th>
                      <th className="num">
                        <T ko="크레딧" en="Credits" />
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.payments.map((p) => (
                      <tr key={p.ref}>
                        <td>{when(p.createdAt)}</td>
                        <td>
                          {p.kind === "topup" ? <T ko="추가 구매" en="Extra pack" /> : <T ko="구독" en="Plan" />} · {p.item}
                        </td>
                        <td className="num">₩{p.amountKrw.toLocaleString()}</td>
                        <td className="num">+{p.credits.toLocaleString()}</td>
                      </tr>
                    ))}
                    {stats.payments.length === 0 && (
                      <tr>
                        <td colSpan={4}>
                          <T ko="결제 내역이 없습니다." en="No payments yet." />
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <div>
                <h2 className="ledger__title">
                  <T ko="사용 내역" en="Usage" />
                </h2>
                <table className="ledger__table">
                  <thead>
                    <tr>
                      <th>
                        <T ko="일시" en="Date" />
                      </th>
                      <th>
                        <T ko="작업" en="Action" />
                      </th>
                      <th className="num">
                        <T ko="크레딧" en="Credits" />
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.usage.map((u, i) => (
                      <tr key={i}>
                        <td>{when(u.createdAt)}</td>
                        <td>{ACTION[u.action] ? <T ko={ACTION[u.action].ko} en={ACTION[u.action].en} /> : u.action}</td>
                        <td className="num">−{u.credits.toLocaleString()}</td>
                      </tr>
                    ))}
                    {stats.usage.length === 0 && (
                      <tr>
                        <td colSpan={3}>
                          <T ko="사용 내역이 없습니다." en="No usage yet." />
                        </td>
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
