// 12/17: 신청 화면의 게임 검색에 쓰는 목록. 여기 있는 게임은 바로 검색되고,
// 스팀 게임과 로블록스 게임은 여기에 없어도 /api/games/search 가 각 서비스에서 찾아 온다.
export type GameKind = "roblox" | "online" | "console" | "mobile" | "steam";
export type CatalogGame = { ko: string; name: string; kind: GameKind };
export const KIND_LABEL: Record<GameKind, { ko: string; en: string }> = {
  roblox: { ko: "로블록스", en: "Roblox" },
  online: { ko: "온라인", en: "Online" },
  console: { ko: "콘솔", en: "Console" },
  mobile: { ko: "모바일", en: "Mobile" },
  steam: { ko: "스팀", en: "Steam" },
};

const list = (kind: GameKind, rows: string): CatalogGame[] =>
  rows
    .trim()
    .split("\n")
    .map((r) => r.split("|").map((x) => x.trim()))
    .map(([ko, name]) => ({ ko, name: name || ko, kind }));

export const CATALOG: CatalogGame[] = [
  ...list(
    "roblox",
    `
라이벌|Rivals
알 훔치기|Steal a Brainrot
브룩헤이븐|Brookhaven RP
왁뿌타|Wax ASMR Tower
블록스 프루츠|Blox Fruits
입양하세요|Adopt Me!
정원 키우기|Grow a Garden
숲에서의 99일 밤|99 Nights in the Forest
드레스 투 임프레스|Dress to Impress
머더 미스터리 2|Murder Mystery 2
타워 오브 헬|Tower of Hell
도어즈|DOORS
펫 시뮬레이터 99|Pet Simulator 99
비 스웜 시뮬레이터|Bee Swarm Simulator
로얄 하이|Royale High
블레이드 볼|Blade Ball
피쉬|Fisch
데드 레일스|Dead Rails
자연재해 서바이벌|Natural Disaster Survival
밉시티|MeepCity
제일브레이크|Jailbreak
아스널|Arsenal
피기|Piggy
레인보우 프렌즈|Rainbow Friends
더 스트롱기스트 배틀그라운드|The Strongest Battlegrounds
킹 레거시|King Legacy
애니메 뱅가드|Anime Vanguards
타워 디펜스 시뮬레이터|Tower Defense Simulator
토일렛 타워 디펜스|Toilet Tower Defense
웰컴 투 블록스버그|Welcome to Bloxburg
리버티 카운티|Emergency Response: Liberty County
프레셔|Pressure
포르자큰|Forsaken
플리 더 퍼실리티|Flee the Facility
에픽 미니게임즈|Epic Minigames
워크 앳 어 피자 플레이스|Work at a Pizza Place
슬랩 배틀|Slap Battles
빌드 어 보트|Build A Boat For Treasure
잉크 게임|Ink Game
플랜츠 vs 브레인롯|Plants Vs Brainrots
`,
  ),
  ...list(
    "online",
    `
리그 오브 레전드|League of Legends
전략적 팀 전투|Teamfight Tactics
발로란트|Valorant
배틀그라운드|PUBG: Battlegrounds
오버워치 2|Overwatch 2
포트나이트|Fortnite
에이펙스 레전드|Apex Legends
마블 라이벌즈|Marvel Rivals
카운터 스트라이크 2|Counter-Strike 2
도타 2|Dota 2
메이플스토리|MapleStory
로스트아크|Lost Ark
던전앤파이터|Dungeon & Fighter
FC 온라인|FC Online
서든어택|Sudden Attack
스타크래프트|StarCraft: Remastered
스타크래프트 2|StarCraft II
이터널 리턴|Eternal Return
리니지|Lineage
아이온2|AION2
검은사막|Black Desert
마비노기|Mabinogi
바람의나라|The Kingdom of the Winds
카트라이더|KartRider
테일즈런너|Tales Runner
겟앰프드|GetAmped
월드 오브 워크래프트|World of Warcraft
디아블로 4|Diablo IV
패스 오브 엑자일 2|Path of Exile 2
파이널 판타지 14|Final Fantasy XIV
하스스톤|Hearthstone
마인크래프트|Minecraft
GTA 온라인|GTA Online
레인보우 식스 시즈|Rainbow Six Siege
콜 오브 듀티: 워존|Call of Duty: Warzone
로켓 리그|Rocket League
어몽 어스|Among Us
구스구스덕|Goose Goose Duck
폴 가이즈|Fall Guys
VR챗|VRChat
`,
  ),
  ...list(
    "console",
    `
GTA 6|Grand Theft Auto VI
GTA 5|Grand Theft Auto V
레드 데드 리뎀션 2|Red Dead Redemption 2
엘든 링|Elden Ring
엘든 링 밤의 통치자|Elden Ring Nightreign
몬스터 헌터 와일즈|Monster Hunter Wilds
EA 스포츠 FC 26|EA Sports FC 26
NBA 2K26|NBA 2K26
콜 오브 듀티|Call of Duty
철권 8|Tekken 8
스트리트 파이터 6|Street Fighter 6
갓 오브 워 라그나로크|God of War Ragnarök
마블 스파이더맨 2|Marvel's Spider-Man 2
라스트 오브 어스|The Last of Us
호라이즌|Horizon Forbidden West
고스트 오브 요테이|Ghost of Yōtei
파이널 판타지 7 리버스|Final Fantasy VII Rebirth
바이오하자드|Resident Evil
사일런트 힐 f|Silent Hill f
데스 스트랜딩 2|Death Stranding 2
사이버펑크 2077|Cyberpunk 2077
위쳐 3|The Witcher 3
호그와트 레거시|Hogwarts Legacy
스텔라 블레이드|Stellar Blade
P의 거짓|Lies of P
아스트로 봇|Astro Bot
포르자 호라이즌 5|Forza Horizon 5
헤일로|Halo Infinite
슈퍼 마리오 오디세이|Super Mario Odyssey
마리오 카트 월드|Mario Kart World
슈퍼 마리오 메이커 2|Super Mario Maker 2
젤다의 전설 티어스 오브 더 킹덤|The Legend of Zelda: Tears of the Kingdom
젤다의 전설 브레스 오브 더 와일드|The Legend of Zelda: Breath of the Wild
모여봐요 동물의 숲|Animal Crossing: New Horizons
포켓몬스터 스칼렛·바이올렛|Pokémon Scarlet and Violet
포켓몬 레전드 Z-A|Pokémon Legends: Z-A
스플래툰 3|Splatoon 3
대난투 스매시브라더스 얼티밋|Super Smash Bros. Ultimate
별의 커비|Kirby
동키콩 바난자|Donkey Kong Bananza
링 피트 어드벤처|Ring Fit Adventure
`,
  ),
  ...list(
    "mobile",
    `
원신|Genshin Impact
붕괴: 스타레일|Honkai: Star Rail
젠레스 존 제로|Zenless Zone Zero
명조: 워더링 웨이브|Wuthering Waves
브롤스타즈|Brawl Stars
클래시 로얄|Clash Royale
클래시 오브 클랜|Clash of Clans
프리 파이어|Garena Free Fire
모바일 레전드|Mobile Legends: Bang Bang
배틀그라운드 모바일|PUBG Mobile
쿠키런: 킹덤|Cookie Run: Kingdom
승리의 여신: 니케|Goddess of Victory: NIKKE
블루 아카이브|Blue Archive
리니지M|Lineage M
포켓몬 GO|Pokémon GO
우마무스메|Umamusume: Pretty Derby
`,
  ),
  ...list(
    "steam",
    `
팰월드|Palworld
리썰 컴퍼니|Lethal Company
스타듀 밸리|Stardew Valley
테라리아|Terraria
헬다이버즈 2|Helldivers 2
발더스 게이트 3|Baldur's Gate 3
러스트|Rust
데드 바이 데이라이트|Dead by Daylight
파스모포비아|Phasmophobia
래프트|Raft
돈 스타브 투게더|Don't Starve Together
할로우 나이트: 실크송|Hollow Knight: Silksong
하데스 2|Hades II
슬레이 더 스파이어|Slay the Spire
뱀파이어 서바이버즈|Vampire Survivors
발라트로|Balatro
언더테일|Undertale
지오메트리 대시|Geometry Dash
빔엔지 드라이브|BeamNG.drive
유로 트럭 시뮬레이터 2|Euro Truck Simulator 2
파피 플레이타임|Poppy Playtime
R.E.P.O.|R.E.P.O.
피크|PEAK
스컬|Skul: The Hero Slayer
산나비|SANABI
데이브 더 다이버|Dave the Diver
`,
  ),
];

// 선택했을 때 신청에 적히는 이름. 로블록스 안의 게임은 뒤에 "· 로블록스"를 붙인다.
export const gameLabel = (g: { ko: string; name: string; kind: GameKind }) =>
  `${g.ko === g.name ? g.name : `${g.ko} (${g.name})`}${g.kind === "roblox" ? " · 로블록스" : ""}`;
