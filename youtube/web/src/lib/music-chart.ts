// 12/17: 쇼츠·릴스에서 많이 쓰이는 곡 목록. 기획안 화면의 "배경 음악"에서 고를 수 있게 보여 준다.
// 자동으로 갱신되지 않는다. 아래 출처를 보고 사람이 손으로 옮겨 적은 것이며, 갱신한 날짜를 함께 적는다.
// 이 곡들은 저작권이 있어 영상 파일에 넣지 않는다. 올릴 때 유튜브·인스타그램 앱의 "사운드 추가"에서 고르면
// 플랫폼이 허용한 범위에서 쓸 수 있다.

export type ChartTrack = { rank: number; title: string; artist: string; seasonal?: boolean };
export type MusicChart = { id: string; ko: string; en: string; basisKo: string; source: string; url: string; tracks: ChartTrack[] };

export const MUSIC_CHART_UPDATED = "2026-12-17";

export const MUSIC_CHARTS: MusicChart[] = [
  {
    id: "shorts-kr",
    ko: "유튜브 쇼츠 · 한국",
    en: "YouTube Shorts · Korea",
    basisKo: "2026년 국내 쇼츠 제작 수 기준 (유튜브 연말 결산, 12월 2일 발표)",
    source: "YouTube Korea 2026 연말 결산",
    url: "https://wowtale.net/2026/12/02/268956/",
    tracks: [
      { rank: 1, title: "Qiu Qiu", artist: "회춘단" },
      { rank: 2, title: "NO BATIDÃO", artist: "ZXKAI, slxughter" },
      { rank: 3, title: "소문의 낙원", artist: "악뮤 (AKMU)" },
      { rank: 4, title: "캐치 캐치", artist: "최예나" },
      { rank: 5, title: "Sweet Potato", artist: "오늘의 일기 (Oneul)" },
      { rank: 6, title: "I Like You", artist: "최성곤" },
      { rank: 7, title: "Suddenly", artist: "I.O.I" },
      { rank: 8, title: "GG EZ", artist: "M.Sasuke" },
      { rank: 9, title: "It's Me", artist: "아일릿 (ILLIT)" },
      { rank: 10, title: "Pretty Girl", artist: "리센느 (RESCENE)" },
    ],
  },
  {
    id: "shorts-us",
    ko: "유튜브 쇼츠 · 미국",
    en: "YouTube Shorts · US",
    basisKo: "2026년 미국 쇼츠 제작 수 기준 (유튜브 공식 블로그 연말 결산)",
    source: "YouTube Blog",
    url: "https://blog.youtube/culture-and-trends/youtube-2026-top-creators-songs-podcasts-trends/",
    tracks: [
      { rank: 1, title: "misery.", artist: "pupsies" },
      { rank: 2, title: "NO BATIDÃO", artist: "ZXKAI, slxughter" },
      { rank: 3, title: "Gut Genug", artist: "KITSCHKRIEG, Blumengarten, Shirin David" },
      { rank: 4, title: "Babydoll", artist: "Dominic Fike" },
      { rank: 5, title: "Lush Life", artist: "Zara Larsson" },
    ],
  },
  {
    id: "reels-week",
    ko: "인스타그램 릴스 · 이번 주",
    en: "Instagram Reels · this week",
    basisKo: "최근 7일 동안 새 릴스에 쓰인 수 기준 (Virlo 집계, 12월 15일)",
    source: "Virlo",
    url: "https://virlo.ai/data/trending-songs-on-instagram",
    tracks: [
      { rank: 1, title: "VOGUE (feat. Tame Impala & FKA Twigs)", artist: "Don Toliver" },
      { rank: 2, title: "Hot Cocoa Swing", artist: "Peaceful Reveries", seasonal: true },
      { rank: 3, title: "December Magic", artist: "Peaceful Reveries", seasonal: true },
    ],
  },
];

export const trackLabel = (t: ChartTrack) => `${t.title} — ${t.artist}`;
// 차트 순위만 보고 고른 추천(영상 분위기와 맞는지는 사람이 들어 보고 정한다).
export const CHART_PICKS = [MUSIC_CHARTS[0].tracks[0], MUSIC_CHARTS[0].tracks[1], MUSIC_CHARTS[2].tracks[0]].map(trackLabel);
