import { NextResponse } from "next/server";
import { getCurrentAccount } from "@/lib/account";
import { TICKET_CATEGORIES, createTicket } from "@/lib/support";

// 문의 남기기. 계정(이메일 쿠키)이 있어야 하고, 이메일은 폼이 아니라 계정에서 가져온다.
export async function POST(req: Request) {
  const account = await getCurrentAccount();
  if (!account) return NextResponse.redirect(new URL("/youtube/account?need=1", req.url), { status: 303 });

  const form = await req.formData();
  const category = String(form.get("category") ?? "");
  const title = String(form.get("title") ?? "").trim().slice(0, 120);
  const body = String(form.get("body") ?? "").trim().slice(0, 4000);
  if (!title || !body) return NextResponse.redirect(new URL("/youtube/support?error=1", req.url), { status: 303 });

  const ok = await createTicket({
    email: account.email,
    category: (TICKET_CATEGORIES as readonly string[]).includes(category) ? category : "기타",
    title,
    body,
  });
  return NextResponse.redirect(new URL(ok ? "/youtube/support?sent=1" : "/youtube/support?error=2", req.url), { status: 303 });
}
