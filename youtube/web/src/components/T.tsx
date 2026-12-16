import type { ReactNode } from "react";

/**
 * 한국어·영어를 함께 그리고 CSS 로 하나만 보인다 (html[data-lang]). B站 버전의 T 와 같은 방식.
 * 서버에서 그린 HTML 이 그대로 맞으므로 언어를 바꿔도 깜빡이거나 하이드레이션이 어긋나지 않는다.
 */
export function T({ ko, en }: { ko: ReactNode; en: ReactNode }) {
  return (
    <>
      <span data-l="ko" lang="ko">
        {ko}
      </span>
      <span data-l="en" lang="en">
        {en}
      </span>
    </>
  );
}
