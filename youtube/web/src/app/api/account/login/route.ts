import { NextResponse } from "next/server";
import { ACCOUNT_COOKIE, getOrCreateAccount } from "@/lib/account";

// 이메일로 시작하기. 이메일 소유 확인이 없는 임시 방식이다(lib/account.ts 설명 참고).
export async function POST(req: Request) {
  const form = await req.formData();
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const next = String(form.get("next") ?? "/youtube/account");
  const dest = next.startsWith("/") && !next.startsWith("//") ? next : "/youtube/account";

  const account = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? await getOrCreateAccount(email) : null;
  if (!account) {
    return NextResponse.redirect(new URL("/youtube/account?error=1", req.url), { status: 303 });
  }
  const res = NextResponse.redirect(new URL(dest, req.url), { status: 303 });
  res.cookies.set(ACCOUNT_COOKIE, account.email, {
    httpOnly: true,
    sameSite: "lax",
    secure: true,
    path: "/",
    maxAge: 60 * 60 * 24 * 90,
  });
  return res;
}
