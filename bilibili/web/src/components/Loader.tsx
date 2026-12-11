"use client";

import gsap from "gsap";
import { ScrambleTextPlugin } from "gsap/ScrambleTextPlugin";
import { useEffect, useRef, useState } from "react";
import { markEntered, prefersReducedMotion } from "@/lib/enter";

gsap.registerPlugin(ScrambleTextPlugin);

export const INTRO_KEY = "cutscene-bili-intro";

/**
 * 메인 사이트와 같은 첫 화면 로더: CUTSCENE · 퍼센트 · 기울어진 막대 25개 · 글자 해독.
 * 한 세션에 한 번만 보인다(두 번째부터는 layout 의 첫 스크립트가 html.no-intro 로 숨긴다).
 */
export function Loader() {
  const ref = useRef<HTMLDivElement>(null);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || sessionStorage.getItem(INTRO_KEY) || prefersReducedMotion()) {
      setGone(true);
      markEntered();
      return;
    }
    const vis = el.querySelector(".loader__visual");
    const num = el.querySelector(".loader__num");
    const word = el.querySelector(".loader__word");
    const segs = el.querySelectorAll(".loader__bar i");
    const n = { v: 0 };
    const tl = gsap
      .timeline({
        onComplete: () => {
          sessionStorage.setItem(INTRO_KEY, "1"); // 끝까지 본 뒤에 기록 (개발 모드의 effect 두 번 실행에도 안전)
          setGone(true);
        },
      })
      .to(vis, { opacity: 1, duration: 0.4 }, 0)
      .to(n, { v: 100, duration: 1.6, ease: "power1.inOut", onUpdate: () => num && (num.textContent = Math.round(n.v) + "%") }, 0.2)
      .set(segs, { opacity: 1, stagger: 0.055 }, 0.35)
      .to(word, { duration: 0.7, scrambleText: { text: "SCANNING BILIBILI ...", chars: "01", speed: 0.8 } }, 1.0)
      .to(vis, { scale: 0.5, duration: 1.1, ease: "power4.in" }, 1.9)
      .to(el, { autoAlpha: 0, duration: 0.7, ease: "power2.inOut" }, 2.2)
      .call(markEntered, [], 2.25);
    return () => {
      tl.kill();
    };
  }, []);

  if (gone) return null;
  return (
    <div className="loader" ref={ref} aria-hidden="true">
      <div className="loader__visual">
        <div className="loader__row">
          <b>CUTSCENE</b>
          <b className="loader__num">0%</b>
        </div>
        <div className="loader__bar">
          {Array.from({ length: 25 }, (_, i) => (
            <i key={i} />
          ))}
        </div>
        <div className="loader__word">BILIBILI EDITION</div>
      </div>
    </div>
  );
}
