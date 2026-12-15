"use client";

import { useEffect, useState } from "react";

// 화면 왼쪽 위 계정 막대. 계정 이메일, 구독(요금제), 크레딧 잔량을 보여 준다.
// 잔량은 10초마다, 그리고 창으로 돌아올 때마다 /api/account 에서 다시 읽는다.
type Info =
  | { signedIn: false }
  | { signedIn: true; email: string; displayName: string | null; tierId: string; balance: number };

const TIER_NAME: Record<string, string> = { free: "Free", plus: "Plus", pro: "Pro" };

export default function AccountBar() {
  const [info, setInfo] = useState<Info | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch("/api/account", { cache: "no-store" })
        .then((r) => r.json())
        .then((d: Info) => alive && setInfo(d))
        .catch(() => {});
    load();
    const timer = setInterval(load, 10000);
    const onFocus = () => load();
    window.addEventListener("focus", onFocus);
    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  return (
    <div className="h-9 shrink-0 flex items-center gap-3 border-b border-line bg-panel px-4 text-xs normal-case">
      {info === null ? (
        <span className="text-dim">계정 확인 중…</span>
      ) : info.signedIn ? (
        <>
          <a href="/youtube/account" className="flex items-center gap-3 hover:text-accent" title="마이페이지">
            <span className="font-semibold truncate max-w-[14rem]">{info.displayName || info.email}</span>
            <span className="border border-line px-1.5 py-0.5 text-[.65rem]">{TIER_NAME[info.tierId] ?? info.tierId}</span>
            <span>
              크레딧 <span className="text-accent font-semibold tabular-nums">{info.balance.toLocaleString()}</span>
            </span>
          </a>
          <a href="/youtube#credits" className="text-dim hover:text-accent">
            + 충전
          </a>
        </>
      ) : (
        <a href="/youtube/account" className="hover:text-accent">
          이메일로 시작하기 →
        </a>
      )}
      <nav className="ml-auto flex items-center gap-4 text-dim">
        <a href="/youtube" className="hover:text-accent">요금제</a>
        <a href="/youtube/my" className="hover:text-accent">내 신청</a>
        <a href="/youtube/account" className="hover:text-accent">마이페이지</a>
      </nav>
    </div>
  );
}
