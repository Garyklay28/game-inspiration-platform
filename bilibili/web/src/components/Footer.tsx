import Link from "next/link";
import { LEGAL, MAIN_URL, YOUTUBE_URL } from "@/lib/site";
import { Decode } from "./Decode";
import { T } from "./T";

export function Footer() {
  return (
    <footer className="foot">
      <div className="foot__cols">
        <div className="foot__col">
          <p className="foot__label">/ PLATFORMS</p>
          <a href={MAIN_URL}>CUTSCENE ↗</a>
          <Link href="/">BILIBILI</Link>
          {YOUTUBE_URL ? (
            <a href={YOUTUBE_URL}>YOUTUBE ↗</a>
          ) : (
            <span className="foot__soon">
              YOUTUBE <T zh="· 即将上线" ko="· 준비 중" />
            </span>
          )}
        </div>
        <div className="foot__col">
          <p className="foot__label">/ HELP</p>
          <Link href="/support#faq">FAQ</Link>
          <Link href="/support#board">
            <T zh="咨询板" ko="문의 게시판" />
          </Link>
          <Link href="/survey">
            <T zh="用户问卷" ko="사용자 설문" />
          </Link>
        </div>
        <div className="foot__col">
          <p className="foot__label">/ LEGAL</p>
          {LEGAL.map((l) => (
            <a key={l.href} href={l.href}>
              {l.label}
            </a>
          ))}
        </div>
        <div className="foot__col foot__col--end">
          <a href="#top">BACK TO TOP ↑</a>
        </div>
      </div>
      <Decode as="p" className="foot__word" text="BILIBILI" stagger={0.05} />
      <div className="foot__bottom">
        <span>© 2026 CUTSCENE</span>
        <span>ALL RIGHTS RESERVED</span>
      </div>
    </footer>
  );
}
