import { NextResponse } from "next/server";
import { getPaymentLog } from "@/lib/db";
import { toCsv } from "@/lib/csv";

// 가상 결제 로그 CSV 다운로드 (12/15 수익화 검증 요청).
export async function GET() {
  const log = await getPaymentLog();
  const csv = toCsv(
    log.map((p) => ({
      id: p.id,
      tier: p.tierName,
      provider: p.provider,
      amount_krw: p.amountKrw,
      credits_granted: p.creditsGranted,
      provider_ref: p.providerRef,
      status: p.status,
      created_at: p.createdAt,
    })),
  );

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="payment_log_${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
