import { NextResponse } from "next/server";
import { getCurrentAccount } from "@/lib/account";

// 화면 왼쪽 위 계정 막대가 주기적으로 읽는다(실시간 크레딧 잔량).
export async function GET() {
  const a = await getCurrentAccount();
  if (!a) return NextResponse.json({ signedIn: false }, { headers: { "Cache-Control": "no-store" } });
  return NextResponse.json(
    { signedIn: true, email: a.email, displayName: a.displayName, tierId: a.tierId, balance: a.balance },
    { headers: { "Cache-Control": "no-store" } },
  );
}
