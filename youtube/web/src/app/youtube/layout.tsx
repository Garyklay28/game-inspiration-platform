import AccountBar from "./AccountBar";

// 12/15: 유튜브 쪽 모든 화면 위에 계정 막대를 둔다(왼쪽: 계정 · 구독 · 실시간 크레딧 잔량).
export default function YouTubeLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <AccountBar />
      {children}
    </>
  );
}
