import Link from "next/link";

// 메인(진입) 페이지는 곽우화 담당(12/4 회의: 우화가 메인 페이지 디자인).
// 이 파일은 /youtube, /admin 라우팅만 보여주는 임시 자리표시자다.
export default function Home() {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center gap-6 p-8 text-center">
      <p className="text-sm text-dim normal-case">
        메인 페이지는 곽우화 담당 (12/4 회의 결정) — 여기는 임시 자리표시자
      </p>
      <h1 className="text-2xl font-semibold normal-case">게임 영상 크리에이터 인스피레이션 플랫폼</h1>
      <div className="flex gap-4">
        <Link href="/youtube" className="bg-accent text-background px-4 py-2 font-semibold tracking-wide">
          YouTube 쪽 보기
        </Link>
        <Link href="/admin" className="border border-line px-4 py-2 hover:text-accent">
          Admin
        </Link>
      </div>
    </main>
  );
}
