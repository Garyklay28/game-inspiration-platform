// 사이트 공통 주소. 메인 사이트와 법률 문서는 메인(web/)이 하나만 관리한다 (bilibili/web 과 같은 값).
export const MAIN_URL = "https://cutscene-eight.vercel.app";
export const BILIBILI_URL = "https://cutscene-bilibili.vercel.app";

export const LEGAL = [
  { href: `${MAIN_URL}/legal/terms.html`, label: "TERMS OF SERVICE", ko: "이용약관" },
  { href: `${MAIN_URL}/legal/privacy.html`, label: "PRIVACY POLICY", ko: "개인정보 처리방침" },
  { href: `${MAIN_URL}/legal/consumer.html`, label: "CONSUMER PROTECTION", ko: "환불·소비자 보호" },
];

// 12/20: 관리자 화면은 다른 주소에서만 연다. 사용자 사이트 주소에서는 /admin 과 /api/admin 이 없는 페이지로 나온다.
// 두 주소는 같은 배포를 쓰고, 주소에 따라 열어 줄 경로를 proxy.ts 가 나눈다. 로컬·미리보기 주소에서는 둘 다 열린다.
export const SITE_HOST = "game-inspiration-platform.vercel.app";
export const ADMIN_HOST = "cutscene-yt-admin.vercel.app";
