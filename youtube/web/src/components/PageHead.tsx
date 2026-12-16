import type { ReactNode } from "react";
import { Decode } from "./Decode";

/** 안쪽 페이지 머리: 작은 경로 글자, 큰 영어 낱말(0/1 해독), 오른쪽 설명. B站 버전의 page-head. */
export function PageHead({ kicker, word, children }: { kicker: string; word: string; children?: ReactNode }) {
  return (
    <header className="page-head">
      <p className="page-head__kicker">{kicker}</p>
      <Decode as="h1" className="page-head__title" text={word} stagger={0.06} />
      <p className="page-head__meta" lang="ko">
        {children}
      </p>
    </header>
  );
}
