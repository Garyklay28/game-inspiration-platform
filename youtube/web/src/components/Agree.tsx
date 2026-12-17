import { LEGAL } from "@/lib/site";
import { T } from "./T";

/**
 * 약관·개인정보 처리방침 동의 체크. required 라서 체크하지 않으면 브라우저가 폼 제출을 막는다.
 * 서버 컴포넌트 폼(action=...)에 그대로 넣어 쓴다. 문서는 메인 사이트(web/legal)가 관리한다.
 */
export function Agree({ id }: { id: string }) {
  const link = (i: number, en: string) => (
    <a href={LEGAL[i].href} target="_blank" rel="noreferrer">
      <T ko={LEGAL[i].ko} en={en} />
    </a>
  );
  return (
    <label className="agree" htmlFor={id}>
      <input id={id} type="checkbox" name="agree" value="yes" required />
      <span>
        <T
          ko={<>{link(0, "")}과 {link(1, "")}에 동의합니다.</>}
          en={<>I agree to the {link(0, "Terms of Service")} and the {link(1, "Privacy Policy")}.</>}
        />
      </span>
    </label>
  );
}
