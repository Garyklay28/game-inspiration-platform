"use client";

import { useEffect, useRef } from "react";
import { onEnter, prefersReducedMotion } from "@/lib/enter";

/**
 * 메인 사이트 CRT 화면의 터미널 타자 효과. 줄 내용은 오늘 데이터에서 만든다(지어낸 숫자 없음).
 * 두 언어 줄을 동시에 치고 CSS 로 하나만 보인다.
 */
export function Boot({ zh, ko }: { zh: string[]; ko: string[] }) {
  const zhRef = useRef<HTMLPreElement>(null);
  const koRef = useRef<HTMLPreElement>(null);

  useEffect(() => {
    let alive = true;
    const targets: [HTMLPreElement | null, string[]][] = [
      [zhRef.current, zh],
      [koRef.current, ko],
    ];
    const render = (el: HTMLPreElement | null, txt: string) => {
      if (!el) return;
      el.replaceChildren();
      txt.split("\n").forEach((line, i) => {
        if (i) el.append("\n");
        if (line.startsWith(">")) {
          const p = document.createElement("span");
          p.className = "p";
          p.textContent = ">";
          el.append(p, line.slice(1));
        } else el.append(line);
      });
      const cur = document.createElement("span");
      cur.className = "cur";
      cur.textContent = "_";
      el.append(cur);
    };
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

    const type = async (el: HTMLPreElement | null, lines: string[]) => {
      if (prefersReducedMotion()) return render(el, lines.join("\n"));
      let txt = "";
      for (let i = 0; i < lines.length; i++) {
        for (const ch of lines[i]) {
          if (!alive) return;
          txt += ch;
          render(el, txt);
          await wait(26);
        }
        await wait(220);
        if (i < lines.length - 1) txt += "\n";
      }
      render(el, txt);
    };

    const off = onEnter(() => {
      setTimeout(() => targets.forEach(([el, lines]) => alive && type(el, lines)), 700);
    });
    return () => {
      alive = false;
      off();
    };
  }, [zh, ko]);

  return (
    <div className="boot" aria-hidden="true">
      <pre data-l="zh" ref={zhRef} />
      <pre data-l="ko" ref={koRef} />
    </div>
  );
}
