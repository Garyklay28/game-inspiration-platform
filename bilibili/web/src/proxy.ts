import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { SUPABASE_KEY, SUPABASE_URL, hasSupabase } from "@/lib/supabase/env";

/**
 * 로그인이 필요한 페이지에 들어가기 전에 만료된 토큰을 갱신해 쿠키에 다시 쓴다.
 * 홈·트렌드는 정적 페이지라 여기를 거치지 않는다 (CDN 캐시 그대로, 중국에서도 빠르게).
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  if (!hasSupabase) return response;

  const supabase = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(list, headers) {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        // 로그인 쿠키가 든 응답은 캐시되면 안 된다 (다른 사람에게 세션이 넘어가지 않게)
        Object.entries(headers ?? {}).forEach(([k, v]) => response.headers.set(k, v));
      },
    },
  });
  await supabase.auth.getClaims();
  return response;
}

export const config = {
  matcher: ["/account/:path*", "/plan/:path*", "/login", "/auth/:path*"],
};
