import { NextResponse } from "next/server";
import { ACCOUNT_COOKIE } from "@/lib/account";

export async function POST(req: Request) {
  const res = NextResponse.redirect(new URL("/youtube", req.url), { status: 303 });
  res.cookies.delete(ACCOUNT_COOKIE);
  return res;
}
