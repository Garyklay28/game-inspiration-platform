/** 콘티의 한 컷 (생성된 기획안의 shots) */
export type Shot = {
  no: number;
  start_sec: number;
  end_sec: number;
  source: string;
  visual_zh: string;
  framing_zh: string;
  line_zh: string;
  screen_text_zh: string;
  audio_zh: string;
};

export const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.round(s % 60)).padStart(2, "0")}`;
