// 사이트 공통 주소. 메인 사이트와 법률 문서는 메인(web/)이 하나만 관리한다 (bilibili/web 과 같은 값).
export const MAIN_URL = "https://cutscene-eight.vercel.app";
export const BILIBILI_URL = "https://cutscene-bilibili.vercel.app";

export const LEGAL = [
  { href: `${MAIN_URL}/legal/terms.html`, label: "TERMS OF SERVICE" },
  { href: `${MAIN_URL}/legal/privacy.html`, label: "PRIVACY POLICY" },
  { href: `${MAIN_URL}/legal/consumer.html`, label: "CONSUMER PROTECTION" },
];
