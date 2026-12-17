import { createHash } from "node:crypto";
import { getServerSupabase } from "./supabase";

// 12/17: 신청한 게임의 "지금 인기 쇼츠"를 YouTube Data API v3 로 받아 숫자로 요약한다.
// 요약은 저장소(yt-recordings/trend/<게임 해시>.json)에 두고, 자동 제작 워커(auto/worker.py)가
// 기획안을 쓸 때 읽는다. 다른 사람 영상의 화면·음성은 가져오지 않고, 길이·제목 형식 같은 숫자만 쓴다.
// 편집 템포·자막 모양·음악 분위기는 이 API 로 알 수 없어 여기에 없다(config/style_trend.json 이 맡는다).

const BUCKET = "yt-recordings";
const DAYS = 14;
const FRESH_MS = 12 * 3600 * 1000;

export type GameTrend = {
  game: string;
  query: string;
  fetched_at: string;
  days: number;
  source: string;
  count: number;
  duration: { median: number; p25: number; p75: number };
  views: { median: number; max: number };
  like_rate_median: number; // 좋아요 ÷ 조회수, %
  title: { median_len: number; with_number_pct: number; with_question_pct: number; with_hashtag_pct: number };
  tags: string[];
  top: { title: string; url: string; views: number; seconds: number }[];
};

// 워커와 같은 방식으로 만든다: 앞뒤 공백을 떼고 공백을 하나로 줄인 게임 이름의 sha1.
export const trendPath = (game: string) =>
  `trend/${createHash("sha1").update(game.trim().split(/\s+/).join(" "), "utf8").digest("hex")}.json`;

const seconds = (iso: string) => {
  const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso || "");
  return m ? Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) : 0;
};
const quantile = (xs: number[], q: number) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const pos = (s.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return s[lo] + (s[hi] - s[lo]) * (pos - lo);
};
const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0);

type ApiVideo = {
  id?: string;
  snippet?: { title?: string; tags?: string[] };
  contentDetails?: { duration?: string };
  statistics?: { viewCount?: string; likeCount?: string };
};

async function fetchTrend(game: string): Promise<GameTrend | null> {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) return null;
  const base = process.env.YOUTUBE_API_BASE || "https://www.googleapis.com";
  const query = `${game.replace(/[()]/g, " ").replace(/\s+/g, " ").trim()} 쇼츠`;
  const after = new Date(Date.now() - DAYS * 86400 * 1000).toISOString();
  const search = await fetch(
    `${base}/youtube/v3/search?part=id&type=video&videoDuration=short&order=viewCount&regionCode=KR&relevanceLanguage=ko&maxResults=25` +
      `&publishedAfter=${encodeURIComponent(after)}&q=${encodeURIComponent(query)}&key=${key}`,
    { signal: AbortSignal.timeout(5000) },
  );
  if (!search.ok) return null;
  const ids = (((await search.json()) as { items?: { id?: { videoId?: string } }[] }).items ?? [])
    .map((i) => i.id?.videoId)
    .filter((v): v is string => !!v);
  if (!ids.length) return null;
  const detail = await fetch(`${base}/youtube/v3/videos?part=snippet,contentDetails,statistics&id=${ids.join(",")}&key=${key}`, {
    signal: AbortSignal.timeout(5000),
  });
  if (!detail.ok) return null;
  const videos = (((await detail.json()) as { items?: ApiVideo[] }).items ?? [])
    .map((v) => ({
      id: v.id ?? "",
      title: v.snippet?.title ?? "",
      tags: v.snippet?.tags ?? [],
      seconds: seconds(v.contentDetails?.duration ?? ""),
      views: Number(v.statistics?.viewCount ?? 0) || 0,
      likes: Number(v.statistics?.likeCount ?? 0) || 0,
    }))
    .filter((v) => v.id && v.seconds > 0 && v.seconds <= 180) // 쇼츠 길이(3분 이하)만
    .sort((a, b) => b.views - a.views);
  if (!videos.length) return null;

  const n = videos.length;
  const tagCount = new Map<string, number>();
  for (const v of videos) {
    const fromTitle = (v.title.match(/#[^\s#]+/g) ?? []).map((t) => t.slice(1));
    for (const t of new Set([...v.tags, ...fromTitle].map((t) => t.trim().toLowerCase()).filter(Boolean))) {
      tagCount.set(t, (tagCount.get(t) ?? 0) + 1);
    }
  }
  const bare = (t: string) => t.replace(/#[^\s#]+/g, "").trim();
  return {
    game,
    query,
    fetched_at: new Date().toISOString(),
    days: DAYS,
    source: "YouTube Data API v3",
    count: n,
    duration: {
      median: Math.round(quantile(videos.map((v) => v.seconds), 0.5)),
      p25: Math.round(quantile(videos.map((v) => v.seconds), 0.25)),
      p75: Math.round(quantile(videos.map((v) => v.seconds), 0.75)),
    },
    views: { median: Math.round(quantile(videos.map((v) => v.views), 0.5)), max: videos[0].views },
    like_rate_median: Math.round(quantile(videos.filter((v) => v.views > 0).map((v) => (v.likes / v.views) * 100), 0.5) * 10) / 10,
    title: {
      median_len: Math.round(quantile(videos.map((v) => bare(v.title).length), 0.5)),
      with_number_pct: pct(videos.filter((v) => /\d/.test(bare(v.title))).length, n),
      with_question_pct: pct(videos.filter((v) => /[?？]/.test(v.title)).length, n),
      with_hashtag_pct: pct(videos.filter((v) => /#[^\s#]+/.test(v.title)).length, n),
    },
    tags: [...tagCount.entries()]
      .filter(([, c]) => c >= 2)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([t]) => t),
    top: videos.slice(0, 5).map((v) => ({ title: v.title.slice(0, 100), url: `https://www.youtube.com/shorts/${v.id}`, views: v.views, seconds: v.seconds })),
  };
}

/** 신청을 받을 때 부른다. 12시간 안에 받은 요약이 있으면 그대로 두고, 없으면 새로 받아 저장한다. 실패해도 신청은 계속된다. */
export async function ensureGameTrend(game: string): Promise<void> {
  try {
    const sb = getServerSupabase();
    if (!sb || !game.trim()) return;
    const path = trendPath(game);
    const old = await sb.storage.from(BUCKET).download(path);
    if (old.data) {
      const at = Date.parse(String((JSON.parse(await old.data.text()) as { fetched_at?: string }).fetched_at ?? ""));
      if (Number.isFinite(at) && Date.now() - at < FRESH_MS) return;
    }
    const trend = await fetchTrend(game);
    if (!trend) return;
    await sb.storage.from(BUCKET).upload(path, Buffer.from(JSON.stringify(trend)), { contentType: "application/json", upsert: true });
  } catch {
    // 트렌드는 참고 자료라, 받지 못해도 신청과 제작은 그대로 진행한다.
  }
}
