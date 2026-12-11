// 메인 페이지 게임 마키용 실시간 순위 — Vercel 서버리스 함수 (GET /api/marquee)
//
// - B站: 게임 분구 랭킹(rid=4) + 종합 인기 1·2쪽을 받아, B站 사전(18개)에 맞는 게임만 남기고 조회수 합으로 정렬
// - Roblox: 공식 탐색 API 의 Top Trending·Top Playing Now 를 받아, 유튜브 사전(19개)에 맞는 게임만 남기고 동시 접속자 수로 정렬
// - 응답은 Vercel CDN 이 1시간 캐시하므로 원본 사이트에는 시간당 한 번만 요청한다.
// - 한쪽이 실패하면(B站 의 해외 서버 차단 등) 그쪽은 기본 목록으로 채운다. 차단을 우회하지 않는다.
//
// 사전 원본: bilibili/data/alias_dictionary.json, youtube/config/alias_dictionary.json
// (함수는 web/ 밖의 파일을 읽을 수 없어 여기에 복사해 둔다. 사전이 바뀌면 이 목록도 맞춘다.)

const BILI_GAMES = [{"id":"genshin_impact","en":"Genshin Impact","aliases":["Genshin Impact","genshin","原神","원신"]},{"id":"honkai_star_rail","en":"Honkai: Star Rail","aliases":["HSR","Star Rail","崩坏星穹铁道","崩坏：星穹铁道","崩铁","星穹铁道","붕괴 스타레일","스타레일"]},{"id":"zenless_zone_zero","en":"Zenless Zone Zero","aliases":["ZZZ","绝区零","젠레스","젠레스 존 제로"]},{"id":"wuthering_waves","en":"Wuthering Waves","aliases":["Wuthering Waves","鸣潮","명조"]},{"id":"arknights","en":"Arknights","aliases":["Arknights","方舟","明日方舟","명일방주"]},{"id":"minecraft","en":"Minecraft","aliases":["MC","minecraft","我的世界","마인크래프트","마크"]},{"id":"league_of_legends","en":"League of Legends","aliases":["BLG","LCK","LOL","LPL","S16","S赛","lol","全球总决赛","英雄联盟","롤","리그 오브 레전드"]},{"id":"honor_of_kings","en":"Honor of Kings","aliases":["Honor of Kings","王者","王者荣耀","왕자영요"]},{"id":"black_myth_wukong","en":"Black Myth: Wukong","aliases":["Black Myth","黑神话","黑神话悟空","黑神话：悟空","검은 신화","오공"]},{"id":"naraka_bladepoint","en":"Naraka: Bladepoint","aliases":["Naraka","永劫","永劫无间","나라카"]},{"id":"valorant","en":"VALORANT","aliases":["valorant","无畏契约","瓦罗兰特","발로란트"]},{"id":"delta_force","en":"Delta Force","aliases":["Delta Force","三角洲","三角洲行动","델타포스"]},{"id":"identity_v","en":"Identity V","aliases":["Identity V","第五人格","제5인격"]},{"id":"eggy_party","en":"Eggy Party","aliases":["Eggy Party","蛋仔","蛋仔派对"]},{"id":"game_for_peace","en":"Game for Peace","aliases":["Game for Peace","吃鸡","和平精英"]},{"id":"arknights_endfield","en":"Arknights: Endfield","aliases":["Endfield","明日方舟:终末地","明日方舟终末地","明日方舟：终末地","终末地","엔드필드"]},{"id":"gta6","en":"Grand Theft Auto VI","aliases":["GTA 6","GTA6","Grand Theft Auto VI","侠盗猎车手6"]},{"id":"phantom_blade_zero","en":"Phantom Blade Zero","aliases":["Phantom Blade Zero","影之刃零"]}];
const ROBLOX_GAMES = [{"id":"grow_a_garden","en":"Grow a Garden","aliases":["grow a garden","growagarden"]},{"id":"steal_a_brainrot","en":"Steal a Brainrot","aliases":["steal a brainrot","stealabrainrot"]},{"id":"99_nights","en":"99 Nights in the Forest","aliases":["99 nights","99nights"]},{"id":"dead_rails","en":"Dead Rails","aliases":["dead rails","deadrails"]},{"id":"blox_fruits","en":"Blox Fruits","aliases":["blox fruits","bloxfruits"]},{"id":"brookhaven","en":"Brookhaven RP","aliases":["brookhaven"]},{"id":"doors","en":"DOORS","aliases":["doors"]},{"id":"adopt_me","en":"Adopt Me!","aliases":["adopt me","adoptme"]},{"id":"pressure","en":"Pressure","aliases":["pressure roblox"]},{"id":"build_a_boat","en":"Build A Boat For Treasure","aliases":["build a boat","buildaboat"]},{"id":"steal_an_egg","en":"Steal an Egg","aliases":["steal an egg","stealanegg","steal a egg","roba un huevo","robaunhuevo"]},{"id":"fisch","en":"Fisch","aliases":["fisch"]},{"id":"blade_ball","en":"Blade Ball","aliases":["blade ball","bladeball"]},{"id":"dress_to_impress","en":"Dress to Impress","aliases":["dress to impress","dresstoimpress"]},{"id":"pet_simulator","en":"Pet Simulator 99","aliases":["pet simulator","petsimulator"]},{"id":"murder_mystery_2","en":"Murder Mystery 2","aliases":["murder mystery 2","murdermystery2","mm2"]},{"id":"jailbreak","en":"Jailbreak","aliases":["jailbreak"]},{"id":"bloxburg","en":"Welcome to Bloxburg","aliases":["bloxburg","welcome to bloxburg"]},{"id":"da_hood","en":"Da Hood","aliases":["da hood","dahood"]}];
const BILI_DEFAULT = ["genshin_impact", "honkai_star_rail", "league_of_legends", "black_myth_wukong", "wuthering_waves", "delta_force"];
const ROBLOX_DEFAULT = ["grow_a_garden", "steal_a_brainrot", "blox_fruits", "99_nights"];
const N_BILI = 6, N_ROBLOX = 4;

const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

async function getJSON(url, headers) {
  const r = await fetch(url, { headers: { "User-Agent": UA, ...headers }, signal: AbortSignal.timeout(5000) });
  if (!r.ok) throw new Error(url + " → HTTP " + r.status);
  return r.json();
}

// B站 수집기(alias_store.find_in_text)와 같은 규칙: 2자 이하 영문 별칭은 단어 경계가 있을 때만 인정
function mentions(text, alias) {
  const low = text.toLowerCase(), a = alias.toLowerCase();
  let i = low.indexOf(a);
  while (i !== -1) {
    const end = i + a.length;
    const word = !/[a-z0-9]/i.test(low[i - 1] || "") && !/[a-z0-9]/i.test(low[end] || "");
    if (a.length > 2 || !/^[\x00-\x7f]+$/.test(a) || word) return true;
    i = low.indexOf(a, i + 1);
  }
  return false;
}

async function biliRanking() {
  // 세 곳을 따로 받는다. 게임 분구 랭킹은 가끔 위험 제어(-352)로 거절되므로, 하나라도 성공하면 그것만으로 순위를 낸다.
  const h = { Referer: "https://www.bilibili.com/" };
  const urls = [
    "https://api.bilibili.com/x/web-interface/ranking/v2?rid=4&type=all",
    "https://api.bilibili.com/x/web-interface/popular?ps=50&pn=1",
    "https://api.bilibili.com/x/web-interface/popular?ps=50&pn=2",
  ];
  const got = await Promise.allSettled(urls.map((u) => getJSON(u, h)));
  const lists = got.filter((g) => g.status === "fulfilled" && g.value.code === 0).map((g) => g.value.data.list || []);
  if (!lists.length) throw new Error("bilibili refused: " + got.map((g) => (g.status === "fulfilled" ? g.value.code : "net")).join("/"));
  const videos = new Map();
  for (const v of lists.flat()) videos.set(v.bvid, v);
  const heat = new Map();
  for (const v of videos.values()) {
    const text = [v.title, v.dynamic, v.tname].filter(Boolean).join(" ");
    // 게임마다 가장 긴 일치 별칭을 찾고, 다른 게임의 별칭 안에 포함될 뿐인 일치는 버린다
    // (예: 「明日方舟：终末地」 영상을 「明日方舟」로도 세지 않도록)
    const hits = [];
    for (const g of BILI_GAMES) {
      const a = g.aliases.filter((x) => mentions(text, x)).sort((x, y) => y.length - x.length)[0];
      if (a) hits.push({ id: g.id, a: a.toLowerCase() });
    }
    for (const x of hits)
      if (!hits.some((y) => y.id !== x.id && y.a.length > x.a.length && y.a.includes(x.a)))
        heat.set(x.id, (heat.get(x.id) || 0) + (v.stat?.view || 0));
  }
  return { sources: lists.length + "/" + urls.length, videos: videos.size, ranked: [...heat].sort((a, b) => b[1] - a[1]).map(([id, h]) => ({ id, heat: h })) };
}

async function robloxRanking() {
  const d = await getJSON("https://apis.roblox.com/explore-api/v1/get-sorts?sessionId=00000000-0000-0000-0000-000000000000&device=computer&country=all");
  const pool = new Map();
  for (const s of d.sorts || [])
    if (s.sortId === "top-trending" || s.sortId === "top-playing-now")
      for (const g of s.games || []) if (!g.isSponsored) pool.set(g.universeId, g);
  const best = new Map();
  for (const g of pool.values()) {
    const name = (g.name || "").replace(/\s+/g, " ");
    const squashed = name.toLowerCase().replace(/[^a-z0-9]/g, "");
    for (const t of ROBLOX_GAMES)
      if (t.aliases.some((a) => mentions(name, a) || squashed.includes(a.toLowerCase().replace(/[^a-z0-9]/g, ""))))
        best.set(t.id, Math.max(best.get(t.id) || 0, g.playerCount || 0));
  }
  return { games: pool.size, ranked: [...best].sort((a, b) => b[1] - a[1]).map(([id, h]) => ({ id, heat: h })) };
}

function fill(ranked, defaults, n) {
  const ids = ranked.map((r) => r.id);
  for (const id of defaults) if (ids.length < n && !ids.includes(id)) ids.push(id);
  return ids.slice(0, n);
}

module.exports = async (req, res) => {
  const [b, r] = await Promise.allSettled([biliRanking(), robloxRanking()]);
  const bRanked = b.status === "fulfilled" ? b.value.ranked : [];
  const rRanked = r.status === "fulfilled" ? r.value.ranked : [];
  const bIds = fill(bRanked, BILI_DEFAULT, N_BILI), rIds = fill(rRanked, ROBLOX_DEFAULT, N_ROBLOX);
  const name = (list, id) => list.find((g) => g.id === id).en;
  const heatOf = (ranked, id) => (ranked.find((x) => x.id === id) || {}).heat || null;
  const bItems = bIds.map((id) => ({ id, platform: "bilibili", name: name(BILI_GAMES, id), heat: heatOf(bRanked, id), live: bRanked.some((x) => x.id === id) }));
  const rItems = rIds.map((id) => ({ id, platform: "roblox", name: name(ROBLOX_GAMES, id), heat: heatOf(rRanked, id), live: rRanked.some((x) => x.id === id) }));
  // B站 2개당 Roblox 1개꼴로 섞는다: B B R B R B R B R …
  const items = [];
  while (bItems.length || rItems.length) {
    if (bItems.length) items.push(bItems.shift());
    if (bItems.length && items.length < 2) items.push(bItems.shift());
    if (rItems.length) items.push(rItems.shift());
  }
  const status = (x) => (x.status === "fulfilled" ? "ok" + (x.value.sources ? " " + x.value.sources : "") : "fallback: " + String(x.reason && x.reason.message).slice(0, 120));
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400");
  res.status(200).send(JSON.stringify({
    updated: new Date().toISOString(),
    sources: { bilibili: status(b), roblox: status(r) },
    items,
  }));
};
