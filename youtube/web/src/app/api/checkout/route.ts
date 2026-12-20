import { NextResponse } from "next/server";
import { getPricingTiers } from "@/lib/db";
import { CREDIT_PACKS, annualOf, getCurrentAccount, purchase } from "@/lib/account";

// 가상(mock) 체크아웃 (12/15, 수익화 검증 요청 반영). 실제 카드결제·PG 가맹점
// 연동은 여기서 하지 않는다 — Claude는 실제 결제 수단을 입력/실행하지 않는다.
// 이 라우트는 "결제가 성공했다면" 크레딧이 지급되는 흐름만 가상으로 재현한다
// (provider_ref가 VIRTUAL-로 시작 → 실거래 아님).
//
// 12/15 추가: 결제를 계정(이메일)에 붙여 잔액을 올린다. 월 구독(tier) 외에
// 추가 크레딧(pack)도 살 수 있다.
//
// 실제 연동 시 해야 할 일 (12/4 회의 기준, 이 함수를 대체):
// - 구글 결제 링크(국제) 생성 API 연동
// - 중국향: 알리페이/위챗페이 가맹점 키 발급 후 연동
// - 국내: 카카오페이 가맹점 키 발급 후 연동
// - 결제 성공 웹훅 → payments / credit_balances 테이블 갱신 (supabase/credit_schema.sql)
export async function POST(req: Request) {
  const form = await req.formData();
  const tierId = String(form.get("tier") ?? "");
  const packId = String(form.get("pack") ?? "");
  const annual = String(form.get("billing") ?? "") === "annual"; // 12/21: 연간 구독

  const account = await getCurrentAccount();
  if (!account) {
    return NextResponse.redirect(new URL("/youtube/account?need=1", req.url), { status: 303 });
  }

  let item: { kind: "subscription" | "topup"; id: string; credits: number; priceKrw: number; name: string; label?: string } | null = null;
  if (packId) {
    const pack = CREDIT_PACKS.find((p) => p.id === packId);
    if (pack) item = { kind: "topup", id: pack.id, credits: pack.credits, priceKrw: pack.priceKrw, name: pack.name };
  } else {
    const tier = (await getPricingTiers()).find((t) => t.id === tierId);
    // Free 는 가입 때 이미 체험 크레딧을 줬으므로 다시 누르면 크레딧을 더 주지 않는다.
    if (tier && annual && tier.priceKrw) {
      const y = annualOf(tier);
      item = { kind: "subscription", id: tier.id, credits: y.credits, priceKrw: y.priceKrw, name: `${tier.name} 연간`, label: `${tier.id}-annual` };
    } else if (tier && !annual) {
      item = { kind: "subscription", id: tier.id, credits: tier.priceKrw ? tier.credits : 0, priceKrw: tier.priceKrw ?? 0, name: tier.name };
    }
  }
  if (!item) {
    return NextResponse.json({ status: "invalid_item", tierId, packId }, { status: 400 });
  }

  const paid = await purchase(account, item);
  if (!paid) {
    return NextResponse.json({ status: "payment_record_failed" }, { status: 500 });
  }

  const url = new URL("/youtube/checkout/success", req.url);
  url.searchParams.set("tier", item.name);
  url.searchParams.set("credits", String(item.credits));
  url.searchParams.set("amount", String(item.priceKrw));
  url.searchParams.set("ref", paid.ref);
  return NextResponse.redirect(url, { status: 303 });
}
