import raw from "@/data/showcase.json";

// bilibili/scripts/export_web_showcase.py 가 과거 실제 실행 결과에서 그대로 뽑은 예시 (지어낸 내용 없음).

export type Segment = { role: string; start: number; end: number; what_zh: string; quote_zh: string };
export type Tip = { topic: string; level: string; tip_zh: string; support: number };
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

export type Showcase = {
  dissect: {
    source_file: string;
    game_zh: string;
    fetched_at: string;
    videos_dissected: number;
    video: {
      bvid: string;
      title: string;
      author: string;
      video_kind: string;
      view: number;
      like: number;
      duration_sec: number;
      engagement_rate_pct: number;
    };
    why_it_works: string[];
    hook: { type: string; start: number; end: number; quote_zh: string; what_zh: string };
    segments: Segment[];
    tips: Tip[];
  };
  storyboard: {
    source_file: string;
    plan_id: string;
    game_zh: string;
    title: string;
    duration_sec: number;
    content_type: string;
    hook: { type: string; line_zh: string };
    shots: Shot[];
  };
};

export const showcase = raw as Showcase;

export const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.round(s % 60)).padStart(2, "0")}`;
