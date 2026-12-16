import { cacheLife } from "next/cache";
import { GAME_RANKING, GAME_RANKING_SOURCE, GAME_RANKING_UPDATED } from "./game-ranking";

// 12/17: 신청 화면의 게임 순위를 유튜브에서 직접 받아 온다.
// 방법: YouTube Data API v3 의 "인기 급상승" 목록(게임 카테고리, 한국)에서 영상 200개까지 받아,
// 제목·태그에 들어 있는 게임 이름으로 묶고, 묶음별 조회수 합계로 순위를 매긴다. 15분마다 다시 받는다.
// 유튜브 API 는 영상이 어떤 게임인지 알려 주지 않아, 아래 별칭 목록에 없는 게임은 순위에 잡히지 않는다.
// YOUTUBE_API_KEY 가 없거나 받아 오기에 실패하면 손으로 옮겨 둔 목록(game-ranking.ts)을 대신 보여 준다.

export type LiveGame = { rank: number; ko: string; name: string; views: number; videos: number; roblox: boolean; pick: string };
export type LiveRanking = {
  live: boolean;
  games: LiveGame[];
  updatedAt: string; // ISO 시각(실시간) 또는 날짜(대신 보여 주는 목록)
  basisKo: string;
  basisEn: string;
  source: { name: string; url: string };
  // 별칭을 다듬을 때 보는 값: 게임별로 묶인 영상 제목과, 어느 게임에도 묶이지 않은 영상 제목.
  grouped?: { game: string; titles: string[] }[];
  unmatched?: string[];
};

// 위에서부터 먼저 맞는 것으로 묶는다. 로블록스 안의 게임을 "로블록스" 일반보다 앞에 둔다.
// keys: 제목에 들어 있으면 그 게임(띄어쓰기는 무시). tags: 제목에는 없고 태그가 이 낱말과 정확히 같을 때만 그 게임.
// 짧아서 다른 말에 섞여 들어가기 쉬운 낱말(롤, 스타, 마크…)은 tags 에만 둔다.
const ALIASES: { ko: string; name: string; roblox?: boolean; keys: string[]; tags?: string[] }[] = [
  { ko: "알 훔치기", name: "Steal a Brainrot", roblox: true, keys: ["steal a brainrot", "브레인롯", "브레인랏", "알 훔치기", "알훔치기"] },
  { ko: "정원 키우기", name: "Grow a Garden", roblox: true, keys: ["grow a garden", "그로우 어 가든", "그로우어가든", "정원 키우기"] },
  { ko: "숲에서의 99일 밤", name: "99 Nights in the Forest", roblox: true, keys: ["99 nights", "99밤", "99일 밤", "99일밤"] },
  { ko: "브룩헤이븐", name: "Brookhaven RP", roblox: true, keys: ["brookhaven", "브룩헤이븐"] },
  { ko: "블록스 프루츠", name: "Blox Fruits", roblox: true, keys: ["blox fruits", "블록스 프루츠", "블록스피스", "블록스 피스"] },
  { ko: "라이벌", name: "Rivals", roblox: true, keys: ["roblox rivals", "로블록스 라이벌"] },
  { ko: "입양하세요", name: "Adopt Me!", roblox: true, keys: ["adopt me", "입양하세요"] },
  { ko: "드레스 투 임프레스", name: "Dress to Impress", roblox: true, keys: ["dress to impress", "드레스 투 임프레스", "드투임"] },
  { ko: "머더 미스터리 2", name: "Murder Mystery 2", roblox: true, keys: ["murder mystery 2", "머더 미스터리"], tags: ["mm2"] },
  { ko: "도어즈", name: "DOORS", roblox: true, keys: ["roblox doors", "로블록스 도어즈", "도어즈"] },
  { ko: "데드 레일스", name: "Dead Rails", roblox: true, keys: ["dead rails", "데드 레일", "데드레일"] },
  { ko: "피쉬", name: "Fisch", roblox: true, keys: ["roblox fisch", "로블록스 피쉬"] },
  { ko: "블레이드 볼", name: "Blade Ball", roblox: true, keys: ["blade ball", "블레이드 볼", "블레이드볼"] },
  { ko: "타워 오브 헬", name: "Tower of Hell", roblox: true, keys: ["tower of hell", "타워 오브 헬"] },
  { ko: "로블록스 (그 밖의 게임)", name: "Roblox (other)", roblox: true, keys: ["roblox", "로블록스"], tags: ["로블"] },
  { ko: "마인크래프트", name: "Minecraft", keys: ["minecraft", "마인크래프트"], tags: ["마크", "마크야생"] },
  { ko: "GTA 6", name: "Grand Theft Auto VI", keys: ["gta 6", "gta6", "gta vi", "grand theft auto vi"] },
  { ko: "GTA 5", name: "Grand Theft Auto V", keys: ["gta 5", "gta5", "gta v", "grand theft auto v", "gta 온라인"] },
  { ko: "리그 오브 레전드", name: "League of Legends", keys: ["league of legends", "리그 오브 레전드", "[lol]", "lck", "롤드컵", "롤토체스", "협곡"], tags: ["롤", "lol", "리그오브레전드"] },
  { ko: "발로란트", name: "Valorant", keys: ["valorant", "발로란트"], tags: ["발로", "vct"] },
  { ko: "배틀그라운드", name: "PUBG", keys: ["pubg", "배틀그라운드", "pgc 20"], tags: ["배그", "pgc"] },
  { ko: "오버워치 2", name: "Overwatch 2", keys: ["overwatch", "오버워치"], tags: ["옵치"] },
  { ko: "포트나이트", name: "Fortnite", keys: ["fortnite", "포트나이트"] },
  { ko: "메이플스토리", name: "MapleStory", keys: ["maplestory", "메이플스토리"], tags: ["메이플"] },
  { ko: "로스트아크", name: "Lost Ark", keys: ["lost ark", "로스트아크"], tags: ["로아"] },
  { ko: "던전앤파이터", name: "Dungeon & Fighter", keys: ["던전앤파이터", "던파"], tags: ["dnf"] },
  { ko: "FC 온라인", name: "FC Online", keys: ["fc online", "fc온라인", "fc 온라인", "피파온라인", "fc 26", "fc26", "ea fc"] },
  { ko: "서든어택", name: "Sudden Attack", keys: ["서든어택", "sudden attack"], tags: ["서든"] },
  { ko: "스타크래프트", name: "StarCraft", keys: ["starcraft", "스타크래프트", "스타1", "스타2"], tags: ["스타", "asl"] },
  { ko: "이터널 리턴", name: "Eternal Return", keys: ["eternal return", "이터널 리턴", "이터널리턴"] },
  { ko: "원신", name: "Genshin Impact", keys: ["genshin", "원신"] },
  { ko: "붕괴: 스타레일", name: "Honkai: Star Rail", keys: ["star rail", "스타레일"] },
  { ko: "명조: 워더링 웨이브", name: "Wuthering Waves", keys: ["wuthering waves", "워더링 웨이브"], tags: ["명조"] },
  { ko: "브롤스타즈", name: "Brawl Stars", keys: ["brawl stars", "브롤스타즈"], tags: ["브롤"] },
  { ko: "프리 파이어", name: "Garena Free Fire", keys: ["free fire", "프리 파이어", "프리파이어"] },
  { ko: "모바일 레전드", name: "Mobile Legends: Bang Bang", keys: ["mobile legends", "모바일 레전드"] },
  { ko: "쿠키런", name: "Cookie Run", keys: ["cookie run", "쿠키런"] },
  { ko: "포켓몬스터", name: "Pokémon", keys: ["pokemon", "pokémon", "포켓몬"] },
  { ko: "동물의 숲", name: "Animal Crossing", keys: ["animal crossing", "동물의 숲", "동숲"] },
  { ko: "젤다의 전설", name: "The Legend of Zelda", keys: ["zelda", "젤다"] },
  { ko: "슈퍼 마리오", name: "Super Mario", keys: ["super mario", "mario kart", "마리오"] },
  { ko: "에이펙스 레전드", name: "Apex Legends", keys: ["apex legends", "에이펙스"] },
  { ko: "어몽 어스", name: "Among Us", keys: ["among us", "어몽어스", "어몽 어스"] },
  { ko: "파피 플레이타임", name: "Poppy Playtime", keys: ["poppy playtime", "파피 플레이타임", "파피플레이타임"] },
  { ko: "엘든 링", name: "Elden Ring", keys: ["elden ring", "엘든 링", "엘든링"] },
  { ko: "몬스터 헌터", name: "Monster Hunter", keys: ["monster hunter", "몬스터 헌터", "몬헌"] },
  { ko: "콜 오브 듀티", name: "Call of Duty", keys: ["call of duty", "콜 오브 듀티", "warzone", "워존"] },
  { ko: "마블 라이벌즈", name: "Marvel Rivals", keys: ["marvel rivals", "마블 라이벌즈"] },
  { ko: "철권 8", name: "Tekken 8", keys: ["tekken", "철권"] },
  { ko: "스트리트 파이터 6", name: "Street Fighter 6", keys: ["street fighter", "스트리트 파이터", "스파6"] },
  { ko: "디아블로", name: "Diablo", keys: ["diablo", "디아블로"] },
  { ko: "리니지", name: "Lineage", keys: ["lineage", "리니지"] },
  { ko: "카트라이더", name: "KartRider", keys: ["kartrider", "카트라이더"] },
  { ko: "레인보우 식스", name: "Rainbow Six Siege", keys: ["rainbow six", "레인보우 식스", "레식"] },
  { ko: "지오메트리 대시", name: "Geometry Dash", keys: ["geometry dash", "지오메트리 대시"] },
  { ko: "언더테일", name: "Undertale", keys: ["undertale", "deltarune", "언더테일", "델타룬"] },
  { ko: "아이온2", name: "AION2", keys: ["aion2", "aion 2", "아이온2", "아이온 2"], tags: ["아이온"] },
  { ko: "겟앰프드", name: "GetAmped", keys: ["getamped", "겟앰프드"] },
  { ko: "구스구스덕", name: "Goose Goose Duck", keys: ["goose goose duck", "구스구스덕"] },
  { ko: "래프트", name: "Raft", keys: ["[raft", "래프트"], tags: ["raft"] },
  { ko: "전략적 팀 전투", name: "Teamfight Tactics", keys: ["teamfight tactics", "전략적 팀 전투"], tags: ["tft", "롤체"] },
  { ko: "피파 · EA FC", name: "EA Sports FC", keys: ["fc 25", "fc25"], tags: ["피파"] },
  { ko: "사이버펑크 2077", name: "Cyberpunk 2077", keys: ["cyberpunk", "사이버펑크"] },
  { ko: "팰월드", name: "Palworld", keys: ["palworld", "팰월드"] },
  { ko: "리썰 컴퍼니", name: "Lethal Company", keys: ["lethal company", "리썰 컴퍼니"] },
  { ko: "스타듀 밸리", name: "Stardew Valley", keys: ["stardew", "스타듀"] },
  { ko: "테라리아", name: "Terraria", keys: ["terraria", "테라리아"] },
  { ko: "하스스톤", name: "Hearthstone", keys: ["hearthstone", "하스스톤"] },
  { ko: "월드 오브 워크래프트", name: "World of Warcraft", keys: ["world of warcraft", "워크래프트"], tags: ["와우", "wow"] },
  { ko: "패스 오브 엑자일", name: "Path of Exile", keys: ["path of exile", "패스 오브 엑자일"], tags: ["poe", "poe2", "패오엑"] },
  { ko: "검은사막", name: "Black Desert", keys: ["black desert", "검은사막"] },
  { ko: "마비노기", name: "Mabinogi", keys: ["mabinogi", "마비노기"] },
  { ko: "바람의나라", name: "The Kingdom of the Winds", keys: ["바람의나라", "바람의 나라"] },
  { ko: "니케", name: "NIKKE", keys: ["nikke", "승리의 여신"], tags: ["니케"] },
  { ko: "블루 아카이브", name: "Blue Archive", keys: ["blue archive", "블루 아카이브"], tags: ["블아"] },
  { ko: "젠레스 존 제로", name: "Zenless Zone Zero", keys: ["zenless", "젠레스"], tags: ["zzz"] },
];

type ApiVideo = { snippet?: { title?: string; tags?: string[] }; statistics?: { viewCount?: string } };

function fallback(): LiveRanking {
  return {
    live: false,
    games: GAME_RANKING.map((g) => ({ ...g, roblox: g.rank === 1 && g.name === "Roblox", pick: g.name === "Roblox" ? "" : `${g.ko} (${g.name})` })),
    updatedAt: GAME_RANKING_UPDATED,
    basisKo: "최근 7일 동안 올라온 영상의 조회수 합계",
    basisEn: "Views on videos uploaded in the last 7 days",
    source: GAME_RANKING_SOURCE,
  };
}

export async function getGameRanking(): Promise<LiveRanking> {
  "use cache";
  cacheLife({ stale: 600, revalidate: 900, expire: 7200 }); // 15분마다 다시 받는다
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) return fallback();
  try {
    const videos: ApiVideo[] = [];
    let pageToken = "";
    for (let page = 0; page < 4; page++) {
      const url =
        (process.env.YOUTUBE_API_BASE || "https://www.googleapis.com") + // 시험할 때만 다른 주소로 바꾼다
        "/youtube/v3/videos?part=snippet,statistics&chart=mostPopular&videoCategoryId=20&regionCode=KR&maxResults=50" +
        (pageToken ? `&pageToken=${pageToken}` : "") +
        `&key=${key}`;
      const res = await fetch(url);
      if (!res.ok) break;
      const json = (await res.json()) as { items?: ApiVideo[]; nextPageToken?: string };
      videos.push(...(json.items ?? []));
      pageToken = json.nextPageToken ?? "";
      if (!pageToken) break;
    }
    const sums = new Map<number, { views: number; videos: number }>();
    const titlesOf = new Map<number, string[]>();
    const unmatched: string[] = [];
    const norm = (t: string) => t.toLowerCase().replace(/\s+/g, "");
    const table = ALIASES.map((a) => ({ keys: a.keys.map(norm), tags: new Set([...a.keys, ...(a.tags ?? [])].map(norm)) }));
    for (const v of videos) {
      // 제목에 게임 이름이 있으면 그 게임. 없을 때만 태그를 보는데, 태그는 낱말이 정확히 같아야 한다.
      const title = norm(v.snippet?.title ?? "");
      const tags = (v.snippet?.tags ?? []).map(norm);
      let i = table.findIndex((a) => a.keys.some((k) => title.includes(k)));
      if (i < 0) i = table.findIndex((a) => tags.some((t) => a.tags.has(t)));
      if (i < 0) {
        unmatched.push(`${v.snippet?.title ?? ""} [${(v.snippet?.tags ?? []).slice(0, 6).join(", ")}] (${v.statistics?.viewCount ?? 0})`);
        continue;
      }
      titlesOf.set(i, [...(titlesOf.get(i) ?? []), v.snippet?.title ?? ""]);
      const cur = sums.get(i) ?? { views: 0, videos: 0 };
      cur.views += Number(v.statistics?.viewCount ?? 0) || 0;
      cur.videos += 1;
      sums.set(i, cur);
    }
    const games = [...sums.entries()]
      .sort((a, b) => b[1].views - a[1].views)
      .slice(0, 20)
      .map(([i, s], n) => {
        const a = ALIASES[i];
        return { rank: n + 1, ko: a.ko, name: a.name, views: s.views, videos: s.videos, roblox: !!a.roblox, pick: a.name === "Roblox (other)" ? "" : `${a.ko} (${a.name})` };
      });
    if (games.length < 8) return fallback(); // 너무 적게 잡히면 믿을 수 없으니 옮겨 둔 목록을 쓴다
    return {
      live: true,
      games,
      updatedAt: new Date().toISOString(),
      basisKo: `유튜브 인기 급상승(게임·한국) 영상 ${videos.length}개를 게임별로 묶은 조회수 합계`,
      basisEn: `Views of ${videos.length} trending gaming videos (Korea), grouped by game`,
      source: { name: "YouTube Data API", url: "https://developers.google.com/youtube/v3/docs/videos/list" },
      grouped: [...titlesOf.entries()].map(([i, t]) => ({ game: ALIASES[i].name, titles: t })),
      unmatched,
    };
  } catch {
    return fallback();
  }
}
