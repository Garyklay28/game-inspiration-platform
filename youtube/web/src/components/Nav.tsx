"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { MAIN_URL } from "@/lib/site";
import { T } from "./T";

// 메인 사이트·B站 버전과 같은 고정 메뉴: 왼쪽 로고, 가운데 MENU 탭.
// 왼쪽 로고 옆에 계정 · 구독(요금제) · 실시간 크레딧 잔량을 둔다(10초마다 다시 읽음).
type Info =
  | { signedIn: false }
  | { signedIn: true; email: string; displayName: string | null; tierId: string; balance: number };

const TIER_NAME: Record<string, string> = { free: "FREE", plus: "PLUS", pro: "PRO" };

const ROWS = [
  { href: "/youtube", label: "/ HOME", n: "01" },
  { href: "/youtube/request", label: "/ MAKE A SHORT", n: "02" },
  { href: "/youtube/my", label: "/ MY SHORTS", n: "03" },
  { href: "/youtube/account", label: "/ ACCOUNT", n: "04" },
  { href: "/youtube/support", label: "/ SUPPORT", n: "05" },
  { href: "/youtube/survey", label: "/ SURVEY", n: "06" },
];

export function Nav() {
  const [open, setOpen] = useState(false);
  const [info, setInfo] = useState<Info | null>(null);
  const [lang, setLang] = useState<"ko" | "en">("ko");
  const menu = useRef<HTMLDivElement>(null);
  const path = usePathname();

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (menu.current && !menu.current.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("click", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("click", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  // 저장해 둔 언어를 버튼에 반영한다(문서의 data-lang 은 그리기 전에 layout 의 스크립트가 맞춘다).
  useEffect(() => {
    const t = window.setTimeout(() => setLang(document.documentElement.dataset.lang === "en" ? "en" : "ko"), 0);
    return () => window.clearTimeout(t);
  }, []);
  const choose = (l: "ko" | "en") => {
    setLang(l);
    const root = document.documentElement;
    if (l === "en") root.dataset.lang = "en";
    else delete root.dataset.lang;
    root.lang = l;
    try {
      localStorage.setItem("cutscene-yt-lang", l);
    } catch {}
  };

  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch("/api/account", { cache: "no-store" })
        .then((r) => r.json())
        .then((d: Info) => alive && setInfo(d))
        .catch(() => {});
    load();
    const timer = setInterval(load, 10000);
    window.addEventListener("focus", load);
    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener("focus", load);
    };
  }, [path]);

  return (
    <header className="nav">
      <div className="nav__left">
        <Link href="/youtube" className="nav__logo">
          CUTSCENE
        </Link>
        <p className="nav__label">
          YOUTUBE
          <br />
          <T ko="게임 쇼츠 인스피레이션" en="GAME SHORTS INSPIRATION" />
        </p>
        {info?.signedIn ? (
          <Link href="/youtube/account" className="nav__acct" title="마이페이지">
            <span className="nav__acct-dot">●</span>
            <span className="nav__acct-word">{info.displayName || info.email}</span>
            <span className="nav__acct-tier">{TIER_NAME[info.tierId] ?? info.tierId}</span>
            <span>
              <b>{info.balance.toLocaleString()}</b> CR
            </span>
          </Link>
        ) : info ? (
          <Link href="/youtube/account" className="nav__acct">
            <span className="nav__acct-dot">●</span>
            <T ko="이메일로 시작" en="SIGN IN" />
          </Link>
        ) : null}
      </div>

      <div className={"menu" + (open ? " open" : "")} ref={menu}>
        <button className="menu__tab" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          <span className="menu__burger" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          MENU
        </button>
        <nav className="menu__list">
          {ROWS.map((r) => (
            <Link key={r.href} href={r.href} onClick={() => setOpen(false)} className={"menu__row" + (path === r.href ? " is-here" : "")}>
              <span>{r.label}</span>
              <span>{r.n}</span>
            </Link>
          ))}
          <a href={MAIN_URL} className="menu__row menu__row--sep">
            <span>/ CUTSCENE</span>
            <span>↗</span>
          </a>
        </nav>
      </div>

      <div className="nav__right">
        <div className="lang" role="group" aria-label="Language">
          <button className={lang === "ko" ? "on" : ""} onClick={() => choose("ko")} aria-label="한국어" title="한국어">
            KO
          </button>
          <button className={lang === "en" ? "on" : ""} onClick={() => choose("en")} aria-label="English" title="English">
            EN
          </button>
        </div>
        <Link href="/youtube/support" className="nav__cta" title="문의 게시판">
          SUPPORT
        </Link>
        <Link href="/youtube/survey" className="nav__cta" title="사용자 설문">
          SURVEY
        </Link>
        <Link href="/youtube/pricing#credits" className="nav__cta">
          + CREDITS
        </Link>
        <Link href="/youtube/request" className="nav__cta">
          MAKE →
        </Link>
      </div>
    </header>
  );
}
