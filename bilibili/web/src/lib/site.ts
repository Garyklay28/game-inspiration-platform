// 사이트 공통 주소. 메인 사이트와 법률 문서는 메인(web/)이 하나만 관리한다.
export const MAIN_URL = "https://cutscene-eight.vercel.app";
export const YOUTUBE_URL = ""; // YouTube 버전 주소를 받으면 채운다 (비어 있으면 "即将上线")

export const LEGAL = [
  { href: `${MAIN_URL}/legal/terms.html`, label: "TERMS OF SERVICE" },
  { href: `${MAIN_URL}/legal/privacy.html`, label: "PRIVACY POLICY" },
  { href: `${MAIN_URL}/legal/consumer.html`, label: "CONSUMER PROTECTION" },
];

/** 조회수 같은 큰 수: 중국어는 万, 한국어는 만 */
export function bigNumber(n: number | null | undefined, lang: "zh" | "ko"): string {
  if (n == null) return "–";
  if (n < 10000) return n.toLocaleString("en-US");
  const v = n / 10000;
  const s = v >= 100 ? Math.round(v).toString() : v.toFixed(1).replace(/\.0$/, "");
  return s + (lang === "zh" ? "万" : "만");
}
