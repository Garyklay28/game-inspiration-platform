import { cacheLife } from "next/cache";
import { getServerSupabase } from "./supabase";

// 12/20: 내레이션(TTS) 목소리 인기 순위. 일레븐랩스 목소리 라이브러리(공개 목록)에서 한국어 목소리를
// 최근 1년 사용량 순으로 받아 기획안 화면에 보여 준다. 이 목록 API 는 키(ELEVENLABS_API_KEY)가 있어야 응답한다(12/20 확인: 키 없이 401). 미리 듣기는 일레븐랩스가 주는 샘플 주소를 그대로 튼다.
// 실제 음성 합성은 자동 제작 워커(auto/worker.py add_voice)가 하고, 여기서는 목록만 받는다.

export type TtsVoice = {
  id: string;
  owner: string; // 라이브러리 목소리를 계정에 추가할 때 필요한 공개 소유자 ID
  name: string;
  gender: string;
  age: string;
  tone: string; // descriptive
  useCase: string;
  previewUrl: string;
  usage1y: number;
  usage7d: number;
};
// why: 목록이 비었을 때의 이유(응답 코드, 받은 개수). 키 값은 담지 않는다.
export type TtsRanking = { voices: TtsVoice[]; fetchedAt: string; basisKo: string; basisEn: string; why?: string };

export const VOICE_ID = /^[A-Za-z0-9]{10,40}$/;
export const VOICE_OWNER = /^[A-Za-z0-9]{16,80}$/;

type ApiVoice = {
  public_owner_id?: string;
  voice_id?: string;
  name?: string;
  gender?: string;
  age?: string;
  descriptive?: string;
  use_case?: string;
  language?: string | null;
  preview_url?: string | null;
  usage_character_count_1y?: number;
  usage_character_count_7d?: number;
  rate?: number | null;
  live_moderation_enabled?: boolean;
  verified_languages?: { language?: string; preview_url?: string | null }[] | null;
};

// 실패(키 오류, 빈 목록)는 캐시하지 않는다. 캐시되는 안쪽 함수는 실패하면 던지고, 바깥에서 받아 이유를 돌려준다.
async function fetchRanking(): Promise<TtsRanking> {
  "use cache";
  cacheLife({ stale: 1800, revalidate: 3600, expire: 86400 }); // 1시간마다 다시 받는다
  const key = process.env.ELEVENLABS_API_KEY;
  const res = await fetch(
    (process.env.ELEVENLABS_API_BASE || "https://api.elevenlabs.io") +
      "/v1/shared-voices?language=ko&sort=usage_character_count_1y&page_size=60",
    { headers: key ? { "xi-api-key": key } : {}, signal: AbortSignal.timeout(6000) },
  );
  if (!res.ok) throw new Error(`${key ? "키 있음" : "키 없음"}, 응답 ${res.status}: ${(await res.text()).replace(/\s+/g, " ").slice(0, 160)}`);
  const all = ((await res.json()) as { voices?: ApiVoice[] }).voices ?? [];
  const idOk = all.filter((v) => VOICE_ID.test(v.voice_id ?? "") && VOICE_OWNER.test(v.public_owner_id ?? ""));
  // 추가 요금이 붙는 목소리(rate 가 1보다 큼)와 실시간 검수가 걸린 목소리는 뺀다. rate 는 기본이 null 또는 1 이다.
  const plain = idOk.filter((v) => !(typeof v.rate === "number" && v.rate > 1) && !v.live_moderation_enabled);
  const voices = plain
    .map((v) => {
      const ko = (v.verified_languages ?? []).find((l) => l.language === "ko" && l.preview_url);
      return {
        id: v.voice_id as string,
        owner: v.public_owner_id as string,
        name: String(v.name ?? "").slice(0, 60),
        gender: String(v.gender ?? "").slice(0, 20),
        age: String(v.age ?? "").slice(0, 20),
        tone: String(v.descriptive ?? "").slice(0, 30),
        useCase: String(v.use_case ?? "").slice(0, 40),
        previewUrl: String(ko?.preview_url ?? v.preview_url ?? ""),
        usage1y: Number(v.usage_character_count_1y ?? 0) || 0,
        usage7d: Number(v.usage_character_count_7d ?? 0) || 0,
      };
    })
    .filter((v) => /^https:\/\//.test(v.previewUrl))
    .sort((a, b) => b.usage1y - a.usage1y)
    .slice(0, 12);
  if (!voices.length) {
    const sample = all[0] ? `예: id ${String(all[0].voice_id ?? "").length}자, 소유자 ${String(all[0].public_owner_id ?? "").length}자, rate ${String(all[0].rate)}, 검수 ${String(all[0].live_moderation_enabled)}, 샘플 ${all[0].preview_url ? "있음" : "없음"}` : "";
    throw new Error(`받은 목소리 ${all.length}개, 형식 통과 ${idOk.length}개, 요금·검수 통과 ${plain.length}개, 샘플 있는 것 0개. ${sample}`);
  }
  return {
    voices,
    fetchedAt: new Date().toISOString().slice(0, 10),
    basisKo: "일레븐랩스 목소리 라이브러리, 한국어, 최근 1년 사용 글자 수 순",
    basisEn: "ElevenLabs voice library, Korean, by characters used in the last year",
  };
}

export async function getTtsRanking(): Promise<TtsRanking> {
  try {
    return await fetchRanking();
  } catch (e) {
    return { voices: [], fetchedAt: "", basisKo: "", basisEn: "", why: e instanceof Error ? e.message.slice(0, 300) : "요청 실패" };
  }
}

/** 워커가 시작할 때 저장소에 적어 두는 표시(status/tts.json). 일레븐랩스 키가 워커에 있는지 알려 준다. */
export async function isTtsEnabled(): Promise<boolean> {
  try {
    const sb = getServerSupabase();
    if (!sb) return false;
    const { data } = await sb.storage.from("yt-recordings").download("status/tts.json");
    if (!data) return false;
    const j = JSON.parse(await data.text()) as { enabled?: boolean; checked_at?: string };
    const at = Date.parse(String(j.checked_at ?? ""));
    return j.enabled === true && Number.isFinite(at) && Date.now() - at < 3 * 86400 * 1000;
  } catch {
    return false;
  }
}
