import raw from "@/data/trends.json";

// bilibili/scripts/export_web_trends.py 가 만든 오늘의 데이터 (LLM 없이 1~4단계만 실행한 결과).
// B站 Supabase 가 생기면 topic_scores·videos 표에서 읽도록 이 파일만 바꾼다.

export type Components = { demand: number; outlier: number; freshness: number; competition: number };

export type Video = {
  bvid: string;
  title: string;
  author: string | null;
  view: number | null;
  like: number | null;
  coin: number | null;
  favorite: number | null;
  reply: number | null;
  danmaku: number | null;
  duration_sec: number | null;
  published_at: string | null;
};

export type Game = {
  id: string;
  zh: string;
  ko: string;
  en: string | null;
  score: number;
  components: Components;
  videos_in_pool: number;
  engagement_multiple: number | null;
  top_videos: Video[];
};

export type Keyword = {
  keyword: string;
  show_name?: string;
  heat_score?: number;
  rank: number;
  aside_is_game?: boolean;
  game_ids: string[]; // 게임 이름 사전으로 찾은 게임
};

export type Trends = {
  generated_at: string;
  source: string | null;
  source_file: string | null;
  videos_collected: number;
  videos_matched: number;
  games: Game[];
  keywords: Keyword[];
};

export const trends = raw as Trends;

/** 데이터 날짜: Aside 파일 이름(bilibili_YYYY-MM-DD.json)이 있으면 그 날짜, 없으면 만든 날짜 */
export function dataDate(t: Trends = trends): string {
  const m = t.source_file?.match(/\d{4}-\d{2}-\d{2}/);
  return m ? m[0] : t.generated_at.slice(0, 10);
}

export const isGameKeyword = (k: Keyword) => Boolean(k.aside_is_game || k.game_ids.length);

/** 오늘 조회수가 가장 높은 게임 영상 (게임별 상위 영상을 모아 중복 제거) */
export function hotVideos(n: number, t: Trends = trends): (Video & { game: Game })[] {
  const seen = new Set<string>();
  const out: (Video & { game: Game })[] = [];
  for (const g of t.games) for (const v of g.top_videos) if (!seen.has(v.bvid)) { seen.add(v.bvid); out.push({ ...v, game: g }); }
  return out.sort((a, b) => (b.view ?? 0) - (a.view ?? 0)).slice(0, n);
}
