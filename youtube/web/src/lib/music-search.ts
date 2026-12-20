// 12/21: 영상에 실제로 넣을 수 있는 공개 음악 검색(Openverse). 인기곡 차트는 추천일 뿐 파일을 넣을 수 없어서,
// 라이선스가 확인되는 곡을 사이트에서 바로 찾아 넣게 했다.
// - Openverse 는 Jamendo·Wikimedia Commons 등의 CC 음악을 모아 검색하는 공식 API 이고 키 없이 쓴다.
// - 영상에 깔려면 "상업 이용"과 "고쳐 쓰기"가 모두 되는 곡이어야 하므로 CC0·퍼블릭 도메인·CC BY 만 받는다.
//   (NC 는 상업 이용 불가, ND 는 영상에 맞춰 쓰는 것 불가, SA 는 완성 영상까지 같은 라이선스를 요구한다.)
// - 워커는 여기서 보낸 주소를 믿지 않고 곡 id 로 Openverse 에 다시 물어 파일 주소와 라이선스를 확인한다.

export const MUSIC_LICENSES = ["cc0", "pdm", "by"] as const;
export type MusicLicense = (typeof MUSIC_LICENSES)[number];
export type MusicTrack = {
  id: string;
  title: string;
  creator: string;
  license: MusicLicense;
  version: string;
  licenseUrl: string;
  page: string;
  seconds: number;
  source: string;
  previewUrl: string;
};

const API = "https://api.openverse.org/v1/audio/";
export const TRACK_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const clean = (s: unknown, n: number) => String(s ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n);
const https = (s: unknown, n: number) => {
  const u = String(s ?? "");
  return u.startsWith("https://") && u.length <= n ? u : "";
};

export function licenseLabel(license: string, version: string): string {
  if (license === "cc0") return "CC0 1.0";
  if (license === "pdm") return "Public Domain";
  return `CC BY ${version || ""}`.trim();
}

export async function searchMusic(query: string): Promise<{ tracks: MusicTrack[]; why?: string }> {
  const q = clean(query, 80);
  if (!q) return { tracks: [] };
  const url = `${API}?q=${encodeURIComponent(q)}&license=${MUSIC_LICENSES.join(",")}&category=music&page_size=20`;
  try {
    const res = await fetch(url, { headers: { "User-Agent": "cutscene-youtube/1.0", Accept: "application/json" }, signal: AbortSignal.timeout(9000) });
    if (!res.ok) return { tracks: [], why: `Openverse ${res.status}` };
    const json = (await res.json()) as { results?: Record<string, unknown>[] };
    const tracks: MusicTrack[] = [];
    for (const r of json.results ?? []) {
      const id = String(r.id ?? "");
      const license = String(r.license ?? "") as MusicLicense;
      const previewUrl = https(r.url, 600);
      const seconds = Math.round(Number(r.duration ?? 0) / 1000);
      if (!TRACK_ID.test(id) || !MUSIC_LICENSES.includes(license) || !previewUrl || seconds < 10) continue;
      tracks.push({
        id,
        title: clean(r.title, 100) || "Untitled",
        creator: clean(r.creator, 80) || "Unknown",
        license,
        version: clean(r.license_version, 8),
        licenseUrl: https(r.license_url, 200),
        page: https(r.foreign_landing_url, 300),
        seconds,
        source: clean(r.source, 30),
        previewUrl,
      });
    }
    return { tracks };
  } catch (e) {
    return { tracks: [], why: e instanceof Error ? e.name : "error" };
  }
}
