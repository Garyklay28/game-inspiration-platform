import { getServerSupabase } from "./supabase";

// 12/20: 컷마다 고를 수 있는 효과음 목록. 자동 제작 워커가 일레븐랩스 효과음 API 로 한 번씩 만들어
// 저장소(sfx/<id>.mp3)에 두고, 준비된 목록을 status/sfx.json 에 적는다. 여기서는 그 목록을 읽고
// 들어 보기용 주소(2시간짜리 서명 주소)를 붙인다.

export type SfxItem = { id: string; ko: string; en: string; seconds: number; url: string };
export type SfxLibrary = { items: SfxItem[]; why: string };
export const SFX_ID = /^[a-z0-9_]{2,20}$/;

export async function getSfxLibrary(): Promise<SfxLibrary> {
  try {
    const sb = getServerSupabase();
    if (!sb) return { items: [], why: "저장소 연결 없음" };
    const bucket = sb.storage.from("yt-recordings");
    const { data } = await bucket.download("status/sfx.json");
    if (!data) return { items: [], why: "아직 효과음을 만들지 않았습니다" };
    const j = JSON.parse(await data.text()) as { available?: { id?: string; ko?: string; en?: string; seconds?: number }[]; error?: string };
    const list = (j.available ?? []).filter((e) => SFX_ID.test(e.id ?? "")).slice(0, 24);
    if (!list.length) return { items: [], why: j.error ? `효과음 만들기 실패: ${String(j.error).slice(0, 160)}` : "아직 효과음을 만들지 않았습니다" };
    const signed = await bucket.createSignedUrls(list.map((e) => `sfx/${e.id}.mp3`), 2 * 3600);
    const urls = new Map((signed.data ?? []).map((s) => [s.path, s.signedUrl]));
    return {
      items: list
        .map((e) => ({ id: e.id as string, ko: String(e.ko ?? e.id).slice(0, 30), en: String(e.en ?? e.id).slice(0, 30), seconds: Number(e.seconds ?? 1) || 1, url: urls.get(`sfx/${e.id}.mp3`) ?? "" }))
        .filter((e) => e.url),
      why: j.error ? String(j.error).slice(0, 160) : "",
    };
  } catch {
    return { items: [], why: "효과음 목록을 읽지 못했습니다" };
  }
}
