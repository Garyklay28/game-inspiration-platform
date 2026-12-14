import raw from "@/data/trends.json";
import { SUPABASE_KEY, SUPABASE_URL, hasSupabase } from "./supabase/env";

// 매일 아침 작업자(Mac)가 크롤러의 새 데이터로 계산해 trend_snapshots 표에 올린다 (supabase/005_trends.sql, LLM 없음).
// @/data/trends.json 은 DB 를 읽지 못할 때만 쓰는 예비 데이터다.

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

const spare = raw as Trends;

// 홈·트렌드 페이지는 revalidate = 600 (10분에 한 번 다시 그림). 방문마다 DB 를 부르지 않는다.
// 머리글에 10분 단위 숫자를 붙이는 이유: 붙이지 않으면 페이지를 다시 그릴 때 fetch 캐시의 지난 데이터를 먼저 써서 한 바퀴 늦는다.
const slot = () => Math.floor(Date.now() / 600_000);

/** 가장 최근 날짜의 트렌드. DB 가 비었거나 멈췄거나 느려도 페이지는 예비 데이터로 열린다 */
export async function getTrends(): Promise<Trends> {
  if (!hasSupabase) return spare;
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/trend_snapshots?select=data&order=day.desc&limit=1`, {
      headers: { apikey: SUPABASE_KEY, "x-slot": String(slot()) },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const t = ((await res.json()) as { data: Trends }[])[0]?.data;
    if (!t?.games?.length || !t.keywords || !t.generated_at) return spare;
    return dataDate(t) >= dataDate(spare) ? t : spare;
  } catch (e) {
    console.warn("trend_snapshots 를 읽지 못해 예비 데이터를 씁니다:", e instanceof Error ? e.message : e);
    return spare;
  }
}

/** 데이터 날짜: Aside 파일 이름(bilibili_YYYY-MM-DD.json)이 있으면 그 날짜, 없으면 만든 날짜 */
export function dataDate(t: Trends): string {
  const m = t.source_file?.match(/\d{4}-\d{2}-\d{2}/);
  return m ? m[0] : t.generated_at.slice(0, 10);
}

export const isGameKeyword = (k: Keyword) => Boolean(k.aside_is_game || k.game_ids.length);

/** 오늘 조회수가 가장 높은 게임 영상 (게임별 상위 영상을 모아 중복 제거) */
export function hotVideos(n: number, t: Trends): (Video & { game: Game })[] {
  const seen = new Set<string>();
  const out: (Video & { game: Game })[] = [];
  for (const g of t.games) for (const v of g.top_videos) if (!seen.has(v.bvid)) { seen.add(v.bvid); out.push({ ...v, game: g }); }
  return out.sort((a, b) => (b.view ?? 0) - (a.view ?? 0)).slice(0, n);
}
