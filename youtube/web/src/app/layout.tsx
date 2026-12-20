import type { Metadata } from "next";
import "./globals.css";
import { TextProvider } from "@/components/TextProvider";
import { getSiteText } from "@/lib/site-text";

// Google Fonts는 이 작업 환경 네트워크 정책상 빌드 때 못 받아와서 시스템 폰트로 둔다.
// 실제 배포 환경(Vercel 등)에서는 next/font/google 로 되돌려도 된다.

export const metadata: Metadata = {
  title: "YouTube 쇼츠 — 인스피레이션 플랫폼",
  description: "게임 쇼츠 자동 편집 · Admin",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // 12/20: 관리자가 화면에서 고친 문구. 모든 페이지의 문구(T)가 이 값을 먼저 본다.
  const siteText = await getSiteText();
  return (
    <html lang="ko" className="h-full antialiased" suppressHydrationWarning>
      <head>
        {/* 한글 글꼴(Pretendard, OFL)을 사이트에서 직접 내려 준다. 기기마다 다른 글꼴로 바뀌어 글자 폭·간격이
            어긋나 보이던 문제를 막는다. 필요한 글자 묶음만 받는다(unicode-range). */}
        <link rel="stylesheet" href="/fonts/pretendard/pretendard.css" />
        {/* 그리기 전에 js 표시를 붙여, 해독·떠오르기 글자가 스크립트 없이도 보이게 한다 */}
        <script dangerouslySetInnerHTML={{ __html: 'document.documentElement.classList.add("js");try{if(localStorage.getItem("cutscene-yt-lang")==="en"){document.documentElement.dataset.lang="en";document.documentElement.lang="en"}}catch(e){}' }} />
      </head>
      <body className="min-h-full flex flex-col bg-background text-foreground font-sans">
        <TextProvider initial={siteText}>{children}</TextProvider>
      </body>
    </html>
  );
}
