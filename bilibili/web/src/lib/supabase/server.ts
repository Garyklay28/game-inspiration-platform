import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { SUPABASE_KEY, SUPABASE_URL, hasSupabase } from "./env";

/** 서버 페이지·라우트용. 요청마다 새로 만든다 (다른 사람의 세션이 섞이지 않게) */
export async function serverSupabase() {
  if (!hasSupabase) return null;
  const store = await cookies();
  return createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => store.getAll(),
      setAll(list) {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options));
        } catch {
          // 서버 컴포넌트에서는 쿠키를 못 쓴다. 토큰 갱신은 proxy.ts 가 먼저 해 둔다.
        }
      },
    },
  });
}
