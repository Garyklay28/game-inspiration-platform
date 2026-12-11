import { createBrowserClient } from "@supabase/ssr";
import { SUPABASE_KEY, SUPABASE_URL, hasSupabase } from "./env";

/** 브라우저용. 세션은 쿠키에 저장되어 서버 페이지(/account)도 같은 로그인을 읽는다 */
export function browserSupabase() {
  return hasSupabase ? createBrowserClient(SUPABASE_URL, SUPABASE_KEY) : null;
}
