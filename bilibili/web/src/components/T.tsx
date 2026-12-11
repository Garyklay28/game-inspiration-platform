import type { ReactNode } from "react";

/**
 * 두 언어를 함께 그리고 CSS 로 하나만 보인다 (html[data-lang]).
 * 서버에서 그린 HTML 이 그대로 맞으므로 언어를 바꿔도 깜빡이거나 하이드레이션이 어긋나지 않는다.
 */
export function T({ zh, ko }: { zh: ReactNode; ko: ReactNode }) {
  return (
    <>
      <span data-l="zh">{zh}</span>
      <span data-l="ko">{ko}</span>
    </>
  );
}
