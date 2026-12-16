// 사용자 설문(VOC) 문항. 사용자 화면·관리자 화면·저장 검증이 같은 목록을 쓴다.
// 5점 문항: 1 = 전혀 아니다, 5 = 매우 그렇다.
export const LIKERT = [
  { id: "ease", ko: "신청 과정이 쉬웠다", en: "Requesting a video was easy" },
  { id: "quality", ko: "결과 영상의 컷과 자막이 마음에 든다", en: "I like the cuts and captions of the result" },
  { id: "plan", ko: "기획안이 영상 방향을 이해하는 데 도움이 됐다", en: "The plan helped me understand the video's direction" },
  { id: "speed", ko: "영상이 나올 때까지 기다린 시간이 적당했다", en: "The waiting time was reasonable" },
  { id: "editor", ko: "편집 화면에서 원하는 대로 고칠 수 있었다", en: "I could adjust the video the way I wanted in the editor" },
  { id: "price", ko: "크레딧 가격이 적당하다", en: "The credit pricing is reasonable" },
] as const;

export const EXPERIENCE = [
  { id: "none", ko: "올려 본 적 없음", en: "Never uploaded" },
  { id: "sometimes", ko: "가끔 올림", en: "Upload sometimes" },
  { id: "regular", ko: "정기적으로 올림", en: "Upload regularly" },
] as const;

export type SurveyResponse = {
  id: string;
  email: string | null;
  experience: string;
  game: string;
  scores: Record<string, number>; // 문항 id → 1~5
  nps: number | null; // 0~10
  good: string;
  bad: string;
  wish: string;
  createdAt: string;
};
