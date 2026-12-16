import type { Metadata } from "next";
import Link from "next/link";
import { Decode } from "@/components/Decode";
import { SeenPricing } from "@/components/Membership";
import { T } from "@/components/T";
import { serverSupabase } from "@/lib/supabase/server";
import { startCheckout, startUpgrade } from "./actions";

export const metadata: Metadata = {
  title: "会员 | CUTSCENE BILIBILI",
  description: "CUTSCENE B站版月度会员：每月积分一次到账，用来生成策划案、分镜和自动成片。",
};

type Plan = { id: string; name_zh: string; name_ko: string; price_cny: number; credits: number; days: number; sort: number };
type Price = { kind: string; credits: number; label_zh: string; label_ko: string };

const ERR: Record<string, { zh: string; ko: string }> = {
  already_member: { zh: "你还在会员期内，可以补差价升级，到期后才能重新开通。", ko: "아직 멤버십 기간입니다. 차액을 내고 업그레이드할 수 있으며, 새로 가입하는 것은 기간이 끝난 뒤에 가능합니다." },
  not_member: { zh: "会员已经到期，请直接开通。", ko: "멤버십이 끝났습니다. 새로 가입해 주세요." },
  not_upgrade: { zh: "只能升级到更高的档位，不能降级。", ko: "더 높은 등급으로만 업그레이드할 수 있으며, 낮은 등급으로는 바꿀 수 없습니다." },
  too_many_orders: { zh: "今天下单次数太多了，明天再试。", ko: "오늘 주문이 너무 많습니다. 내일 다시 시도해 주세요." },
  not_found: { zh: "没有这个会员档位。", ko: "없는 멤버십 등급입니다." },
  failed: { zh: "没能下单，请稍后再试。", ko: "주문하지 못했습니다. 잠시 뒤 다시 시도해 주세요." },
};

const day = (iso: string) => new Date(iso).toLocaleDateString("sv-SE", { timeZone: "Asia/Shanghai" });
const yuan = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

export default async function PricingPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const supabase = await serverSupabase();
  const claims = supabase ? (await supabase.auth.getClaims()).data?.claims : null;
  const [{ data: planRows }, { data: priceRows }, { data: settings }, { data: member }] = supabase
    ? await Promise.all([
        supabase.from("membership_plans").select("id, name_zh, name_ko, price_cny, credits, days, sort").order("sort"),
        supabase.from("pricing").select("kind, credits, label_zh, label_ko"),
        supabase.from("app_settings").select("signup_bonus").eq("id", 1).maybeSingle(),
        claims
          ? supabase.from("memberships").select("plan_id, expires_at").gt("expires_at", new Date().toISOString()).maybeSingle()
          : Promise.resolve({ data: null }),
      ])
    : [{ data: [] }, { data: [] }, { data: null }, { data: null }];
  const plans = (planRows ?? []) as Plan[];
  const prices = (priceRows ?? []) as Price[];
  const cost = (k: string) => prices.find((p) => p.kind === k)?.credits ?? 0;
  const video = cost("plan") + cost("storyboard") + cost("film") || 25; // 완성 영상 하나 = 기획안 + 콘티 + 자동 영상
  const bonus = settings?.signup_bonus ?? 30;
  const current = member ? plans.find((p) => p.id === member.plan_id) : undefined;
  const err = error ? (ERR[error] ?? ERR.failed) : null;
  const usage = ["plan", "storyboard", "film", "film_voice"].map((k) => prices.find((p) => p.kind === k)).filter(Boolean) as Price[];

  return (
    <main className="page">
      {claims && <SeenPricing />}
      <header className="page-head">
        <p className="page-head__kicker">/ BILIBILI · MEMBERSHIP</p>
        <Decode as="h1" className="page-head__title" text="PRICING" stagger={0.05} />
        <p className="page-head__meta">
          <T
            zh="按月开通，当月积分一次到账，用不完也不会清零。一条完整视频（策划案 + 分镜 + 成片）约用 25 积分。"
            ko="월 단위로 가입하면 그달의 크레딧이 한 번에 들어오고, 남아도 사라지지 않습니다. 완성 영상 하나(기획안 + 콘티 + 자동 영상)에 약 25 크레딧이 듭니다."
          />
        </p>
      </header>

      <p className="sim-note">
        <b>
          <T zh="模拟支付" ko="가상 결제" />
        </b>
        <T
          zh="这是课程项目的变现测试：付款页面不会真的扣钱，也不用填银行卡或任何账号信息。"
          ko="수업 프로젝트의 수익화 검증용입니다. 결제 화면에서 실제로 돈이 나가지 않으며, 카드나 계좌 정보도 받지 않습니다."
        />
      </p>

      {current && member && (
        <p className="price-now">
          <T
            zh={`你现在是「${current.name_zh}」会员，到期 ${day(member.expires_at)}。会员期内可以补差价升级到更高档位，到期日不变；不能降级。`}
            ko={`지금 「${current.name_ko}」 멤버십을 이용 중이며 ${day(member.expires_at)}에 끝납니다. 기간 중에는 차액만 내고 더 높은 등급으로 업그레이드할 수 있고(종료일은 그대로), 낮은 등급으로는 바꿀 수 없습니다.`}
          />
        </p>
      )}
      {err && (
        <p className="price-err" role="alert">
          <T {...err} />
        </p>
      )}

      <ul className="price-grid">
        <li className="price-card">
          <p className="price-card__name">
            <T zh="免费" ko="무료" />
          </p>
          <p className="price-card__price">
            <b>¥0</b>
          </p>
          <p className="price-card__credits">
            <T zh={`注册送 ${bonus} 积分（一次）`} ko={`가입 보너스 ${bonus} 크레딧 (1회)`} />
          </p>
          <p className="price-card__note">
            <T zh={`约 ${Math.floor(bonus / video)} 条完整视频`} ko={`완성 영상 약 ${Math.floor(bonus / video)}개`} />
          </p>
          {claims ? (
            <span className="price-card__done">
              <T zh="已领取" ko="지급 완료" />
            </span>
          ) : (
            <Link className="go go--line price-card__go" href="/login">
              <T zh="注册 / 登录" ko="가입 / 로그인" />
            </Link>
          )}
        </li>
        {plans.map((p) => {
          const videos = Math.floor(p.credits / video);
          const per = Number(p.price_cny) / videos;
          return (
            <li key={p.id} className={"price-card" + (current?.id === p.id ? " is-current" : "")}>
              <p className="price-card__name">
                <T zh={p.name_zh} ko={p.name_ko} />
              </p>
              <p className="price-card__price">
                <b>¥{yuan(Number(p.price_cny))}</b>
                <span>
                  <T zh={`/ ${p.days} 天`} ko={`/ ${p.days}일`} />
                </span>
              </p>
              <p className="price-card__credits">
                <T zh={`每月 ${p.credits} 积分`} ko={`매달 ${p.credits} 크레딧`} />
              </p>
              <p className="price-card__note">
                <T
                  zh={`约 ${videos} 条完整视频 · 每条约 ¥${per.toFixed(1)}`}
                  ko={`완성 영상 약 ${videos}개 · 개당 약 ¥${per.toFixed(1)}`}
                />
              </p>
              {!claims ? (
                <Link className="go price-card__go" href="/login">
                  <T zh="登录后开通" ko="로그인 후 가입" />
                </Link>
              ) : current && current.id === p.id ? (
                <span className="price-card__done">
                  <T zh="当前会员" ko="현재 이용 중" />
                </span>
              ) : current && p.sort > current.sort && Number(p.price_cny) > Number(current.price_cny) ? (
                // 升级: 차액만 내고 크레딧도 차이만큼, 끝나는 날은 그대로 (016)
                <form action={startUpgrade}>
                  <input type="hidden" name="plan" value={p.id} />
                  <button className="go price-card__go" type="submit">
                    <T
                      zh={`升级 · 补 ¥${yuan(Number(p.price_cny) - Number(current.price_cny))}`}
                      ko={`업그레이드 · ¥${yuan(Number(p.price_cny) - Number(current.price_cny))}`}
                    />
                  </button>
                  <p className="price-card__up">
                    <T zh={`+${p.credits - current.credits} 积分，到期日不变`} ko={`차액만 결제 · +${p.credits - current.credits} 크레딧 · 종료일은 그대로`} />
                  </p>
                </form>
              ) : current ? (
                <span className="price-card__done">
                  <T zh="不能降级" ko="다운그레이드 불가" />
                </span>
              ) : (
                <form action={startCheckout}>
                  <input type="hidden" name="plan" value={p.id} />
                  <button className="go price-card__go" type="submit">
                    <T zh={`开通 ¥${yuan(Number(p.price_cny))}`} ko={`가입 ¥${yuan(Number(p.price_cny))}`} />
                  </button>
                </form>
              )}
            </li>
          );
        })}
      </ul>

      <section className="price-use">
        <h2 className="ledger__title">
          <T zh="积分怎么用" ko="크레딧 사용 안내" />
        </h2>
        <ul className="acct__prices">
          {usage.map((u) => (
            <li key={u.kind}>
              <T zh={u.label_zh} ko={u.label_ko} />
              <span>
                {u.credits} <T zh="积分" ko="크레딧" />
              </span>
            </li>
          ))}
        </ul>
        <ul className="price-rules">
          <li>
            <T zh="没做成的会把积分退回。" ko="만들지 못하면 크레딧을 돌려드립니다." />
          </li>
          <li>
            <T zh="会员不会自动续费；会员期内不能重复开通，但可以补差价升级到更高档位（到期日不变，不能降级）。" ko="멤버십은 자동으로 갱신되지 않습니다. 기간 중에는 다시 가입할 수 없지만, 차액을 내고 더 높은 등급으로 업그레이드할 수 있습니다(종료일은 그대로이며, 다운그레이드는 불가)." />
          </li>
          <li>
            <T zh="B站版的账号和积分与 YouTube 版分开。" ko="빌리빌리 버전의 계정과 크레딧은 YouTube 버전과 별개입니다." />
          </li>
        </ul>
      </section>
    </main>
  );
}
