// 12/20: 사이트 문구의 열쇠. 코드에 적힌 한국어 원문으로 만든다(서버와 브라우저가 같은 값을 낸다).
// 원문이 바뀌면 열쇠도 바뀌어, 예전 문장에 달아 둔 수정은 더 이상 적용되지 않는다.
export function textKey(ko: string): string {
  let a = 0x811c9dc5;
  let b = 5381;
  for (let i = 0; i < ko.length; i++) {
    const c = ko.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193);
    b = (Math.imul(b, 33) + c) | 0;
  }
  return (a >>> 0).toString(16).padStart(8, "0") + (b >>> 0).toString(16).padStart(8, "0");
}

export type TextOverride = { ko?: string; en?: string };
export type TextOverrides = Record<string, TextOverride>;
export const TEXT_KEY = /^[0-9a-f]{16}$/;
