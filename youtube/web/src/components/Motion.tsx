"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/** 화면에 들어올 때 아래에서 떠오르기([data-reveal]). B站 버전과 같은 느낌을 추가 라이브러리 없이 낸다. */
export function Motion() {
  const path = usePathname();
  useEffect(() => {
    const els = Array.from(document.querySelectorAll<HTMLElement>("[data-reveal]"));
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            e.target.classList.add("is-in");
            io.unobserve(e.target);
          }
        }
      },
      { rootMargin: "0px 0px -10% 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [path]);
  return null;
}
