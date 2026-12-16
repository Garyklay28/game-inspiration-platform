// 12/17: 신청 화면 옆에 보여 주는 "지금 유튜브에서 많이 보는 게임" 순위.
// 자동으로 갱신되지 않는다. 아래 출처의 표를 사람이 옮겨 적은 것이고, 옮긴 날짜를 함께 적는다.
// 기준: 최근 7일 동안 올라온 영상의 조회수 합계(Let's Play Index 가 추적하는 채널 기준이라 유튜브 전체 수치는 아니다).

export type RankedGame = { rank: number; name: string; ko: string; views: number; videos: number };

export const GAME_RANKING_UPDATED = "2026-12-17";
export const GAME_RANKING_SOURCE = { name: "Let's Play Index", url: "https://www.letsplayindex.com/games" };

export const GAME_RANKING: RankedGame[] = [
  { rank: 1, name: "Roblox", ko: "로블록스", views: 58266428, videos: 1305 },
  { rank: 2, name: "Garena Free Fire", ko: "프리 파이어", views: 41081053, videos: 2781 },
  { rank: 3, name: "Grand Theft Auto VI", ko: "GTA 6", views: 33267929, videos: 1308 },
  { rank: 4, name: "Minecraft", ko: "마인크래프트", views: 17898062, videos: 562 },
  { rank: 5, name: "Fortnite", ko: "포트나이트", views: 14647383, videos: 429 },
  { rank: 6, name: "Pro Evolution Soccer 2013", ko: "위닝일레븐 2013", views: 13067977, videos: 10 },
  { rank: 7, name: "Mobile Legends: Bang Bang", ko: "모바일 레전드", views: 11717699, videos: 952 },
  { rank: 8, name: "BeamNG.drive", ko: "빔엔지 드라이브", views: 9543054, videos: 115 },
  { rank: 9, name: "Geometry Dash", ko: "지오메트리 대시", views: 5857792, videos: 15 },
  { rank: 10, name: "Genshin Impact", ko: "원신", views: 5601299, videos: 238 },
  { rank: 11, name: "Sonic the Hedgehog", ko: "소닉 더 헤지혹", views: 5364895, videos: 22 },
  { rank: 12, name: "Grand Theft Auto V", ko: "GTA 5", views: 5360440, videos: 248 },
  { rank: 13, name: "Honkai: Star Rail", ko: "붕괴: 스타레일", views: 3769255, videos: 99 },
  { rank: 14, name: "K.I.A", ko: "K.I.A", views: 3701025, videos: 37 },
  { rank: 15, name: "Overwatch 2", ko: "오버워치 2", views: 3673285, videos: 109 },
  { rank: 16, name: "Super Mario Maker 2", ko: "슈퍼 마리오 메이커 2", views: 3426962, videos: 31 },
  { rank: 17, name: "Undertale", ko: "언더테일", views: 3382965, videos: 43 },
  { rank: 18, name: "Wuthering Waves", ko: "명조: 워더링 웨이브", views: 3113449, videos: 75 },
  { rank: 19, name: "League of Legends", ko: "리그 오브 레전드", views: 3101894, videos: 290 },
  { rank: 20, name: "Deep Freeze", ko: "Deep Freeze", views: 3059322, videos: 5 },
];
