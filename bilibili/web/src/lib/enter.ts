// 첫 화면 로더가 끝난 순간을 알리는 신호. 히어로 제목·터미널 글자는 이 신호 뒤에 시작한다.
const ENTER = "cutscene:enter";

declare global {
  interface Window {
    __cutsceneEntered?: boolean;
  }
}

export function markEntered() {
  if (window.__cutsceneEntered) return;
  window.__cutsceneEntered = true;
  window.dispatchEvent(new Event(ENTER));
}

/** 이미 들어왔으면 바로, 아니면 로더가 끝날 때 fn 을 부른다. 반환값은 정리 함수. */
export function onEnter(fn: () => void): () => void {
  if (window.__cutsceneEntered) {
    fn();
    return () => {};
  }
  window.addEventListener(ENTER, fn, { once: true });
  return () => window.removeEventListener(ENTER, fn);
}

export const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
