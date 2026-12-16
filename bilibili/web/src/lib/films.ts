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
  music: string;
  style: string;
  status: FilmStatus;
  progress: { stage?: Stage; done?: number; total?: number };
  result: FilmResult | null;
  error: string | null;
  created_at: string;
  expires_at: string | null;
  files_deleted_at: string | null;
};

export const FILM_COLUMNS = "id, voice, music, style, status, progress, result, error, created_at, expires_at, files_deleted_at";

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

/** 배경 음악. 모두 Kevin MacLeod (incompetech.com), CC BY 4.0. 들어보기 파일은 public/music/<id>.mp3 (20초, 소리 크기를 맞춘 것).
 * 같은 목록이 007_film_music.sql 의 films_music_check 와 작업자의 film_page.MUSIC 에 있다. 첫 번째가 기본값 */
export const MUSIC: { id: string; title: string; name: Text; note: Text }[] = [
  { id: "crypto", title: "Crypto", name: { zh: "电子节拍", ko: "전자 비트" }, note: { zh: "默认 · 节奏稳，不抢台词", ko: "기본 · 대사를 가리지 않는 리듬" } },
  { id: "volatile", title: "Volatile Reaction", name: { zh: "热血战斗", ko: "뜨거운 전투" }, note: { zh: "打斗、高燃时刻", ko: "전투, 고조되는 장면" } },
  { id: "heroic", title: "Heroic Age", name: { zh: "史诗剧情", ko: "웅장한 서사" }, note: { zh: "剧情、大场面", ko: "스토리, 큰 장면" } },
  { id: "investigations", title: "Investigations", name: { zh: "悬疑解谜", ko: "미스터리 추리" }, note: { zh: "推理、找线索", ko: "추리, 단서 찾기" } },
  { id: "sneaky", title: "Sneaky Snitch", name: { zh: "搞笑轻松", ko: "유쾌한 장난" }, note: { zh: "整活、轻松攻略", ko: "장난, 가벼운 공략" } },
  { id: "pixelland", title: "Pixelland", name: { zh: "像素复古", ko: "픽셀 레트로" }, note: { zh: "8-bit · 独立游戏、怀旧", ko: "8비트 · 인디 게임, 추억" } },
  { id: "wallpaper", title: "Wallpaper", name: { zh: "放松日常", ko: "편안한 일상" }, note: { zh: "休闲、种田、日常", ko: "힐링, 생활, 일상" } },
  { id: "darkest", title: "Darkest Child", name: { zh: "恐怖紧张", ko: "공포·긴장" }, note: { zh: "恐怖、生存", ko: "공포, 생존" } },
];
export const musicName = (id: string | undefined): Text => MUSIC.find((m) => m.id === id)?.name ?? MUSIC[0].name;

/** 화면 스타일 (2026-12-16 사용자). 카드의 내용과 자리는 같고 겉모습만 다르다. 미리 보기는 public/styles/<id>.jpg (首页 样片 같은 장면).
 * 같은 목록이 015_film_style.sql 의 films_style_check 와 작업자의 film_page.STYLES 에 있다. 첫 번째가 기본값 */
export const STYLES: { id: string; name: Text; note: Text }[] = [
  { id: "neon", name: { zh: "B站霓虹", ko: "빌리빌리 네온" }, note: { zh: "默认 · 深色发光卡片", ko: "기본 · 어두운 배경에 빛나는 카드" } },
  { id: "clean", name: { zh: "干净资讯", ko: "깔끔한 정보" }, note: { zh: "浅色卡片 · 攻略、资讯", ko: "밝은 카드 · 공략, 소식" } },
  { id: "variety", name: { zh: "综艺花字", ko: "예능 자막" }, note: { zh: "描边大字 · 整活、搞笑", ko: "테두리 두른 큰 글씨 · 장난, 웃긴 영상" } },
];
export const styleName = (id: string | undefined): Text => STYLES.find((s) => s.id === id)?.name ?? STYLES[0].name;
/** 버전 이름: 목소리 · 음악 · 스타일 */
export const versionName = (f: Pick<Film, "voice" | "music" | "style">): Text => {
  const v = voiceName(f.voice), m = musicName(f.music), s = styleName(f.style);
  return { zh: `${v.zh} · ${m.zh} · ${s.zh}`, ko: `${v.ko} · ${m.ko} · ${s.ko}` };
};

export const STAGES: { id: Stage; name: Text }[] = [
  { id: "find", name: { zh: "按分镜找画面，记下出处", ko: "콘티에 맞는 이미지 찾기 (출처 기록)" } },
  { id: "voice", name: { zh: "念台词", ko: "대사 읽기" } },
  { id: "direct", name: { zh: "安排信息卡和字幕，挑录像片段", ko: "정보 카드·자막 배치, 녹화 장면 고르기" } },
  { id: "render", name: { zh: "导出视频", ko: "영상으로 내보내기" } },
  { id: "upload", name: { zh: "上传成片", ko: "완성본 업로드" } },
];

/** 실패한 영상에 보일 설명 (환불은 DB 가 이미 했다) */
export function filmFailText(error: string | null): Text {
  if (error === "no_pictures")
    return { zh: "没有找到能用的游戏画面，没有做成片，积分已退回。", ko: "쓸 수 있는 게임 화면을 찾지 못해 영상을 만들지 않았습니다. 크레딧은 돌려드렸습니다." };
  if (error === "admin_stopped") return { zh: "管理员停止了这次制作，积分已退回。", ko: "관리자가 이번 제작을 멈췄습니다. 크레딧은 돌려드렸습니다." };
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
