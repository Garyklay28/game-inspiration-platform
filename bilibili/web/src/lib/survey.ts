// /survey 사용자 설문의 문항 (supabase/018_survey.sql 과 같은 id·순서). 결과 아래 세 가지 평가(010_feedback)와 따로,
// 서비스 전체를 써 본 느낌을 묻는다. 클라이언트·서버 둘 다 쓰므로 서버 전용 모듈을 들이지 않는다
import type { Pair } from "./support";

export const EXPERIENCE: (Pair & { id: string })[] = [
  { id: "none", zh: "还没发过", ko: "아직 올려 본 적 없다" },
  { id: "sometimes", zh: "偶尔发", ko: "가끔 올린다" },
  { id: "regular", zh: "经常发（每周至少一条）", ko: "자주 올린다 (일주일에 한 편 이상)" },
];

/** 5점 문항. id 는 018_survey.sql 의 survey_items() 와 같아야 한다 */
export const LIKERT: (Pair & { id: string; short: Pair })[] = [
  { id: "trends", zh: "趋势和排行帮我找到了值得做的游戏选题", ko: "트렌드와 랭킹이 만들 만한 게임 주제를 찾는 데 도움이 됐다", short: { zh: "趋势", ko: "트렌드" } },
  { id: "plan", zh: "策划案可以直接用，或者稍微改改就能用", ko: "기획안을 그대로, 또는 조금만 고쳐서 쓸 수 있다", short: { zh: "策划案", ko: "기획안" } },
  { id: "storyboard", zh: "看了分镜，我知道每个镜头该录什么", ko: "콘티를 보고 장면마다 무엇을 녹화할지 알 수 있었다", short: { zh: "分镜", ko: "콘티" } },
  { id: "film", zh: "自动成片的质量够发 B站", ko: "자동 영상의 품질이 빌리빌리에 올릴 만하다", short: { zh: "成片", ko: "영상" } },
  { id: "ease", zh: "第一次用也不难上手", ko: "처음 써도 어렵지 않았다", short: { zh: "上手", ko: "사용 편의" } },
  { id: "speed", zh: "等待的时间可以接受", ko: "기다리는 시간이 괜찮았다", short: { zh: "等待", ko: "대기 시간" } },
  { id: "price", zh: "积分和会员的价格合理", ko: "크레딧과 멤버십 가격이 적당하다", short: { zh: "价格", ko: "가격" } },
];

/** 주관식 세 문항 */
export const OPEN: (Pair & { id: "good" | "bad" | "wish" })[] = [
  { id: "good", zh: "觉得好用的地方", ko: "좋았던 점" },
  { id: "bad", zh: "不方便或卡住的地方", ko: "불편했거나 막혔던 점" },
  { id: "wish", zh: "希望以后加上的功能", ko: "있었으면 하는 기능" },
];

/** 관리 페이지 「数据」가 받는 집계 (018_survey.sql 의 manage_survey) */
export type SurveyStats = {
  n: number;
  signed: number;
  anon: number;
  hidden: number;
  ko: number;
  items: { id: string; n: number; avg: number | null }[];
  nps: { n: number; pro: number; det: number; score: number | null };
  experience: { none: number; sometimes: number; regular: number; blank: number };
  said: { at: string; who: string | null; test: boolean; lang: string; game: string; nps: number | null; good: string; bad: string; wish: string }[];
};
