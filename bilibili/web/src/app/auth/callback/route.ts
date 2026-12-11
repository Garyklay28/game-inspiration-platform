import { NextResponse, type NextRequest } from "next/server";
import { serverSupabase } from "@/lib/supabase/server";

/** 가입 인증 메일의 링크가 돌아오는 곳: 받은 코드로 세션을 만들고 계정 페이지로 보낸다 */
export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const supabase = await serverSupabase();
  if (code && supabase) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL("/account", url.origin));
  }
  return NextResponse.redirect(new URL("/login?error=link", url.origin));
}
