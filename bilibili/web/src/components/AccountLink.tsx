"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { browserSupabase } from "@/lib/supabase/client";
import { hasSupabase } from "@/lib/supabase/env";
import { T } from "./T";

type State = { signedIn: boolean; credits: number | null };

/**
 * 메뉴 오른쪽 끝: 로그인 전 "LOGIN", 로그인 후 남은 크레딧.
 * 페이지는 정적으로 두고 여기서만 브라우저가 로그인 상태를 읽는다.
 * Supabase 설정이 없으면(배포 직후 등) 원래의 TRENDS 버튼을 그대로 보인다.
 */
export function AccountLink() {
  const [state, setState] = useState<State>({ signedIn: false, credits: null });
  const path = usePathname();

  useEffect(() => {
    const sb = browserSupabase();
    if (!sb) return;
    let alive = true;
    const load = async () => {
      const { data } = await sb.auth.getSession();
      if (!data.session) {
        if (alive) setState({ signedIn: false, credits: null });
        return;
      }
      const { data: p } = await sb.from("profiles").select("credits").maybeSingle();
      if (alive) setState({ signedIn: true, credits: p?.credits ?? null });
    };
    load();
    // 콜백 안에서 Supabase 를 바로 부르면 잠금이 걸릴 수 있어 한 박자 늦춘다
    const { data: sub } = sb.auth.onAuthStateChange(() => {
      setTimeout(load, 0);
    });
    window.addEventListener("cutscene:credits", load); // 같은 화면에서 크레딧이 바뀌었을 때 (lib/jobs.ts creditsChanged)
    return () => {
      alive = false;
      window.removeEventListener("cutscene:credits", load);
      sub.subscription.unsubscribe();
    };
  }, [path]); // 페이지를 옮길 때마다 잔액을 다시 읽는다 (생성 후 줄어든 값)

  if (!hasSupabase) {
    return (
      <Link href="/trends" className="nav__cta">
        <span className="nav__cta-word">TRENDS</span> →
      </Link>
    );
  }

  if (!state.signedIn) {
    return (
      <Link href="/login" className="nav__acct">
        LOGIN
      </Link>
    );
  }

  return (
    <Link href="/account" className="nav__acct nav__acct--in" title="积分 / 크레딧">
      <span className="nav__acct-dot" aria-hidden="true">◆</span>
      {state.credits ?? "–"}
      <span className="nav__acct-word">
        <T zh="积分" ko="크레딧" />
      </span>
    </Link>
  );
}
