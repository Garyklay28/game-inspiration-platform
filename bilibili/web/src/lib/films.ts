// 자동 영상(自动成片) 공통 타입과 문구. 상태는 supabase/004_films.sql 의 films 표와 같다.
import type { Text } from "./jobs";

export type FilmStatus = "queued" | "running" | "done" | "failed" | "cancelled";
export type Stage = "find" | "voice" | "direct" | "render" | "upload";

/** 작업자가 보내는 결과 (bili_agent/site_film.py produce) */
export type FilmResult = {
  path: string;
  poster: string;
  length: number;
  bytes: number;
  height: number;
  cuts: number;
  cards: number;
  moves: { no: number; s: number; name: string; card: string }[];
  srt: string;
  credits_zh: string;
  sources: { url: string; title: string }[];
  missing: number[]; // 그림을 못 찾아 카드로 채운 镜头
};

export type Film = {
  id: string;
  voice: string;
  status: FilmStatus;
  progress: { stage?: Stage; done?: number; total?: number };
  result: FilmResult | null;
  error: string | null;
  created_at: string;
  expires_at: string | null;
  files_deleted_at: string | null;
};

export const FILM_COLUMNS = "id, voice, status, progress, result, error, created_at, expires_at, files_deleted_at";

export const isMaking = (f: Film | undefined) => f?.status === "queued" || f?.status === "running";

/** 아직 파일이 있는 완성본 */
export const isReady = (f: Film) => f.status === "done" && !f.files_deleted_at && !!f.expires_at && new Date(f.expires_at).getTime() > Date.now();

/** 들어보기 파일은 public/voices/<id>.mp3. 같은 목록이 004_films.sql 의 films_voice_check 에 있다 */
export const VOICES: { id: string; name: Text; note: Text }[] = [
  { id: "m-young", name: { zh: "年轻解说", ko: "젊은 해설" }, note: { zh: "男声 · 清亮，游戏解说", ko: "남성 · 맑은 게임 해설" } },
  { id: "m-steady", name: { zh: "沉稳故事", ko: "차분한 이야기" }, note: { zh: "男声 · 低沉，讲故事", ko: "남성 · 낮은 목소리" } },
  { id: "m-chat", name: { zh: "随意聊天", ko: "편한 수다" }, note: { zh: "男声 · 放松，像聊天", ko: "남성 · 힘을 뺀 말투" } },
  { id: "m-doc", name: { zh: "纪录片旁白", ko: "다큐 내레이션" }, note: { zh: "男声 · 从容清楚", ko: "남성 · 느긋하고 또렷함" } },
  { id: "f-bright", name: { zh: "清亮解说", ko: "밝은 해설" }, note: { zh: "女声 · 有精神", ko: "여성 · 힘 있는 말투" } },
  { id: "f-warm", name: { zh: "温柔知性", ko: "부드러운 설명" }, note: { zh: "女声 · 亲切，语速慢", ko: "여성 · 다정하고 느림" } },
  { id: "f-cool", name: { zh: "冷静悬疑", ko: "서늘한 미스터리" }, note: { zh: "女声 · 偏低，利落", ko: "여성 · 낮고 단정함" } },
  { id: "f-lively", name: { zh: "活泼聊天", ko: "발랄한 수다" }, note: { zh: "女声 · 轻快", ko: "여성 · 경쾌함" } },
];
export const voiceName = (id: string): Text => VOICES.find((v) => v.id === id)?.name ?? { zh: id, ko: id };

export const STAGES: { id: Stage; name: Text }[] = [
  { id: "find", name: { zh: "按分镜找画面，记下出处", ko: "콘티에 맞는 그림 찾기 (출처 기록)" } },
  { id: "voice", name: { zh: "念台词", ko: "대사 읽기" } },
  { id: "direct", name: { zh: "安排卡片和字幕，挑录像片段", ko: "카드·자막 배치, 녹화 장면 고르기" } },
  { id: "render", name: { zh: "导出视频", ko: "영상으로 내보내기" } },
  { id: "upload", name: { zh: "上传成片", ko: "완성본 올리기" } },
];

/** 실패한 영상에 보일 설명 (환불은 DB 가 이미 했다) */
export function filmFailText(error: string | null): Text {
  if (error === "no_pictures")
    return { zh: "没有找到能用的游戏画面，没有做成片，积分已退回。", ko: "쓸 수 있는 게임 화면을 찾지 못해 영상을 만들지 않았습니다. 크레딧은 돌려드렸습니다." };
  if (error === "worker_lost" || error === "worker_stopped")
    return { zh: "制作中途断开了，积分已退回，可以重新开始。", ko: "만드는 도중에 끊겼습니다. 크레딧은 돌려드렸으니 다시 시작할 수 있습니다." };
  return { zh: "这次没有做成，积分已退回，可以重新开始。", ko: "이번에는 완성하지 못했습니다. 크레딧은 돌려드렸으니 다시 시작할 수 있습니다." };
}

const pad = (n: number) => String(n).padStart(2, "0");
/** 상하이 시간의 월·일. 서버와 브라우저가 같은 값을 그린다 */
export function day(iso: string): { m: number; d: number } {
  const t = new Date(new Date(iso).getTime() + 8 * 3600_000);
  return { m: t.getUTCMonth() + 1, d: t.getUTCDate() };
}
export const clock = (s: number) => `${pad(Math.floor(s / 60))}:${pad(Math.floor(s % 60))}`;
