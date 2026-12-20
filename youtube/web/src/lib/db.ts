import { connection } from "next/server";
import { getServerSupabase } from "./supabase";
import { readStore, writeStore } from "./mock-store";
import {
  MOCK_PAYMENT_LOG,
  MOCK_REQUESTS,
  MOCK_USAGE_LOG,
  PRICING_TIERS,
  mockServiceState,
  type PaymentLogEntry,
  type PricingTier,
  type ServiceRequest,
  type UsageLogEntry,
} from "./mock-data";

// 데이터 접근 계층. SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY 환경변수가 설정돼 있으면
// 실제 web/supabase/credit_schema.sql 테이블을 쓰고, 없으면 mock-data.ts로 폴백한다.
// (.env.local 에 키를 넣으면 코드 수정 없이 바로 실 데이터로 전환된다.)
//
// 12/15 버그 수정: 이 프로젝트는 cacheComponents(next.config.ts)가 켜져 있어, 일반
// 함수 호출(mock 배열 읽기 포함)은 "동적"으로 인식되지 않으면 빌드 시점의 정적
// 셸에 그대로 구워질 수 있다 — 그 결과 /api/checkout·/api/requests 로 방금 쓴
// 값이 /admin·/youtube/my 읽기에는 안 보이는 문제가 있었다(결제·신청 직후 Admin에
// 안 보임). 모든 읽기 함수 맨 앞에 connection()을 넣어 요청 시점까지 렌더를
// 미루게 해서 고쳤다. Supabase 연결 시에도 동일하게 적용(실 DB 쿼리도 같은 문제가
// 생길 수 있어서).

export async function getPricingTiers(): Promise<PricingTier[]> {
  await connection();
  const sb = getServerSupabase();
  if (!sb) return PRICING_TIERS;

  const { data, error } = await sb
    .from("pricing_tiers")
    .select("id, name, price_krw, credits")
    .order("price_krw", { ascending: true, nullsFirst: true });

  if (error || !data) return PRICING_TIERS;

  return data.map((row) => ({
    id: row.id as PricingTier["id"],
    name: row.name,
    priceKrw: row.price_krw,
    credits: row.credits,
    perks: PRICING_TIERS.find((t) => t.id === row.id)?.perks ?? [],
  }));
}

export async function getUsageLog(): Promise<UsageLogEntry[]> {
  await connection();
  const sb = getServerSupabase();
  if (!sb) return readStore("usage_log", MOCK_USAGE_LOG);

  const { data, error } = await sb
    .from("credit_usage_log")
    .select("id, action, credits_used, created_at, users(display_name)")
    .order("created_at", { ascending: false })
    .limit(50);

  if (error || !data) return MOCK_USAGE_LOG;

  const actionLabel: Record<string, UsageLogEntry["action"]> = {
    video_edit: "영상 편집",
    thumbnail_gen: "썸네일 생성",
    script_gen: "대본 생성",
  };

  return data.map((row) => {
    const user = Array.isArray(row.users) ? row.users[0] : row.users;
    return {
      id: String(row.id),
      userId: "",
      userName: user?.display_name ?? "알 수 없음",
      action: actionLabel[row.action] ?? "영상 편집",
      creditsUsed: row.credits_used,
      createdAt: row.created_at,
    };
  });
}

export async function getServiceStopped(): Promise<boolean> {
  await connection();
  const sb = getServerSupabase();
  if (!sb) return readStore("service_stopped", mockServiceState).generationStopped;

  const { data, error } = await sb
    .from("service_status")
    .select("generation_stopped")
    .eq("id", 1)
    .single();

  if (error || !data) return mockServiceState.generationStopped;
  return data.generation_stopped;
}

export async function setServiceStopped(stopped: boolean): Promise<boolean> {
  const sb = getServerSupabase();
  if (!sb) {
    writeStore("service_stopped", { generationStopped: stopped });
    return stopped;
  }

  const { error } = await sb
    .from("service_status")
    .update({ generation_stopped: stopped, updated_at: new Date().toISOString() })
    .eq("id", 1);

  if (error) {
    // 쓰기 실패해도 조회는 되게 파일 상태는 같이 맞춰 둔다.
    writeStore("service_stopped", { generationStopped: stopped });
  }
  return stopped;
}

export function isUsingRealDb(): boolean {
  return getServerSupabase() !== null;
}

// 가상(mock) 결제 기록. 12/15: 실제 PG 가맹점 키 발급 전까지 "수익화 검증"을 위해
// 결제 버튼을 누르면 성공한 것으로 치고 기록만 남긴다. provider_ref 를
// VIRTUAL-로 시작하게 해서 실거래와 구분한다 (supabase/credit_schema.sql 참고).
export async function recordVirtualPayment(
  tier: PricingTier,
): Promise<PaymentLogEntry> {
  const entry: PaymentLogEntry = {
    id: `p${Date.now()}`,
    tierId: tier.id,
    tierName: tier.name,
    provider: "google_pay_link", // 12/4 회의 1순위(국제용) 기준 가상 결제
    amountKrw: tier.priceKrw ?? 0,
    creditsGranted: tier.credits,
    providerRef: `VIRTUAL-${Date.now().toString(36).toUpperCase()}`,
    status: "succeeded",
    createdAt: new Date().toISOString(),
  };

  const sb = getServerSupabase();
  if (!sb) {
    const log = readStore("payment_log", MOCK_PAYMENT_LOG);
    log.unshift(entry);
    writeStore("payment_log", log);
    return entry;
  }

  const { error } = await sb.from("payments").insert({
    provider: entry.provider,
    amount_krw: entry.amountKrw,
    credits_granted: entry.creditsGranted,
    provider_ref: entry.providerRef,
    status: entry.status,
  });
  if (error) {
    // 실 DB 쓰기 실패해도 데모가 끊기지 않게 파일에는 남긴다.
    const log = readStore("payment_log", MOCK_PAYMENT_LOG);
    log.unshift(entry);
    writeStore("payment_log", log);
  }
  return entry;
}

// 신청 생성 — 결제 후 "이 게임으로 만들어주세요" 접수. admin_page_requirements.md #4
// (사용자별 생성물 갤러리·다운로드)의 고객 쪽 입구. 실제 생성은 사람이
// yt_pipeline으로 직접 한다 — 여기서는 요청만 큐에 쌓는다.
export async function createRequest(input: {
  email: string;
  game: string;
  note: string;
  creditsReserved: number;
  recordingPath?: string | null;
  wantsRecording?: "yes" | "no" | null;
  imagePaths?: string[] | null;
  wantsReview?: boolean; // 12/17: 기획안을 먼저 확인하고 확정할지(기본), 바로 만들지
}): Promise<ServiceRequest> {
  const entry: ServiceRequest = {
    id: `r${Date.now()}`,
    email: input.email,
    game: input.game,
    note: input.note,
    creditsReserved: input.creditsReserved,
    status: "접수됨",
    videoUrl: null,
    recordingPath: input.recordingPath ?? null,
    wantsRecording: input.wantsRecording ?? null,
    imagePaths: input.imagePaths ?? null,
    autoStatus: null,
    autoError: null,
    editPath: null,
    rerenderEditPath: null,
    createdAt: new Date().toISOString(),
  };

  const sb = getServerSupabase();
  if (!sb) {
    const all = readStore("requests", MOCK_REQUESTS);
    all.unshift(entry);
    writeStore("requests", all);
    return entry;
  }

  const base = {
    email: entry.email,
    game: entry.game,
    note: entry.note,
    credits_reserved: entry.creditsReserved,
    status: entry.status,
    video_url: entry.videoUrl,
    recording_path: entry.recordingPath,
    wants_recording: entry.wantsRecording,
    image_paths: entry.imagePaths,
  };
  let { error } = await sb.from("service_requests").insert({ ...base, wants_review: input.wantsReview !== false });
  // wants_review 열이 아직 없는 DB 에서도 신청이 끊기지 않게 한 번 더 넣는다(그 경우 기획안 확인을 거친다).
  if (error) ({ error } = await sb.from("service_requests").insert(base));
  if (error) {
    // 실 DB 쓰기 실패해도 데모가 끊기지 않게 파일에는 남긴다.
    const all = readStore("requests", MOCK_REQUESTS);
    all.unshift(entry);
    writeStore("requests", all);
  }
  return entry;
}

// 녹화 원본(고객 업로드)·완성 영상(admin 업로드) 공용 스토리지 헬퍼.
// yt-recordings 버킷은 비공개라, video_url/recording_path 컬럼에는 "http"로 시작하지
// 않는 객체 경로를 저장하고, 보여줄 때마다 getSignedVideoUrl로 짧은 수명의 링크를 만든다.
const RECORDINGS_BUCKET = "yt-recordings";

export async function uploadToRecordingsBucket(
  folder: "recordings" | "finals",
  filename: string,
  file: Blob,
): Promise<string | null> {
  const sb = getServerSupabase();
  if (!sb) return null;

  const safeName = filename.replace(/[^\w.\-가-힣]/g, "_");
  const path = `${folder}/${Date.now()}-${safeName}`;
  const buf = Buffer.from(await file.arrayBuffer());

  const { error } = await sb.storage.from(RECORDINGS_BUCKET).upload(path, buf, {
    contentType: file.type || "application/octet-stream",
    upsert: false,
  });
  if (error) return null;
  return path;
}

// 12/15: Vercel 서버리스 함수는 요청 본문이 4.5MB로 제한돼 있어, 녹화 영상처럼 큰
// 파일은 우리 서버를 거치지 않고 브라우저가 Supabase Storage로 직접 올려야 한다.
// 여기서 짧은 시간만 유효한 "서명된 업로드 URL"을 만들어 주면, 브라우저는 그 주소로
// 바로 PUT 요청을 보낸다(우리 서버 코드는 파일 바이트를 거치지 않는다).
export async function createRecordingUploadUrl(
  folder: "recordings" | "finals" | "images" | "audio",
  filename: string,
): Promise<{ path: string; signedUrl: string } | null> {
  const sb = getServerSupabase();
  if (!sb) return null;

  const safeName = filename.replace(/[^\w.\-가-힣]/g, "_");
  const path = `${folder}/${Date.now()}-${safeName}`;

  const { data, error } = await sb.storage.from(RECORDINGS_BUCKET).createSignedUploadUrl(path);
  if (error || !data) return null;
  return { path, signedUrl: data.signedUrl };
}

// 12/17: 큰 녹화본은 저장소가 파일 하나에 50MB 까지만 받아서, 브라우저가 여러 조각으로 나눠 올린다.
// DB 의 recording_path 는 "recordings/<이름>.parts#<조각 수>" 로 적고, 조각은 그 폴더 밑 000, 001, … 에 둔다.
// 워커가 조각을 이어 붙여 쓰고, 편집 화면용으로 가벼운 미리보기(preview.mp4)를 같은 폴더에 만들어 둔다.
const PARTS_BASE = /^recordings\/\d+-[\w.\-가-힣]+\.parts$/;
export const MAX_PARTS = 10;

export function playablePath(recordingPath: string | null): string | null {
  if (!recordingPath) return null;
  const [base, n] = recordingPath.split("#");
  return n && PARTS_BASE.test(base) ? `${base}/preview.mp4` : recordingPath;
}

export async function createPartsBase(filename: string): Promise<string | null> {
  if (!getServerSupabase()) return null;
  const safeName = filename.replace(/[^\w.\-가-힣]/g, "_");
  return `recordings/${Date.now()}-${safeName}.parts`;
}

export async function createPartUploadUrl(base: string, part: number): Promise<{ path: string; signedUrl: string } | null> {
  const sb = getServerSupabase();
  if (!sb || !PARTS_BASE.test(base) || !Number.isInteger(part) || part < 0 || part >= MAX_PARTS) return null;
  const path = `${base}/${String(part).padStart(3, "0")}`;
  const { data, error } = await sb.storage.from(RECORDINGS_BUCKET).createSignedUploadUrl(path);
  if (error || !data) return null;
  return { path, signedUrl: data.signedUrl };
}

export async function getSignedVideoUrl(
  pathOrUrl: string | null,
  ttlSeconds = 3600,
): Promise<string | null> {
  if (!pathOrUrl) return null;
  if (/^https?:\/\//.test(pathOrUrl)) return pathOrUrl; // 외부 링크는 그대로

  const sb = getServerSupabase();
  if (!sb) return null;

  const { data, error } = await sb.storage
    .from(RECORDINGS_BUCKET)
    .createSignedUrl(pathOrUrl, ttlSeconds);
  if (error || !data) return null;
  return data.signedUrl;
}

// email을 주면 그 사람(비로그인 — 결제/신청 때 적은 이메일 기준) 신청만, 안 주면 전체
// (Admin용)를 최근순으로 돌려준다.
export async function getRequests(email?: string): Promise<ServiceRequest[]> {
  await connection();
  const sb = getServerSupabase();
  if (!sb) {
    const all = readStore("requests", MOCK_REQUESTS);
    return email ? all.filter((r) => r.email === email) : all;
  }

  let query = sb
    .from("service_requests")
    .select(
      "id, email, game, note, credits_reserved, status, video_url, recording_path, wants_recording, image_paths, auto_status, auto_error, edit_path, rerender_edit_path, created_at",
    )
    .order("created_at", { ascending: false })
    .limit(100);
  if (email) query = query.eq("email", email);

  const { data, error } = await query;
  if (error || !data) {
    const all = readStore("requests", MOCK_REQUESTS);
    return email ? all.filter((r) => r.email === email) : all;
  }

  return data.map((row) => ({
    id: String(row.id),
    email: row.email,
    game: row.game,
    note: row.note ?? "",
    creditsReserved: row.credits_reserved,
    status: row.status,
    videoUrl: row.video_url,
    recordingPath: row.recording_path ?? null,
    wantsRecording: row.wants_recording ?? null,
    imagePaths: row.image_paths ?? null,
    autoStatus: row.auto_status ?? null,
    autoError: row.auto_error ?? null,
    editPath: row.edit_path ?? null,
    rerenderEditPath: row.rerender_edit_path ?? null,
    createdAt: row.created_at,
  }));
}

// Admin에서 상태·완성 영상 링크를 갱신한다 (최종본 공개 여부는 사람이 정한다 —
// AGENTS.md "사람이 정할 것"). mock 모드에서는 파일 저장소를 바로 고친다.
export async function updateRequest(
  id: string,
  patch: { status?: ServiceRequest["status"]; videoUrl?: string | null },
): Promise<void> {
  const sb = getServerSupabase();
  if (!sb) {
    const all = readStore("requests", MOCK_REQUESTS);
    const r = all.find((x) => x.id === id);
    if (r) {
      if (patch.status) r.status = patch.status;
      if (patch.videoUrl !== undefined) r.videoUrl = patch.videoUrl;
      writeStore("requests", all);
    }
    return;
  }

  const update: Record<string, unknown> = {};
  if (patch.status) update.status = patch.status;
  if (patch.videoUrl !== undefined) update.video_url = patch.videoUrl;

  const { error } = await sb.from("service_requests").update(update).eq("id", id);
  if (error) {
    const all = readStore("requests", MOCK_REQUESTS);
    const r = all.find((x) => x.id === id);
    if (r) {
      if (patch.status) r.status = patch.status;
      if (patch.videoUrl !== undefined) r.videoUrl = patch.videoUrl;
      writeStore("requests", all);
    }
  }
}

export async function getPaymentLog(): Promise<PaymentLogEntry[]> {
  await connection();
  const sb = getServerSupabase();
  if (!sb) return readStore("payment_log", MOCK_PAYMENT_LOG);

  const { data, error } = await sb
    .from("payments")
    .select("id, provider, amount_krw, credits_granted, provider_ref, status, created_at")
    .order("created_at", { ascending: false })
    .limit(50);

  if (error || !data) return readStore("payment_log", MOCK_PAYMENT_LOG);

  return data.map((row) => ({
    id: String(row.id),
    tierId: "plus", // 실 DB 스키마에 tier_id 컬럼이 없어 표시용 기본값(추후 스키마 보강)
    tierName: "-",
    provider: row.provider,
    amountKrw: row.amount_krw,
    creditsGranted: row.credits_granted,
    providerRef: row.provider_ref ?? "",
    status: row.status,
    createdAt: row.created_at,
  }));
}

// ───────── 편집 화면(/youtube/edit) ─────────
// 워커가 저장한 edit.json 을 읽고, 고객이 고친 edit.json 을 저장해 다시 렌더를 요청한다.

export type EditSegment = {
  in: number; // 원본 영상에서의 시작(초)
  out: number; // 원본 영상에서의 끝(초)
  crop_x: number; // 세로로 자를 때 가로 위치 0~1
  caption: string;
  speed: number; // 재생 속도 배수 (1 = 원래 속도)
  gain_db: number; // 소리 크기 조절 (0 = 원래 크기, -60 이하는 음소거)
  // 12/17: 컷별 색 보정. 1 = 원래 값. 미리보기(CSS filter)와 워커(ffmpeg)가 같은 식을 쓴다.
  bright: number; // 밝기 0.5~1.5
  contrast: number; // 대비 0.5~1.5
  sat: number; // 채도 0~2
  sfx?: string; // 12/20: 이 컷이 시작할 때 얹을 효과음 id (lib/sfx.ts). 없으면 효과음 없음
};

// 12/16: 워커가 컷 목록과 함께 쓰는 기획안. 12/16 이전에 만든 영상에는 없다(null).
export type Brief = {
  concept: string;
  audience: string;
  hooks: string[];
  titles: string[];
  thumbnail: string;
  checks: string[];
  flow: { role: string; why: string; caption: string; seconds: number }[];
  // 12/17: 인기 쇼츠 데이터를 근거로 한 추천(길이, 제목 형식, 컷 구성, 소리). 데이터가 없으면 비어 있다.
  trend: { length: string; title: string; edit: string; sound: string };
  // 12/21: 올릴 때 쓸 글(유튜브 설명, 해시태그, 인스타 캡션). 예전 영상에는 비어 있다.
  post: { description: string; hashtags: string[]; caption: string };
};

// 12/17: 기획안의 근거가 된 인기 쇼츠 요약. 워커가 edit JSON 의 trend 에 넣는다(lib/game-trend.ts 와 같은 값).
export type PlanTrend = {
  days: number;
  count: number;
  fetchedAt: string;
  duration: { median: number; p25: number; p75: number };
  title: { medianLen: number; numberPct: number; questionPct: number; hashtagPct: number };
  tags: string[];
  top: { title: string; url: string; views: number; seconds: number }[];
  style: { videos: number; cutSec: number; caption: string; music: string; collectedAt: string } | null;
};

function readTrend(raw: unknown): PlanTrend | null {
  if (!raw || typeof raw !== "object") return null;
  const t = raw as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
  const obj = (v: unknown) => ((v && typeof v === "object" ? v : {}) as Record<string, unknown>);
  const d = obj(t.duration);
  const ti = obj(t.title);
  if (num(t.count) < 5 || !num(d.median)) return null;
  const st = t.style && typeof t.style === "object" ? obj(t.style) : null;
  return {
    days: num(t.days),
    count: num(t.count),
    fetchedAt: String(t.fetched_at ?? "").slice(0, 10),
    duration: { median: num(d.median), p25: num(d.p25), p75: num(d.p75) },
    title: { medianLen: num(ti.median_len), numberPct: num(ti.with_number_pct), questionPct: num(ti.with_question_pct), hashtagPct: num(ti.with_hashtag_pct) },
    tags: (Array.isArray(t.tags) ? t.tags : []).slice(0, 8).map((x) => String(x).slice(0, 30)),
    top: (Array.isArray(t.top) ? t.top : [])
      .slice(0, 3)
      .map((x) => obj(x))
      .filter((x) => /^https:\/\/www\.youtube\.com\/shorts\/[\w-]{6,20}$/.test(String(x.url ?? "")))
      .map((x) => ({ title: String(x.title ?? "").slice(0, 100), url: String(x.url), views: num(x.views), seconds: num(x.seconds) })),
    style: st && num(st.videos) > 0
      ? { videos: num(st.videos), cutSec: num(st.cut_sec), caption: String(st.caption ?? "").slice(0, 80), music: String(st.music ?? "").slice(0, 80), collectedAt: String(st.collected_at ?? "").slice(0, 10) }
      : null,
  };
}

// 12/17: 기획안에서 고르는 화면 형식·자막 스타일·배경 음악 분위기. 워커(worker.py)의 값과 같아야 한다.
export const FORMATS = ["crop", "bar_black", "bar_white", "blur"] as const;
export const CAPTION_STYLES = ["outline", "yellow", "box"] as const;
export type PlanFormat = (typeof FORMATS)[number];
export type PlanCaptionStyle = (typeof CAPTION_STYLES)[number];
// 12/17: music_path 는 고객이 직접 올린 음악 파일(audio/…). "쓸 권리가 있다"고 확인(music_ok)했을 때만 영상에 넣는다.
// 12/20: voice 는 내레이션(TTS)에 쓸 일레븐랩스 목소리. 고르지 않으면 내레이션 없이 만든다.
export type PlanVoice = { id: string; owner: string; name: string };
// 12/21: track 은 공개 음악 검색(Openverse)에서 고른 곡. 워커가 id 로 다시 확인해 받아 넣는다. 직접 올린 파일이 있으면 그쪽을 쓴다.
export type PlanTrack = { id: string; title: string; creator: string; license: string; version: string; license_url: string; page: string };
export type PlanChoice = { format: PlanFormat; caption_style: PlanCaptionStyle; bgm: string; music_path?: string; music_ok?: boolean; voice?: PlanVoice; track?: PlanTrack };
const TRACK_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
function readTrack(raw: unknown): PlanTrack | null {
  const t = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  if (typeof t.id !== "string" || !TRACK_ID.test(t.id) || !["cc0", "pdm", "by"].includes(String(t.license))) return null;
  const txt = (v: unknown, n: number) => String(v ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n);
  const url = (v: unknown, n: number) => (typeof v === "string" && v.startsWith("https://") && v.length <= n ? v : "");
  return { id: t.id, title: txt(t.title, 100), creator: txt(t.creator, 80), license: String(t.license), version: txt(t.version, 8), license_url: url(t.license_url, 200), page: url(t.page, 300) };
}
/** 올릴 글에 붙이는 음악 출처 한 줄. CC BY 는 이 표기가 이용 조건이다. */
export function trackCredit(t: PlanTrack): string {
  const lic = t.license === "cc0" ? "CC0 1.0" : t.license === "pdm" ? "Public Domain" : `CC BY ${t.version}`.trim();
  return `Music: "${t.title}" by ${t.creator} (${lic})${t.page ? " " + t.page : ""}`;
}
const VOICE_ID = /^[A-Za-z0-9]{10,40}$/;
const VOICE_OWNER = /^[A-Za-z0-9]{16,80}$/;
function readVoice(raw: unknown): PlanVoice | null {
  const v = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  if (typeof v.id !== "string" || !VOICE_ID.test(v.id) || typeof v.owner !== "string" || !VOICE_OWNER.test(v.owner)) return null;
  return { id: v.id, owner: v.owner, name: String(v.name ?? "").replace(/[\u0000-\u001f]/g, " ").slice(0, 60) };
}
const MUSIC_PATH = /^audio\/\d+-[\w.\-가-힣]+\.(mp3|m4a|wav|aac|ogg)$/i;
export type PlanOptions = {
  format: { pick: PlanFormat; why: string };
  caption_style: { pick: PlanCaptionStyle; why: string };
  bgm: { mood: string; why: string }[];
};

function readChoice(raw: unknown): PlanChoice {
  const c = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const music = typeof c.music_path === "string" && MUSIC_PATH.test(c.music_path) && c.music_ok === true ? c.music_path : "";
  const voice = readVoice(c.voice);
  const track = readTrack(c.track);
  return {
    format: FORMATS.includes(c.format as PlanFormat) ? (c.format as PlanFormat) : "crop",
    caption_style: CAPTION_STYLES.includes(c.caption_style as PlanCaptionStyle) ? (c.caption_style as PlanCaptionStyle) : "outline",
    bgm: typeof c.bgm === "string" ? c.bgm.slice(0, 120) : "",
    ...(music ? { music_path: music, music_ok: true } : {}),
    ...(voice ? { voice } : {}),
    ...(track ? { track } : {}),
  };
}

function readOptions(raw: unknown): PlanOptions | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, Record<string, unknown> | unknown>;
  const one = (v: unknown) => ((v && typeof v === "object" ? v : {}) as Record<string, unknown>);
  const picked = readChoice({ format: one(o.format).pick, caption_style: one(o.caption_style).pick });
  return {
    format: { pick: picked.format, why: String(one(o.format).why ?? "").slice(0, 160) },
    caption_style: { pick: picked.caption_style, why: String(one(o.caption_style).why ?? "").slice(0, 160) },
    bgm: (Array.isArray(o.bgm) ? o.bgm : [])
      .map((b) => ({ mood: String(one(b).mood ?? "").slice(0, 100), why: String(one(b).why ?? "").slice(0, 160) }))
      .filter((b) => b.mood)
      .slice(0, 3),
  };
}

export type EditDoc = {
  kind: "video" | "images";
  title: string;
  timeline: EditSegment[];
  options: PlanOptions | null; // 12/17 이전 영상에는 없다
  choice: PlanChoice;
  brief: Brief | null;
  trend: PlanTrend | null; // 12/17: 기획안의 근거가 된 인기 쇼츠 요약. 없을 수 있다
  captions: string[]; // 기획안이 없는 예전 영상에서 컷 자막만이라도 보여 주기 위한 값
  costKrw: number | null;
};

function readBrief(raw: unknown): Brief | null {
  if (!raw || typeof raw !== "object") return null;
  const b = raw as Record<string, unknown>;
  const str = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : "");
  const list = (v: unknown, n: number) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").map((x) => x.slice(0, n)).slice(0, 6) : []);
  const flow = Array.isArray(b.flow)
    ? b.flow.slice(0, 40).map((f) => {
        const o = (f ?? {}) as Record<string, unknown>;
        return { role: str(o.role, 10), why: str(o.why, 200), caption: str(o.caption, 100), seconds: typeof o.seconds === "number" ? o.seconds : 0 };
      })
    : [];
  const tr = (b.trend && typeof b.trend === "object" ? b.trend : {}) as Record<string, unknown>;
  const trend = { length: str(tr.length, 240), title: str(tr.title, 240), edit: str(tr.edit, 240), sound: str(tr.sound, 240) };
  const po = (b.post && typeof b.post === "object" ? b.post : {}) as Record<string, unknown>;
  const post = {
    description: str(po.description, 500),
    hashtags: (Array.isArray(po.hashtags) ? po.hashtags : []).filter((x): x is string => typeof x === "string").map((x) => x.replace(/[#\s]/g, "").slice(0, 30)).filter(Boolean).slice(0, 10),
    caption: str(po.caption, 400),
  };
  return { concept: str(b.concept, 300), audience: str(b.audience, 300), hooks: list(b.hooks, 120), titles: list(b.titles, 100), thumbnail: str(b.thumbnail, 300), checks: list(b.checks, 200), flow, trend, post };
}

const clamp = (v: unknown, lo: number, hi: number, fallback: number) => {
  const n = typeof v === "number" && Number.isFinite(v) ? v : fallback;
  return Math.min(hi, Math.max(lo, n));
};

// 브라우저에서 온 값은 믿지 않고 여기서 범위를 다시 맞춘다 (워커도 한 번 더 한다).
export function sanitizeTimeline(raw: unknown): EditSegment[] {
  if (!Array.isArray(raw)) return [];
  const out: EditSegment[] = [];
  for (const item of raw.slice(0, 40)) {
    if (!item || typeof item !== "object") continue;
    const s = item as Record<string, unknown>;
    const a = clamp(s.in, 0, 36000, 0);
    const b = clamp(s.out, 0, 36000, 0);
    if (b - a < 0.3) continue;
    out.push({
      in: Math.round(a * 100) / 100,
      out: Math.round(b * 100) / 100,
      crop_x: clamp(s.crop_x, 0, 1, 0.5),
      caption: String(s.caption ?? "").slice(0, 80),
      speed: clamp(s.speed, 0.25, 4, 1),
      gain_db: clamp(s.gain_db, -60, 12, 0),
      bright: clamp(s.bright, 0.5, 1.5, 1),
      contrast: clamp(s.contrast, 0.5, 1.5, 1),
      sat: clamp(s.sat, 0, 2, 1),
      ...(typeof s.sfx === "string" && /^[a-z0-9_]{2,20}$/.test(s.sfx) ? { sfx: s.sfx } : {}),
    });
  }
  return out;
}

export async function readEditDoc(path: string | null): Promise<EditDoc | null> {
  if (!path) return null;
  const sb = getServerSupabase();
  if (!sb) return null;
  const { data, error } = await sb.storage.from(RECORDINGS_BUCKET).download(path);
  if (error || !data) return null;
  try {
    const json = JSON.parse(await data.text()) as Record<string, unknown>;
    return {
      kind: json.kind === "images" ? "images" : "video",
      title: String(json.title ?? ""),
      timeline: sanitizeTimeline(json.timeline),
      options: readOptions(json.options),
      choice: readChoice(json.choice),
      brief: readBrief(json.brief),
      trend: readTrend(json.trend),
      captions: (Array.isArray(json.timeline) ? json.timeline : Array.isArray(json.slides) ? json.slides : [])
        .slice(0, 40)
        .map((x) => String((x as Record<string, unknown>)?.caption ?? "").replace(/\n/g, " ")),
      costKrw: typeof json.cost_krw === "number" ? json.cost_krw : null,
    };
  } catch {
    return null;
  }
}

// 편집 화면에서 내보낸 뒤에는 edit_path 가 고객의 편집본(edits/user-…)을 가리키는데, 거기에는 기획안이 없다.
// 그럴 때 자동 제작이 처음 쓴 파일(edits/auto-<신청 번호>-…)에서 기획안을 찾아 온다.
export async function readOriginalBrief(requestId: string): Promise<Brief | null> {
  const sb = getServerSupabase();
  if (!sb || !/^\d+$/.test(requestId)) return null;
  const prefix = `auto-${requestId}-`;
  const { data: files } = await sb.storage.from(RECORDINGS_BUCKET).list("edits", { search: prefix, limit: 20 });
  const name = (files ?? [])
    .map((f) => f.name)
    .filter((n) => n.startsWith(prefix) && n.endsWith(".json"))
    .sort()
    .pop();
  if (!name) return null;
  const { data } = await sb.storage.from(RECORDINGS_BUCKET).download(`edits/${name}`);
  if (!data) return null;
  try {
    return readBrief((JSON.parse(await data.text()) as Record<string, unknown>).brief);
  } catch {
    return null;
  }
}

// 고객이 고친 편집본을 저장하고 다시 렌더를 요청한다. 신청의 이메일이 맞을 때만.
export async function requestRerender(
  id: string,
  email: string,
  timeline: EditSegment[],
  title: string,
  newChoice?: unknown, // 편집 화면에서 바꾼 화면 형식·자막 스타일
): Promise<"ok" | "not_found" | "busy" | "failed"> {
  const sb = getServerSupabase();
  if (!sb) return "failed";

  const { data: row, error } = await sb
    .from("service_requests")
    .select("id, email, recording_path, rerender_edit_path, edit_path")
    .eq("id", id)
    .eq("email", email)
    .maybeSingle();
  if (error || !row || !row.recording_path) return "not_found";
  if (row.rerender_edit_path) return "busy";

  const path = `edits/user-${row.id}-${Date.now()}.json`;
  // 기획안에서 고른 화면 형식·자막 스타일이 편집해서 내보낼 때도 그대로 가도록 옮겨 적는다.
  const saved = (await readEditDoc(row.edit_path))?.choice ?? readChoice(null);
  // 편집 화면은 형식·자막 모양만 보내므로, 기획안에서 고른 음악과 내레이션 목소리는 저장된 값을 이어 쓴다.
  const choice = newChoice
    ? { ...saved, ...readChoice(newChoice), bgm: saved.bgm, ...(saved.music_path ? { music_path: saved.music_path, music_ok: true } : {}), ...(saved.voice ? { voice: saved.voice } : {}), ...(saved.track ? { track: saved.track } : {}) }
    : saved;
  const body = JSON.stringify({ request_id: row.id, kind: "video", source: row.recording_path, title, timeline, choice }, null, 2);
  const up = await sb.storage
    .from(RECORDINGS_BUCKET)
    .upload(path, Buffer.from(body, "utf-8"), { contentType: "application/json", upsert: false });
  if (up.error) return "failed";

  const upd = await sb.from("service_requests").update({ rerender_edit_path: path }).eq("id", row.id);
  return upd.error ? "failed" : "ok";
}

// 12/17: 고객이 기획안을 확인하고(필요하면 고치고) 확정한다. 기획안 파일을 읽어 고친 값만 덮어 쓴 새 파일을
// 저장하고, 워커가 그 파일대로 영상을 만들게 표시한다. 신청의 이메일이 맞고 '기획안 확인 대기' 상태일 때만.
export type PlanPatch = {
  title: string;
  keep: boolean[]; // 컷(슬라이드)마다 쓸지
  captions: string[]; // 컷(슬라이드)마다 자막
  sfx?: string[]; // 12/20: 컷(슬라이드)마다 효과음 id. 빈 문자열이면 없음
  choice: PlanChoice;
};

export async function confirmPlan(id: string, email: string, patch: PlanPatch): Promise<"ok" | "not_found" | "not_ready" | "empty" | "failed"> {
  const sb = getServerSupabase();
  if (!sb) return "failed";
  const { data: row, error } = await sb
    .from("service_requests")
    .select("id, email, edit_path, auto_status")
    .eq("id", id)
    .eq("email", email)
    .maybeSingle();
  if (error || !row) return "not_found";
  if (row.auto_status !== "planned" || !row.edit_path) return "not_ready";

  const { data: file } = await sb.storage.from(RECORDINGS_BUCKET).download(row.edit_path);
  if (!file) return "failed";
  let json: Record<string, unknown>;
  try {
    json = JSON.parse(await file.text()) as Record<string, unknown>;
  } catch {
    return "failed";
  }
  const key = Array.isArray(json.timeline) ? "timeline" : "slides";
  const parts = (Array.isArray(json[key]) ? json[key] : []) as Record<string, unknown>[];
  const keepAt = (i: number) => patch.keep[i] !== false;
  const kept = parts
    .map((p, i) => {
      const next: Record<string, unknown> = { ...p, caption: typeof patch.captions[i] === "string" ? patch.captions[i].slice(0, 40) : p.caption };
      const fx = patch.sfx?.[i];
      if (typeof fx === "string" && /^[a-z0-9_]{2,20}$/.test(fx)) next.sfx = fx;
      else delete next.sfx;
      return next;
    })
    .filter((_, i) => keepAt(i));
  if (kept.length === 0) return "empty";
  json[key] = kept;
  json.title = patch.title.slice(0, 80) || json.title;
  json.choice = readChoice(patch.choice);
  const brief = json.brief as { flow?: Record<string, unknown>[] } | undefined;
  if (brief && Array.isArray(brief.flow) && brief.flow.length === parts.length) {
    brief.flow = brief.flow
      .map((f, i) => ({ ...f, caption: typeof patch.captions[i] === "string" ? patch.captions[i].slice(0, 40) : f.caption }))
      .filter((_, i) => keepAt(i));
  }
  json.confirmed_at = new Date().toISOString();

  const path = `edits/confirmed-${row.id}-${Date.now()}.json`;
  const up = await sb.storage
    .from(RECORDINGS_BUCKET)
    .upload(path, Buffer.from(JSON.stringify(json, null, 2), "utf-8"), { contentType: "application/json", upsert: false });
  if (up.error) return "failed";
  const upd = await sb
    .from("service_requests")
    .update({ edit_path: path, auto_status: "confirmed", auto_error: null })
    .eq("id", row.id)
    .eq("auto_status", "planned");
  return upd.error ? "failed" : "ok";
}
