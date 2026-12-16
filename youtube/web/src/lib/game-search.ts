import { cacheLife } from "next/cache";

// 스팀 상점 검색과 로블록스 검색에서 게임 이름을 찾아 온다(둘 다 로그인 없이 열려 있는 검색 주소).
// 어느 한쪽이 실패해도 다른 쪽과 우리 목록은 그대로 쓴다.
export type RemoteGames = { steam: { name: string }[]; roblox: { name: string; players: number }[] };

async function getJson(url: string): Promise<unknown> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 4000);
  try {
    const res = await fetch(url, { signal: ctl.signal, headers: { accept: "application/json" } });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function searchRemoteGames(q: string): Promise<RemoteGames> {
  "use cache";
  cacheLife("hours");
  const term = encodeURIComponent(q);
  const [steam, roblox] = await Promise.all([
    getJson(`https://store.steampowered.com/api/storesearch/?term=${term}&l=koreana&cc=KR`),
    getJson(`https://apis.roblox.com/search-api/omni-search?searchQuery=${term}&sessionId=cutscene-search&pageType=all`),
  ]);
  const steamItems = ((steam as { items?: { type?: string; name?: string }[] } | null)?.items ?? [])
    .filter((i) => i.type === "app" && i.name)
    .slice(0, 8)
    .map((i) => ({ name: String(i.name).slice(0, 80) }));
  const groups = (roblox as { searchResults?: { contentGroupType?: string; contents?: { name?: string; playerCount?: number }[] }[] } | null)?.searchResults ?? [];
  const robloxItems = groups
    .filter((g) => g.contentGroupType === "Game")
    .flatMap((g) => g.contents ?? [])
    .filter((c) => c.name)
    .slice(0, 8)
    .map((c) => ({ name: String(c.name).slice(0, 80), players: Number(c.playerCount) || 0 }));
  return { steam: steamItems, roblox: robloxItems };
}
