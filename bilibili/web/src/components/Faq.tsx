"use client";

import { useState, type ReactNode } from "react";

export type FaqItem = { q: ReactNode; a: ReactNode };

/** 메인 사이트와 같은 펼침 목록 (번호 · 질문 · +) */
export function Faq({ items }: { items: FaqItem[] }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <div className="faq__list">
      {items.map((it, i) => (
        <div key={i} className={"faq__item" + (open === i ? " is-open" : "")}>
          <button className="faq__q" aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>
            <span className="faq__num">{String(i + 1).padStart(2, "0")}</span>
            <span className="faq__qt">{it.q}</span>
            <span className="faq__plus" aria-hidden="true" />
          </button>
          <div className="faq__a">
            <div>
              <p>{it.a}</p>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
