import type { Metadata } from "next";
import { Footer } from "@/components/Footer";
import { Motion } from "@/components/Motion";
import { Nav } from "@/components/Nav";
import { Sprite } from "@/components/Sprite";
import "./globals.css";

export const metadata: Metadata = {
  title: "CUTSCENE BILIBILI | 游戏视频灵感",
  description: "CUTSCENE B站版：看 B站游戏区今天在火什么，拆解爆款，生成下一期视频的策划案和分镜。",
};

// 그리기 전에 정한다: 언어(메인 사이트와 같은 저장값 → 브라우저 언어 → 중국어), js 표시(떠오르기 애니메이션용),
// 이번 세션에 로더를 이미 봤으면 no-intro (로더가 한 번 더 번쩍이지 않게)
const LANG_INIT = `(function(){try{var l=localStorage.getItem("cutscene-lang")||((navigator.language||"").toLowerCase().indexOf("ko")===0?"ko":"zh");document.documentElement.lang=l==="ko"?"ko":"zh-CN";document.documentElement.dataset.lang=l;document.documentElement.classList.add("js");if(sessionStorage.getItem("cutscene-bili-intro"))document.documentElement.classList.add("no-intro");}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: LANG_INIT }} />
      </head>
      <body id="top">
        <Sprite />
        <Motion />
        <Nav />
        {children}
        <Footer />
      </body>
    </html>
  );
}
