"use client";

import { Fragment, useContext, type ReactNode } from "react";
import { textKey } from "@/lib/text-key";
import { TextContext } from "./TextProvider";

/**
 * 한국어·영어를 함께 그리고 CSS 로 하나만 보인다 (html[data-lang]). B站 버전의 T 와 같은 방식.
 * 서버에서 그린 HTML 이 그대로 맞으므로 언어를 바꿔도 깜빡이거나 하이드레이션이 어긋나지 않는다.
 *
 * 12/20: 한국어 원문이 글자(문자열)면 그 원문으로 열쇠를 만들고, 관리자가 화면에서 고친 문구가 있으면
 * 그것을 보여 준다(TextProvider). 링크나 굵은 글씨가 섞인 문구(JSX)는 고칠 수 없어 열쇠를 달지 않는다.
 */
// 고친 문구에 줄바꿈(Enter)이 있으면 그 자리에서 줄을 바꾼다.
function lines(text: string): ReactNode {
  if (!text.includes("\n")) return text;
  return text.split("\n").map((line, i) => (
    <Fragment key={i}>
      {i > 0 && <br />}
      {line}
    </Fragment>
  ));
}

export function T({ ko, en }: { ko: ReactNode; en: ReactNode }) {
  const overrides = useContext(TextContext);
  const key = typeof ko === "string" && ko.trim() ? textKey(ko) : undefined;
  const o = key ? overrides[key] : undefined;
  return (
    <>
      <span data-l="ko" lang="ko" data-tk={key}>
        {o?.ko !== undefined ? lines(o.ko) : ko}
      </span>
      <span data-l="en" lang="en" data-tk={key}>
        {o?.en !== undefined && (typeof en === "string" || typeof en === "number") ? lines(o.en) : en}
      </span>
    </>
  );
}
