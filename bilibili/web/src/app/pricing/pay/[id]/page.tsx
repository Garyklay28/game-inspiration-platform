import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Decode } from "@/components/Decode";
import { Checkout } from "@/components/Membership";
import { T } from "@/components/T";
import { serverSupabase } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "收银台（模拟） | CUTSCENE BILIBILI",
  robots: { index: false, follow: false },
};

type Payment = {
  id: string;
  status: "pending" | "succeeded" | "cancelled" | "expired";
  amount_cny: number;
  credits: number;
  method: "alipay" | "wechat" | null;
  provider_ref: string;
  created_at: string;
  paid_at: string | null;
  kind: "new" | "upgrade";
  from_plan: string | null;
  membership_plans: { name_zh: string; name_ko: string; days: number } | null;
};

const when = (iso: string) => new Date(iso).toLocaleString("sv-SE", { timeZone: "Asia/Shanghai", hour12: false }).slice(0, 16);
const METHOD = { alipay: { zh: "支付宝", ko: "알리페이" }, wechat: { zh: "微信支付", ko: "위챗페이" } };

export default async function PayPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const supabase = await serverSupabase();
  if (!supabase) redirect("/login");
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) redirect("/login");

  const [{ data }, { data: profile }, { data: member }, { data: plans }] = await Promise.all([
    supabase
      .from("payments")
      .select("id, status, amount_cny, credits, method, provider_ref, created_at, paid_at, kind, from_plan, membership_plans(name_zh, name_ko, days)")
      .eq("id", id)
      .maybeSingle(),
    supabase.from("profiles").select("credits").eq("id", claims.claims.sub).maybeSingle(),
    supabase.from("memberships").select("expires_at, payment_id").maybeSingle(),
    supabase.from("membership_plans").select("id, name_zh, name_ko"),
  ]);
  if (!data) notFound(); // 남의 주문은 RLS 가 보여 주지 않는다
  const pay = data as unknown as Payment;
  const plan = pay.membership_plans;
  // 30분 안에 결제하지 않은 주문은 닫힌 것으로 본다 (DB 의 pay_virtual 도 같은 기준)
  const expired = pay.status === "expired" || (pay.status === "pending" && Date.now() - new Date(pay.created_at).getTime() > 30 * 60 * 1000);
  const amount = Number(pay.amount_cny).toFixed(2);
  const from = pay.kind === "upgrade" ? plans?.find((p) => p.id === pay.from_plan) : undefined;
  // 升级 은 차액만 내고 끝나는 날은 그대로다 (016_membership_upgrade.sql)
  const product = from
    ? { zh: `CUTSCENE B站版 会员升级：${from.name_zh} → ${plan?.name_zh ?? ""}（补差价，到期日不变）`, ko: `CUTSCENE 빌리빌리 버전 멤버십 업그레이드: ${from.name_ko} → ${plan?.name_ko ?? ""} (차액 결제, 종료일은 그대로)` }
    : { zh: `CUTSCENE B站版 ${plan?.name_zh ?? ""}会员 · ${plan?.days ?? 30} 天`, ko: `CUTSCENE 빌리빌리 버전 ${plan?.name_ko ?? ""} 멤버십 · ${plan?.days ?? 30}일` };

  return (
    <main className="page page--narrow">
      <header className="page-head">
        <p className="page-head__kicker">/ BILIBILI · CHECKOUT</p>
        <Decode as="h1" className="page-head__title" text={pay.status === "succeeded" ? "PAID" : "CHECKOUT"} stagger={0.05} />
        <p className="page-head__meta">
          <T zh="模拟收银台：不会真的扣钱，也不收集任何支付信息。" ko="가상 결제 화면: 실제로 돈이 나가지 않으며, 결제 정보도 받지 않습니다." />
        </p>
      </header>

      <section className="pay">
        <dl className="pay__order">
          <div>
            <dt>
              <T zh="商品" ko="상품" />
            </dt>
            <dd>
              <T {...product} />
            </dd>
          </div>
          <div>
            <dt>
              <T zh="到账积分" ko="지급 크레딧" />
            </dt>
            <dd>
              {pay.credits} <T zh="积分" ko="크레딧" />
            </dd>
          </div>
          <div>
            <dt>
              <T zh="订单号" ko="주문 번호" />
            </dt>
            <dd className="pay__ref">{pay.provider_ref}</dd>
          </div>
          <div>
            <dt>
              <T zh="下单时间" ko="주문 시간" />
            </dt>
            <dd>{when(pay.created_at)}</dd>
          </div>
          <div className="pay__amount">
            <dt>
              <T zh="应付金额" ko="결제 금액" />
            </dt>
            <dd>¥{amount}</dd>
          </div>
        </dl>

        {pay.status === "succeeded" ? (
          <div className="pay__done">
            <p className="pay__ok">
              <T zh="支付成功（模拟）" ko="결제 완료 (가상)" />
            </p>
            <ul className="pay__facts">
              <li>
                <T zh="支付方式" ko="결제 수단" />
                <span>{pay.method ? <T {...METHOD[pay.method]} /> : "—"}</span>
              </li>
              <li>
                <T zh="积分到账" ko="크레딧 지급" />
                <span>+{pay.credits}</span>
              </li>
              <li>
                <T zh="现在余额" ko="현재 잔액" />
                <span>{profile?.credits ?? "—"}</span>
              </li>
              {member?.payment_id === pay.id && (
                <li>
                  <T zh="会员到期" ko="멤버십 종료일" />
                  <span>{when(member.expires_at).slice(0, 10)}</span>
                </li>
              )}
            </ul>
            <div className="pay__next">
              <Link className="go" href="/plan">
                <T zh="去做策划案 →" ko="기획안 만들기 →" />
              </Link>
              <Link className="go go--line" href="/account">
                <T zh="查看账户" ko="내 계정" />
              </Link>
            </div>
          </div>
        ) : pay.status === "cancelled" || expired ? (
          <div className="pay__done">
            <p className="pay__closed">
              {expired ? <T zh="订单已过期（30 分钟内未支付）。" ko="주문이 만료되었습니다(30분 안에 결제하지 않음)." /> : <T zh="订单已取消。" ko="주문을 취소했습니다." />}
            </p>
            <Link className="go go--line" href="/pricing">
              <T zh="回到会员页" ko="멤버십 페이지로" />
            </Link>
          </div>
        ) : (
          <Checkout id={pay.id} amount={amount} />
        )}
      </section>
    </main>
  );
}
