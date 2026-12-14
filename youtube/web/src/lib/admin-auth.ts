// Admin 로그인 — 12/15: 우화님 지적("로그인 없이 Supabase 키 넣으면 주소를 아는 누구나
// 사용 내역을 보고 긴급 생성중지를 누를 수 있다")을 반영해 /admin, /api/admin/* 를 잠근다.
//
// 비밀번호 1개 + 서명된 쿠키 방식의 최소 구현이다. 외부 라이브러리 없이 Web Crypto(HMAC)만
// 쓴다 — middleware(Edge 런타임)에서도, 서버에서도 동일하게 동작한다.
//
// 필요한 환경변수 (.env.local, 커밋되지 않음):
//   ADMIN_PASSWORD        admin 로그인 비밀번호
//   ADMIN_SESSION_SECRET  세션 쿠키 서명용 임의의 긴 문자열 (openssl rand -hex 32 등으로 생성)
// 둘 중 하나라도 비어 있으면 middleware 가 /admin 전체를 막는다(= 안전한 기본값).

export const ADMIN_COOKIE_NAME = "admin_session";
export const ADMIN_SESSION_TTL_SECONDS = 60 * 60 * 12; // 12시간

function toHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function hmacHex(data: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
  return toHex(sig);
}

/** 길이가 다르면 바로 false, 같으면 끝까지 비교 — 타이밍 공격을 어렵게 한다. */
function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function passwordsMatch(input: string, expected: string): boolean {
  return timingSafeEqual(input, expected);
}

export async function createSessionToken(secret: string): Promise<string> {
  const expiresAt = Date.now() + ADMIN_SESSION_TTL_SECONDS * 1000;
  const payload = String(expiresAt);
  const sig = await hmacHex(payload, secret);
  return `${payload}.${sig}`;
}

export async function verifySessionToken(
  token: string | undefined | null,
  secret: string
): Promise<boolean> {
  if (!token) return false;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return false;
  const expiresAt = Number(payload);
  if (!Number.isFinite(expiresAt) || expiresAt < Date.now()) return false;
  const expectedSig = await hmacHex(payload, secret);
  return timingSafeEqual(sig, expectedSig);
}
