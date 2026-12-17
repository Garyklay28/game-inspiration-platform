"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { MAIN_URL } from "@/lib/site";
import { AccountLink } from "./AccountLink";
import { T } from "./T";

type Lang = "zh" | "ko";

/** 메인 사이트와 같은 고정 메뉴: 왼쪽 로고, 가운데 MENU 탭, 오른쪽 국기 전환 + 로그인/크레딧 */
export function Nav() {
  const [open, setOpen] = useState(false);
  const [lang, setLang] = useState<Lang>("zh");
  const menu = useRef<HTMLDivElement>(null);
  const path = usePathname();

  useEffect(() => {
    setLang(document.documentElement.dataset.lang === "ko" ? "ko" : "zh");
  }, []);

  useEffect(() => setOpen(false), [path]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (menu.current && !menu.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, [open]);

  const choose = (l: Lang) => {
    const root = document.documentElement;
    root.dataset.lang = l;
    root.lang = l === "ko" ? "ko" : "zh-CN";
    localStorage.setItem("cutscene-lang", l); // 메인 사이트와 같은 저장값
    setLang(l);
  };

  const rows = [
    { href: "/", label: "/ HOME", n: "01" },
    { href: "/trends", label: "/ TRENDS", n: "02" },
    { href: "/plan", label: "/ PLAN", n: "03" },
    { href: "/pricing", label: "/ MEMBERSHIP", n: "04" },
    { href: "/account", label: "/ ACCOUNT", n: "05" },
    { href: "/support", label: "/ SUPPORT", n: "06" },
    { href: "/survey", label: "/ SURVEY", n: "07" },
  ];

  return (
    <header className="nav">
      <div className="nav__left">
        <Link href="/" className="nav__logo">
          CUTSCENE
        </Link>
        <p className="nav__label">
          BILIBILI
          <br />
          <T zh="游戏视频灵感" ko="게임 영상 인스피레이션" />
        </p>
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
          {rows.map((r) => (
            <Link key={r.href} href={r.href} className={"menu__row" + (path === r.href ? " is-here" : "")}>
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
          <button className={lang === "zh" ? "on" : ""} onClick={() => choose("zh")} aria-label="中文" title="中文">
            <svg className="flag">
              <use href="#f-cn" />
            </svg>
          </button>
          <button className={lang === "ko" ? "on" : ""} onClick={() => choose("ko")} aria-label="한국어" title="한국어">
            <svg className="flag">
              <use href="#f-kr" />
            </svg>
          </button>
        </div>
        <AccountLink />
      </div>
    </header>
  );
}
