import type { Metadata } from "next";
import "./globals.css";

// Google Fonts는 이 작업 환경 네트워크 정책상 빌드 때 못 받아와서 시스템 폰트로 둔다.
// 실제 배포 환경(Vercel 등)에서는 next/font/google 로 되돌려도 된다.

export const metadata: Metadata = {
  title: "YouTube 쇼츠 — 인스피레이션 플랫폼",
  description: "게임 쇼츠 자동 편집 · Admin",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className="h-full antialiased" suppressHydrationWarning>
      <head>
        {/* 그리기 전에 js 표시를 붙여, 해독·떠오르기 글자가 스크립트 없이도 보이게 한다 */}
        <script dangerouslySetInnerHTML={{ __html: 'document.documentElement.classList.add("js");try{if(localStorage.getItem("cutscene-yt-lang")==="en"){document.documentElement.dataset.lang="en";document.documentElement.lang="en"}}catch(e){}' }} />
      </head>
      <body className="min-h-full flex flex-col bg-background text-foreground font-sans">
        {children}
      </body>
    </html>
  );
}
