import { cookies } from "next/headers";
import { getServerSupabase } from "./supabase";

// 12/15: 계정·구독·크레딧. 아직 비밀번호 로그인이 없어서 "계정 = 이메일"이고, 이메일을
// 쿠키(yt_email)에 담아 같은 브라우저에서 이어 쓴다. 이메일 소유 확인은 하지 않으므로
// 진짜 인증이 아니다 — 실제 서비스 전에 로그인으로 바꿔야 한다.
// 데이터는 supabase/credit_schema.sql 의 users / credit_balances / payments /
// credit_usage_log 를 쓴다.

export const ACCOUNT_COOKIE = "yt_email";
export const REQUEST_COST = 20; // 쇼츠 제작 신청 1건에 드는 크레딧
const FREE_CREDITS = 20; // 처음 시작할 때 주는 체험 크레딧 (Free 요금제)

// 월 구독과 별개로 한 번 사서 쓰는 추가 크레딧. 가격은 임시 값(구독보다 크레딧당 조금 비쌈).
export const CREDIT_PACKS = [
  { id: "pack100", name: "크레딧 100개", credits: 100, priceKrw: 3900 },
  { id: "pack500", name: "크레딧 500개", credits: 500, priceKrw: 16900 },
  { id: "pack1200", name: "크레딧 1200개", credits: 1200, priceKrw: 35900 },
] as const;

// 12/21: 연간 구독. 12개월 치 크레딧을 10개월 값에 준다(2개월 무료). 가상 결제라 크레딧은 한 번에 지급한다.
// 가격은 임시 값이다.
export const ANNUAL_PAID_MONTHS = 10;
export const annualOf = (tier: { priceKrw: number | null; credits: number }) => ({
  priceKrw: (tier.priceKrw ?? 0) * ANNUAL_PAID_MONTHS,
  credits: tier.credits * 12,
});

export type Account = {
  userId: string;
  email: string;
  displayName: string | null;
  createdAt: string;
  tierId: string;
  balance: number;
};

export async function currentEmail(): Promise<string | null> {
  const c = await cookies();
  const v = c.get(ACCOUNT_COOKIE)?.value?.trim().toLowerCase();
  return v && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v) ? v : null;
}

// 이메일로 계정을 찾고, 없으면 만들고 체험 크레딧을 준다.
export async function getOrCreateAccount(emailRaw: string): Promise<Account | null> {
  const sb = getServerSupabase();
  const email = emailRaw.trim().toLowerCase();
  if (!sb || !email) return null;

  let { data: user } = await sb.from("users").select("id, email, display_name, created_at").eq("email", email).maybeSingle();
  if (!user) {
    const ins = await sb.from("users").insert({ email }).select("id, email, display_name, created_at").single();
    if (ins.error || !ins.data) {
      // 동시에 두 번 만들려던 경우: 다시 읽는다.
      const again = await sb.from("users").select("id, email, display_name, created_at").eq("email", email).maybeSingle();
      if (!again.data) return null;
      user = again.data;
    } else {
      user = ins.data;
    }
  }

  let { data: bal } = await sb.from("credit_balances").select("tier_id, balance").eq("user_id", user.id).maybeSingle();
  if (!bal) {
    await sb.from("credit_balances").insert({ user_id: user.id, tier_id: "free", balance: FREE_CREDITS });
    bal = { tier_id: "free", balance: FREE_CREDITS };
  }

  return {
    userId: user.id,
    email: user.email,
    displayName: user.display_name,
    createdAt: user.created_at,
    tierId: bal.tier_id,
    balance: bal.balance,
  };
}

export async function getCurrentAccount(): Promise<Account | null> {
  const email = await currentEmail();
  return email ? getOrCreateAccount(email) : null;
}

// 가상 결제 1건: 결제 기록을 남기고 크레딧을 더한다. 구독이면 요금제도 바꾼다.
export async function purchase(
  account: Account,
  item: { kind: "subscription" | "topup"; id: string; credits: number; priceKrw: number; label?: string },
): Promise<{ ref: string } | null> {
  const sb = getServerSupabase();
  if (!sb) return null;
  const ref = `VIRTUAL-${Date.now().toString(36).toUpperCase()}`;

  const pay = await sb.from("payments").insert({
    user_id: account.userId,
    provider: "google_pay_link",
    amount_krw: item.priceKrw,
    credits_granted: item.credits,
    provider_ref: ref,
    status: "succeeded",
    kind: item.kind,
    item: item.label ?? item.id, // 연간 구독은 "plus-annual" 처럼 적는다(요금제 자체는 item.id)
  });
  if (pay.error) return null;

  const { data: bal } = await sb.from("credit_balances").select("balance").eq("user_id", account.userId).single();
  const update: Record<string, unknown> = {
    balance: (bal?.balance ?? 0) + item.credits,
    updated_at: new Date().toISOString(),
  };
  if (item.kind === "subscription") update.tier_id = item.id;
  const upd = await sb.from("credit_balances").update(update).eq("user_id", account.userId);
  return upd.error ? null : { ref };
}

// 크레딧을 쓴다. 잔액이 모자라면 false. 읽은 잔액이 그대로일 때만 깎아서 동시 요청에
// 두 번 깎이지 않게 한다.
export async function spendCredits(account: Account, amount: number, action: "video_edit"): Promise<boolean> {
  const sb = getServerSupabase();
  if (!sb) return false;
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data: bal } = await sb.from("credit_balances").select("balance").eq("user_id", account.userId).single();
    if (!bal || bal.balance < amount) return false;
    const upd = await sb
      .from("credit_balances")
      .update({ balance: bal.balance - amount, updated_at: new Date().toISOString() })
      .eq("user_id", account.userId)
      .eq("balance", bal.balance)
      .select("balance");
    if (!upd.error && upd.data && upd.data.length === 1) {
      await sb.from("credit_usage_log").insert({ user_id: account.userId, action, credits_used: amount });
      return true;
    }
  }
  return false;
}

export type DayPoint = { day: string; value: number };
export type AccountStats = {
  usedThisMonth: number;
  usedTotal: number;
  paidTotalKrw: number;
  grantedTotal: number;
  usageByDay: DayPoint[];
  grantedByDay: DayPoint[];
  paidByDay: DayPoint[];
  payments: { createdAt: string; kind: string; item: string; amountKrw: number; credits: number; ref: string }[];
  usage: { createdAt: string; action: string; credits: number }[];
};

const DAYS = 14;
const kstDay = (iso: string | Date) =>
  new Date(iso).toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" }); // YYYY-MM-DD

export async function getAccountStats(account: Account): Promise<AccountStats | null> {
  const sb = getServerSupabase();
  if (!sb) return null;

  const [pay, use] = await Promise.all([
    sb.from("payments").select("created_at, kind, item, amount_krw, credits_granted, provider_ref, status")
      .eq("user_id", account.userId).eq("status", "succeeded").order("created_at", { ascending: false }).limit(500),
    sb.from("credit_usage_log").select("created_at, action, credits_used")
      .eq("user_id", account.userId).order("created_at", { ascending: false }).limit(1000),
  ]);
  const payments = pay.data ?? [];
  const usage = use.data ?? [];

  const days: string[] = [];
  for (let i = DAYS - 1; i >= 0; i--) days.push(kstDay(new Date(Date.now() - i * 86400000)));
  const bucket = <T,>(rows: T[], when: (r: T) => string, val: (r: T) => number): DayPoint[] => {
    const m = new Map(days.map((d) => [d, 0]));
    for (const r of rows) {
      const d = kstDay(when(r));
      if (m.has(d)) m.set(d, m.get(d)! + val(r));
    }
    return days.map((d) => ({ day: d, value: m.get(d)! }));
  };

  const month = kstDay(new Date()).slice(0, 7);
  return {
    usedThisMonth: usage.filter((u) => kstDay(u.created_at).startsWith(month)).reduce((s, u) => s + u.credits_used, 0),
    usedTotal: usage.reduce((s, u) => s + u.credits_used, 0),
    paidTotalKrw: payments.reduce((s, p) => s + p.amount_krw, 0),
    grantedTotal: payments.reduce((s, p) => s + p.credits_granted, 0),
    usageByDay: bucket(usage, (u) => u.created_at, (u) => u.credits_used),
    grantedByDay: bucket(payments, (p) => p.created_at, (p) => p.credits_granted),
    paidByDay: bucket(payments, (p) => p.created_at, (p) => p.amount_krw),
    payments: payments.slice(0, 20).map((p) => ({
      createdAt: p.created_at,
      kind: p.kind ?? "subscription",
      item: p.item ?? "-",
      amountKrw: p.amount_krw,
      credits: p.credits_granted,
      ref: p.provider_ref ?? "",
    })),
    usage: usage.slice(0, 20).map((u) => ({ createdAt: u.created_at, action: u.action, credits: u.credits_used })),
  };
}


// ---- 관리자 화면: 가입 계정별 가입일시·결제·사용량 ----
export type AdminAccountRow = {
  email: string;
  createdAt: string;
  tierId: string;
  balance: number;
  payCount: number; // 금액이 있는 결제 기록 수
  paidKrw: number;
  creditsBought: number;
  creditsUsed: number;
  requests: number;
  done: number;
};

export async function getAdminAccounts(): Promise<AdminAccountRow[]> {
  const sb = getServerSupabase();
  if (!sb) return [];
  const [users, balances, payments, usage, requests] = await Promise.all([
    sb.from("users").select("id, email, created_at").order("created_at", { ascending: false }),
    sb.from("credit_balances").select("user_id, tier_id, balance"),
    sb.from("payments").select("user_id, amount_krw, credits_granted, status"),
    sb.from("credit_usage_log").select("user_id, credits_used"),
    sb.from("service_requests").select("email, status"),
  ]);
  if (users.error || !users.data) return [];
  const rows = new Map<string, AdminAccountRow>();
  const byEmail = new Map<string, AdminAccountRow>();
  for (const u of users.data) {
    const row: AdminAccountRow = {
      email: u.email, createdAt: u.created_at, tierId: "free", balance: 0,
      payCount: 0, paidKrw: 0, creditsBought: 0, creditsUsed: 0, requests: 0, done: 0,
    };
    rows.set(u.id, row);
    byEmail.set(String(u.email).toLowerCase(), row);
  }
  for (const b of balances.data ?? []) {
    const r = rows.get(b.user_id);
    if (r) { r.tierId = b.tier_id; r.balance = b.balance; }
  }
  for (const p of payments.data ?? []) {
    const r = p.user_id ? rows.get(p.user_id) : undefined;
    if (!r || p.status !== "succeeded" || !(p.amount_krw > 0)) continue;
    r.payCount += 1; r.paidKrw += p.amount_krw; r.creditsBought += p.credits_granted ?? 0;
  }
  for (const l of usage.data ?? []) {
    const r = rows.get(l.user_id);
    if (r) r.creditsUsed += l.credits_used ?? 0;
  }
  for (const q of requests.data ?? []) {
    const r = byEmail.get(String(q.email).toLowerCase());
    if (!r) continue;
    r.requests += 1;
    if (q.status === "완료") r.done += 1;
  }
  return [...rows.values()];
}
