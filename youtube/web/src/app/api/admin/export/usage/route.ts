import { NextResponse } from "next/server";
import { getUsageLog } from "@/lib/db";
import { toCsv } from "@/lib/csv";

// 이용·생성 로그 CSV 다운로드 (12/15 수익화 검증 요청). /api/admin/* 라우트라
// src/proxy.ts 가 이미 세션 쿠키를 확인한다 — 여기서는 데이터만 CSV로 직렬화한다.
export async function GET() {
  const log = await getUsageLog();
  const csv = toCsv(
    log.map((e) => ({
      id: e.id,
      user_name: e.userName,
      action: e.action,
      credits_used: e.creditsUsed,
      created_at: e.createdAt,
    })),
  );

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="usage_log_${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
