"use client";

import { createElement, useEffect, useRef } from "react";
import { onEnter } from "@/lib/enter";

/** 글자마다 다른 왼쪽 여백(글자 크기에 대한 비율, Sometype Mono 700 실측). 큰 글자의 왼쪽 끝을 본문과 맞출 때 쓴다 */
const BEARING: Record<string, number> = { A: 0.014, B: 0.076, D: 0.072, F: 0.098, H: 0.065, L: 0.098, P: 0.079, T: 0.03 };

/**
 * 메인 사이트의 0/1 해독 효과: 글자가 0·1 로 몇 번 바뀐 뒤 원래 글자로 나타난다.
 * 화면에 들어올 때 한 번 실행한다. 움직임 줄이기 설정이면 바로 보여 준다.
 * waitEnter 이면 첫 화면 로더가 끝난 뒤에 시작한다(히어로 제목).
 */
export function Decode({
  text,
  as = "span",
  className,
  stagger = 0.04,
  waitEnter = false,
}: {
  text: string;
  as?: string;
  className?: string;
  stagger?: number;
  waitEnter?: boolean;
}) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const chars = Array.from(el.querySelectorAll<HTMLElement>(".c"));
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      chars.forEach((c) => (c.style.opacity = "1"));
      return;
    }
    const timers: number[] = [];
    const run = () => {
      chars.forEach((c, i) => {
        const final = c.dataset.ch ?? "";
        if (!final.trim()) {
          c.style.opacity = "1";
          return;
        }
        timers.push(
          window.setTimeout(() => {
            c.style.opacity = "1";
            let n = 0;
            const flips = 4 + Math.floor(Math.random() * 3);
            const tick = window.setInterval(() => {
              n += 1;
              if (n >= flips) {
                c.textContent = final;
                window.clearInterval(tick);
              } else {
                c.textContent = Math.random() < 0.5 ? "0" : "1";
              }
            }, 45);
            timers.push(tick);
          }, i * stagger * 1000),
        );
      });
    };
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          run();
        }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    const off = waitEnter ? onEnter(() => io.observe(el)) : (io.observe(el), () => {});
    return () => {
      off();
      io.disconnect();
      timers.forEach((t) => {
        window.clearTimeout(t);
        window.clearInterval(t);
      });
    };
  }, [text, stagger, waitEnter]);

  const words = text.split(/(\s+)/);
  return createElement(
    as,
    { ref, className, "data-decode": "", "aria-label": text, style: { "--lsb": BEARING[text[0]] ?? 0 } },
    words.map((w, wi) =>
      /^\s+$/.test(w) ? (
        <span key={wi} className="c" data-ch=" " aria-hidden="true">
          {" "}
        </span>
      ) : (
        <span key={wi} className="w" aria-hidden="true">
          {Array.from(w).map((ch, ci) => (
            <span key={ci} className="c" data-ch={ch}>
              {ch}
            </span>
          ))}
        </span>
      ),
    ),
  );
}
