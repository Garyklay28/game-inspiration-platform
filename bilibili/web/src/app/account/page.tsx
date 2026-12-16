import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AccountSettings } from "@/components/AccountSettings";
import { Decode } from "@/components/Decode";
import { SignOut } from "@/components/SignOut";
import { T } from "@/components/T";
import { STATUS, type Status } from "@/lib/jobs";
import { serverSupabase } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "我的账户 | CUTSCENE BILIBILI",
};

type Row = { id: number; delta: number; balance_after: number; reason: string; created_at: string };
type JobRow = { id: string; status: Status; created_at: string; title: string | null; games: { zh: string; ko: string } | null };
type Price = { kind: string; credits: number; label_zh: string; label_ko: string };

const REASON: Record<string, { zh: string; ko: string }> = {
  signup_bonus: { zh: "注册赠送", ko: "가입 보너스" },
  job: { zh: "生成扣除", ko: "생성 차감" },
  refund: { zh: "退回积分", ko: "크레딧 환불" },
  topup: { zh: "会员积分到账", ko: "멤버십 크레딧 지급" },
  admin: { zh: "调整", ko: "조정" },
};

function when(iso: string): string {
  return new Date(iso).toLocaleString("sv-SE", { timeZone: "Asia/Shanghai", hour12: false }).slice(0, 16);
}

export default async function AccountPage() {
  const supabase = await serverSupabase();
  if (!supabase) redirect("/login");
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims) redirect("/login");

  const [{ data: profile }, { data: ledger }, { data: prices }, { data: jobRows }, { data: filmRows }, { data: member }, { data: top }] = await Promise.all([
    supabase.from("profiles").select("credits, created_at").eq("id", claims.sub).maybeSingle(),
    supabase.from("credit_ledger").select("id, delta, balance_after, reason, created_at").order("created_at", { ascending: false }).limit(30),
    supabase.from("pricing").select("kind, credits, label_zh, label_ko").order("credits", { ascending: false }),
    supabase.from("jobs").select("id, status, created_at, title:plan->titles->>0, games(zh, ko)").order("created_at", { ascending: false }).limit(20),
    supabase.from("films").select("job_id, status").in("status", ["queued", "running", "done"]).order("created_at", { ascending: false }).limit(50),
    supabase.from("memberships").select("expires_at, membership_plans(name_zh, name_ko, sort)").gt("expires_at", new Date().toISOString()).maybeSingle(),
    supabase.from("membership_plans").select("sort").eq("active", true).order("sort", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const membership = member as unknown as { expires_at: string; membership_plans: { name_zh: string; name_ko: string; sort: number } | null } | null;
  // 2026-12-16 사용자: 계정 페이지에서 버튼 하나로 멤버십 페이지에 가서 등급을 바꾼다. 낮추기는 안 되므로 맨 위 등급이면 버튼을 두지 않는다
  const topTier = !!membership && !!top && (membership.membership_plans?.sort ?? 0) >= top.sort;
  const films = new Map<string, string>(); // 기획안 → 가장 최근 영상의 상태
  for (const f of filmRows ?? []) if (!films.has(f.job_id)) films.set(f.job_id, f.status);
  const jobs = (jobRows ?? []) as unknown as JobRow[];
  const credits = profile?.credits ?? 0;
  const rows = (ledger ?? []) as Row[];
  const list = (prices ?? []) as Price[];
  const plan = list.find((p) => p.kind === "plan");

  return (
    <main className="page page--narrow">
      <header className="page-head">
        <p className="page-head__kicker">/ BILIBILI · ACCOUNT</p>
        <Decode as="h1" className="page-head__title" text="ACCOUNT" stagger={0.05} />
        <div className="page-head__meta">
          <span className="acct__email">{claims.email as string}</span>
          <br />
          <SignOut />
        </div>
      </header>

      <section className="acct">
        <div className="acct__balance">
          <p className="acct__label">
            <T zh="积分余额" ko="크레딧 잔액" />
          </p>
          <p className="acct__num">{credits}</p>
          {plan && (
            <p className="acct__hint">
              <T
                zh={`够生成 ${Math.floor(credits / plan.credits)} 份策划案`}
                ko={`기획안 ${Math.floor(credits / plan.credits)}개를 만들 수 있습니다`}
              />
            </p>
          )}
          <p className="acct__member">
            {membership ? (
              <T
                zh={`${membership.membership_plans?.name_zh ?? ""}会员，到期 ${when(membership.expires_at).slice(0, 10)}${topTier ? "，已是最高档位" : ""}`}
                ko={`${membership.membership_plans?.name_ko ?? ""} 멤버십 · ${when(membership.expires_at).slice(0, 10)}까지${topTier ? " · 최고 등급" : ""}`}
              />
            ) : (
              <T zh="还不是会员。" ko="아직 멤버십이 없습니다." />
            )}
          </p>
          {!topTier && (
            <Link className="go go--line acct__plan" href="/pricing">
              {membership ? <T zh="升级套餐 →" ko="멤버십 업그레이드 →" /> : <T zh="开通会员 →" ko="멤버십 가입 →" />}
            </Link>
          )}
        </div>

        <div className="acct__side">
          <p className="acct__label">
            <T zh="价格" ko="가격" />
          </p>
          <ul className="acct__prices">
            {list.map((p) => (
              <li key={p.kind}>
                <T zh={p.label_zh} ko={p.label_ko} />
                <span>
                  {p.credits} <T zh="积分" ko="크레딧" />
                </span>
              </li>
            ))}
          </ul>
          <Link className="go acct__new" href="/plan">
            NEW PLAN →
          </Link>
        </div>
      </section>

      <section className="ledger">
        <h2 className="ledger__title">
          <T zh="我的策划案" ko="내 기획안" />
        </h2>
        {jobs.length === 0 ? (
          <p className="empty">
            <T zh="还没有生成过策划案。" ko="아직 만든 기획안이 없습니다." />
          </p>
        ) : (
          <ul className="jobs">
            {jobs.map((j) => (
              <li key={j.id}>
                <Link href={films.has(j.id) ? `/plan/${j.id}/film` : `/plan/${j.id}`}>
                  <span>{when(j.created_at)}</span>
                  <b>
                    <T zh={j.games?.zh} ko={j.games?.ko} />
                    {j.title && <small>{j.title}</small>}
                  </b>
                  <em className={"job__status job__status--" + j.status}>
                    {films.has(j.id) ? films.get(j.id) === "done" ? <T zh="成片做好了" ko="영상 완성" /> : <T zh="成片制作中" ko="영상 만드는 중" /> : <T {...STATUS[j.status]} />}
                  </em>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="ledger">
        <h2 className="ledger__title">
          <T zh="积分记录" ko="크레딧 기록" />
        </h2>
        {rows.length === 0 ? (
          <p className="empty">
            <T zh="还没有记录。" ko="아직 기록이 없습니다." />
          </p>
        ) : (
          <table className="ledger__table">
            <thead>
              <tr>
                <th>
                  <T zh="时间" ko="시간" />
                </th>
                <th>
                  <T zh="内容" ko="내용" />
                </th>
                <th>
                  <T zh="变动" ko="변동" />
                </th>
                <th>
                  <T zh="余额" ko="잔액" />
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const why = REASON[r.reason] ?? { zh: r.reason, ko: r.reason };
                return (
                  <tr key={r.id}>
                    <td>{when(r.created_at)}</td>
                    <td>
                      <T zh={why.zh} ko={why.ko} />
                    </td>
                    <td className={r.delta > 0 ? "plus" : "minus"}>{(r.delta > 0 ? "+" : "−") + Math.abs(r.delta)}</td>
                    <td>{r.balance_after}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      <AccountSettings email={claims.email as string} credits={credits} member={!!membership} />
    </main>
  );
}
