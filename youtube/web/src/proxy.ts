import { NextRequest, NextResponse } from "next/server";
import { ADMIN_COOKIE_NAME, verifySessionToken } from "@/lib/admin-auth";
import { ADMIN_HOST, SITE_HOST } from "@/lib/site";

// 1) 주소 나누기 (12/20): 관리자 화면은 ADMIN_HOST 에서만 연다.
//    - 사용자 사이트 주소(SITE_HOST)에서 /admin, /api/admin 은 404.
//    - 관리자 주소에서는 관리자 경로만 열고, 나머지는 사용자 사이트로 보낸다.
//      단, 로그인한 관리자는 사용자 화면을 열어 문구를 고칠 수 있다(12/20).
//    - 로컬·미리보기 주소에서는 둘 다 열린다(개발용).
// 2) 잠금 (12/15, 우화님 지적 반영): /admin, /api/admin/* 는 비밀번호로 잠근다.
//    ADMIN_SESSION_SECRET 이 없으면(= 로그인 기능이 꺼진 상태) 전부 막는다.
//
// Next.js 16: 이 파일 이름은 `middleware.ts`가 아니라 `proxy.ts`다. 함수명도 `proxy`.
export const config = {
  matcher: ["/((?!_next/|fonts/|examples/|favicon.ico).*)"],
};

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const host = (req.headers.get("host") ?? "").toLowerCase().split(":")[0];
  const isAdminPath = pathname === "/admin" || pathname.startsWith("/admin/") || pathname.startsWith("/api/admin");
  const isApi = pathname.startsWith("/api/admin");

  if (host === SITE_HOST && isAdminPath) {
    return isApi
      ? NextResponse.json({ error: "not_found" }, { status: 404 })
      : NextResponse.rewrite(new URL("/__no_such_page", req.url), { status: 404 });
  }
  if (host === ADMIN_HOST && !isAdminPath) {
    if (pathname === "/") return NextResponse.redirect(new URL("/admin", req.url));
    // 12/20: 로그인한 관리자는 관리자 주소에서 사용자 화면을 열어 문구를 고칠 수 있다(보기만, GET).
    // 로그인하지 않았거나 화면을 바꾸는 요청이면 사용자 사이트로 보낸다.
    const secret = process.env.ADMIN_SESSION_SECRET;
    const ok = req.method === "GET" && !!secret && (await verifySessionToken(req.cookies.get(ADMIN_COOKIE_NAME)?.value, secret));
    if (ok) return NextResponse.next();
    const to = new URL(pathname + req.nextUrl.search, `https://${SITE_HOST}`);
    return NextResponse.redirect(to);
  }
  if (!isAdminPath) return NextResponse.next();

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
