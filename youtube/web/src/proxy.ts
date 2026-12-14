import { NextRequest, NextResponse } from "next/server";
import { ADMIN_COOKIE_NAME, verifySessionToken } from "@/lib/admin-auth";

// /admin, /api/admin/* 를 비밀번호로 잠근다 (12/15, 우화님 지적 반영).
// ADMIN_SESSION_SECRET 이 설정돼 있지 않으면(= 로그인 기능이 아직 꺼진 상태) 전부 막는다 —
// "로그인 들어가기 전까진 키를 넣지 않는다"를 코드로도 강제하기 위해서다.
//
// Next.js 16: 이 파일 이름은 `middleware.ts`가 아니라 `proxy.ts`다(구 middleware는
// deprecated). 함수명도 `proxy`.
export const config = {
  matcher: ["/admin/:path*", "/api/admin/:path*"],
};

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const isApi = pathname.startsWith("/api/admin");

  // 로그인/로그아웃 라우트 자체는 통과시킨다 (안 그러면 리다이렉트 무한루프).
  if (pathname === "/admin/login" || pathname === "/api/admin/login" || pathname === "/api/admin/logout") {
    return NextResponse.next();
  }

  const sessionSecret = process.env.ADMIN_SESSION_SECRET;
  if (!sessionSecret) {
    if (isApi) {
      return NextResponse.json(
        { error: "ADMIN_SESSION_SECRET 환경변수가 없어 admin 기능이 꺼져 있습니다." },
        { status: 503 }
      );
    }
    return NextResponse.redirect(new URL("/admin/login", req.url));
  }

  const token = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
  const valid = await verifySessionToken(token, sessionSecret);
  if (!valid) {
    if (isApi) {
      return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
    }
    return NextResponse.redirect(new URL("/admin/login", req.url));
  }

  return NextResponse.next();
}
