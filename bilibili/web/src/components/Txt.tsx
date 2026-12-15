import { Fragment } from "react";
import { pageTexts } from "@/lib/site-texts";
import { TEXTS } from "@/lib/texts";
import { T } from "./T";

/** 줄바꿈을 <br /> 로. 고친 글은 글자 그대로만 보인다 (HTML 로 해석하지 않는다) */
function Lines({ s }: { s: string }) {
  if (!s.includes("\n")) return <>{s}</>;
  return (
    <>
      {s.split("\n").map((line, i) => (
        <Fragment key={i}>
          {i > 0 && <br />}
          {line}
        </Fragment>
      ))}
    </>
  );
}

/** 관리 페이지에서 고칠 수 있는 글 (서버 컴포넌트). k 는 src/lib/texts.ts 의 키 */
export async function Txt({ k }: { k: string }) {
  const base = TEXTS[k];
  if (!base) throw new Error(`texts.ts 에 없는 키: ${k}`);
  const t = (await pageTexts())[k] ?? base;
  return <T zh={<Lines s={t.zh} />} ko={<Lines s={t.ko} />} />;
}
