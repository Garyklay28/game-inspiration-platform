import { getServerSupabase } from "./supabase";
import {
  MOCK_PAYMENT_LOG,
  MOCK_USAGE_LOG,
  PRICING_TIERS,
  mockServiceState,
  type PaymentLogEntry,
  type PricingTier,
  type UsageLogEntry,
} from "./mock-data";

// 데이터 접근 계층. SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY 환경변수가 설정돼 있으면
// 실제 web/supabase/credit_schema.sql 테이블을 쓰고, 없으면 mock-data.ts로 폴백한다.
// (.env.local 에 키를 넣으면 코드 수정 없이 바로 실 데이터로 전환된다.)

export async function getPricingTiers(): Promise<PricingTier[]> {
  const sb = getServerSupabase();
  if (!sb) return PRICING_TIERS;

  const { data, error } = await sb
    .from("pricing_tiers")
    .select("id, name, price_krw, credits")
    .order("price_krw", { ascending: true, nullsFirst: true });

  if (error || !data) return PRICING_TIERS;

  return data.map((row) => ({
    id: row.id as PricingTier["id"],
    name: row.name,
    priceKrw: row.price_krw,
    credits: row.credits,
    perks: PRICING_TIERS.find((t) => t.id === row.id)?.perks ?? [],
  }));
}

export async function getUsageLog(): Promise<UsageLogEntry[]> {
  const sb = getServerSupabase();
  if (!sb) return MOCK_USAGE_LOG;

  const { data, error } = await sb
    .from("credit_usage_log")
    .select("id, action, credits_used, created_at, users(display_name)")
    .order("created_at", { ascending: false })
    .limit(50);

  if (error || !data) return MOCK_USAGE_LOG;

  const actionLabel: Record<string, UsageLogEntry["action"]> = {
    video_edit: "영상 편집",
    thumbnail_gen: "썸네일 생성",
    script_gen: "대본 생성",
  };

  return data.map((row) => {
    const user = Array.isArray(row.users) ? row.users[0] : row.users;
    return {
      id: String(row.id),
      userId: "",
      userName: user?.display_name ?? "알 수 없음",
      action: actionLabel[row.action] ?? "영상 편집",
      creditsUsed: row.credits_used,
      createdAt: row.created_at,
    };
  });
}

export async function getServiceStopped(): Promise<boolean> {
  const sb = getServerSupabase();
  if (!sb) return mockServiceState.generationStopped;

  const { data, error } = await sb
    .from("service_status")
    .select("generation_stopped")
    .eq("id", 1)
    .single();

  if (error || !data) return mockServiceState.generationStopped;
  return data.generation_stopped;
}

export async function setServiceStopped(stopped: boolean): Promise<boolean> {
  const sb = getServerSupabase();
  if (!sb) {
    mockServiceState.generationStopped = stopped;
    return stopped;
  }

  const { error } = await sb
    .from("service_status")
    .update({ generation_stopped: stopped, updated_at: new Date().toISOString() })
    .eq("id", 1);

  if (error) {
    // 쓰기 실패해도 조회는 되게 메모리 상태는 같이 맞춰 둔다.
    mockServiceState.generationStopped = stopped;
  }
  return stopped;
}

export function isUsingRealDb(): boolean {
  return getServerSupabase() !== null;
}

// 가상(mock) 결제 기록. 12/15: 실제 PG 가맹점 키 발급 전까지 "수익화 검증"을 위해
// 결제 버튼을 누르면 성공한 것으로 치고 기록만 남긴다. provider_ref 를
// VIRTUAL-로 시작하게 해서 실거래와 구분한다 (supabase/credit_schema.sql 참고).
export async function recordVirtualPayment(
  tier: PricingTier,
): Promise<PaymentLogEntry> {
  const entry: PaymentLogEntry = {
    id: `p${Date.now()}`,
    tierId: tier.id,
    tierName: tier.name,
    provider: "google_pay_link", // 12/4 회의 1순위(국제용) 기준 가상 결제
    amountKrw: tier.priceKrw ?? 0,
    creditsGranted: tier.credits,
    providerRef: `VIRTUAL-${Date.now().toString(36).toUpperCase()}`,
    status: "succeeded",
    createdAt: new Date().toISOString(),
  };

  const sb = getServerSupabase();
  if (!sb) {
    MOCK_PAYMENT_LOG.unshift(entry);
    return entry;
  }

  const { error } = await sb.from("payments").insert({
    provider: entry.provider,
    amount_krw: entry.amountKrw,
    credits_granted: entry.creditsGranted,
    provider_ref: entry.providerRef,
    status: entry.status,
  });
  if (error) {
    // 실 DB 쓰기 실패해도 데모가 끊기지 않게 메모리에는 남긴다.
    MOCK_PAYMENT_LOG.unshift(entry);
  }
  return entry;
}

export async function getPaymentLog(): Promise<PaymentLogEntry[]> {
  const sb = getServerSupabase();
  if (!sb) return MOCK_PAYMENT_LOG;

  const { data, error } = await sb
    .from("payments")
    .select("id, provider, amount_krw, credits_granted, provider_ref, status, created_at")
    .order("created_at", { ascending: false })
    .limit(50);

  if (error || !data) return MOCK_PAYMENT_LOG;

  return data.map((row) => ({
    id: String(row.id),
    tierId: "plus", // 실 DB 스키마에 tier_id 컬럼이 없어 표시용 기본값(추후 스키마 보강)
    tierName: "-",
    provider: row.provider,
    amountKrw: row.amount_krw,
    creditsGranted: row.credits_granted,
    providerRef: row.provider_ref ?? "",
    status: row.status,
    createdAt: row.created_at,
  }));
}
