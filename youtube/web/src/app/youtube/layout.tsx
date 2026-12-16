import { Footer } from "@/components/Footer";
import { Motion } from "@/components/Motion";
import { Nav } from "@/components/Nav";

// 12/16: 메인 사이트·B站 버전과 같은 틀(고정 메뉴 + 바닥글)을 유튜브 쪽 모든 화면에 둔다.
// 메뉴 왼쪽에 계정 · 구독 · 실시간 크레딧 잔량이 보인다.
export default function YouTubeLayout({ children }: { children: React.ReactNode }) {
  return (
    <div id="top" className="cs">
      <Motion />
      <Nav />
      {children}
      <Footer />
    </div>
  );
}
