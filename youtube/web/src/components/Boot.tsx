"use client";

import { useEffect, useState } from "react";

/** CRT 화면 위 터미널: 줄을 한 글자씩 친다(메인 사이트의 boot 글자). */
export function Boot({ lines }: { lines: string[] }) {
  const [shown, setShown] = useState<string[]>([]);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const t = window.setTimeout(() => setShown(lines), 0);
      return () => window.clearTimeout(t);
    }
    let alive = true;
    let li = 0;
    let ci = 0;
    const out: string[] = [];
    let timer = 0;
    const step = () => {
      if (!alive || li >= lines.length) return;
      ci += 1;
      out[li] = lines[li].slice(0, ci);
      setShown([...out]);
      if (ci >= lines[li].length) {
        li += 1;
        ci = 0;
        timer = window.setTimeout(step, 260);
      } else {
        timer = window.setTimeout(step, 34);
      }
    };
    timer = window.setTimeout(step, 900);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [lines]);

  return (
    <div className="boot" aria-hidden="true">
      <pre>
        {shown.map((l, i) => (
          <span key={i}>
            <span className="p">{l.slice(0, 1)}</span>
            {l.slice(1)}
            {i === shown.length - 1 ? <span className="cur">_</span> : null}
            {"\n"}
          </span>
        ))}
      </pre>
    </div>
  );
}
