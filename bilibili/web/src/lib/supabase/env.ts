// 브라우저에 그대로 나가도 되는 값만 둔다 (URL + publishable key). secret key 는 이 사이트에 두지 않는다 —
// 크레딧을 바꾸는 일은 DB 함수와 맥의 작업자(다음 단계)만 한다.
// NEXT_PUBLIC_ 값은 빌드할 때 코드에 박히므로, Vercel 에 넣은 뒤에는 다시 배포해야 반영된다.
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

/** 값이 없으면(아직 Supabase 를 안 만들었을 때) 로그인 기능만 숨기고 나머지 페이지는 그대로 동작한다 */
export const hasSupabase = Boolean(SUPABASE_URL && SUPABASE_KEY);
