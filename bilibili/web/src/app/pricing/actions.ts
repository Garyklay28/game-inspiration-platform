"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { serverSupabase } from "@/lib/supabase/server";

// 가상(模拟) 결제. 돈은 움직이지 않는다 — DB 의 pay_virtual 이 크레딧을 넣고 멤버십을 시작할 뿐이다 (009_membership.sql)
export type PayResult = { ok: true } | { ok: false; error: string };

const KNOWN = ["not_signed_in", "not_found", "already_member", "too_many_orders", "bad_method", "not_pending", "order_expired", "not_member", "not_upgrade", "plan_changed"];
const why = (msg: string | undefined) => KNOWN.find((k) => (msg ?? "").includes(k)) ?? "failed";

/** 가격 카드의 「开通」: 주문(pending)을 만들고 수납대로 */
export async function startCheckout(form: FormData) {
  const supabase = await serverSupabase();
  if (!supabase) redirect("/login");
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) redirect("/login");
  const { data, error } = await supabase.rpc("start_checkout", { p_plan: String(form.get("plan") ?? "") });
  if (error || !data) redirect("/pricing?error=" + why(error?.message));
  redirect(`/pricing/pay/${data}`);
}

/** 멤버십 기간 안의 「升级」: 지금 등급과의 차액 주문(pending)을 만들고 수납대로 (016_membership_upgrade.sql) */
export async function startUpgrade(form: FormData) {
  const supabase = await serverSupabase();
  if (!supabase) redirect("/login");
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) redirect("/login");
  const { data, error } = await supabase.rpc("start_upgrade", { p_plan: String(form.get("plan") ?? "") });
  if (error || !data) redirect("/pricing?error=" + why(error?.message));
  redirect(`/pricing/pay/${data}`);
}

export async function payVirtual(id: string, method: string): Promise<PayResult> {
  const supabase = await serverSupabase();
  if (!supabase) return { ok: false, error: "not_signed_in" };
  const { error } = await supabase.rpc("pay_virtual", { p_payment: id, p_method: method });
  if (error) return { ok: false, error: why(error.message) };
  revalidatePath(`/pricing/pay/${id}`);
  revalidatePath("/account");
  return { ok: true };
}

export async function cancelCheckout(id: string): Promise<PayResult> {
  const supabase = await serverSupabase();
  if (!supabase) return { ok: false, error: "not_signed_in" };
  const { error } = await supabase.rpc("cancel_checkout", { p_payment: id });
  if (error) return { ok: false, error: why(error.message) };
  revalidatePath(`/pricing/pay/${id}`);
  return { ok: true };
}

/** 가격 페이지를 본 날 (로그인한 사람만, 하루 한 번). 실패해도 화면에는 영향이 없다 */
export async function notePricingView(): Promise<void> {
  const supabase = await serverSupabase();
  if (!supabase) return;
  await supabase.rpc("note_pricing_view");
}
