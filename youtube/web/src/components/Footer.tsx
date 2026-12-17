"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BILIBILI_URL, LEGAL, MAIN_URL } from "@/lib/site";
import { Decode } from "./Decode";
import { T } from "./T";

// 메인 사이트·B站 버전과 같은 바닥글. 편집 화면은 화면을 꽉 쓰는 작업창이라 뺀다.
export function Footer() {
  const path = usePathname();
  if (path?.startsWith("/youtube/edit")) return null;
  return (
    <footer className="foot">
      <div className="foot__cols">
        <div className="foot__col">
          <p className="foot__label">/ PLATFORMS</p>
          <a href={MAIN_URL}>CUTSCENE ↗</a>
          <a href={BILIBILI_URL}>BILIBILI ↗</a>
          <Link href="/youtube">YOUTUBE</Link>
        </div>
        <div className="foot__col">
          <p className="foot__label">/ LEGAL</p>
          {LEGAL.map((l) => (
            <a key={l.href} href={l.href}>
              <T ko={l.ko} en={l.label} />
            </a>
          ))}
          <Link href="/youtube/support">
            <T ko="문의" en="SUPPORT" />
          </Link>
          <Link href="/youtube/survey">
            <T ko="설문" en="SURVEY" />
          </Link>
        </div>
        <div className="foot__col foot__col--end">
          <a href="#top">BACK TO TOP ↑</a>
          <Link href="/admin">ADMIN</Link>
        </div>
      </div>
      <Decode as="p" className="foot__word" text="YOUTUBE" stagger={0.05} />
      <div className="foot__bottom">
        <span>© 2026 CUTSCENE</span>
        <span>ALL RIGHTS RESERVED</span>
      </div>
    </footer>
  );
}
