import { connection } from "next/server";
import { getServerSupabase } from "./supabase";
import { readStore, writeStore } from "./mock-store";
import { LIKERT, type SurveyResponse } from "./survey-types";

// 12/16 교수님 피드백: 사용자 테스트 설문과 VOC. 응답은 supabase 의 survey_responses 에 쌓이고
// 관리자 화면에서 평균·추천 점수·주관식 답을 본다. 환경변수가 없으면 파일 저장소로 폴백.
type Row = {
  id: number;
  email: string | null;
  experience: string;
  game: string;
  scores: Record<string, number> | null;
  nps: number | null;
  good: string;
  bad: string;
  wish: string;
  created_at: string;
};

export async function saveSurvey(input: Omit<SurveyResponse, "id" | "createdAt">): Promise<boolean> {
  const sb = getServerSupabase();
  if (!sb) {
    const all = readStore<SurveyResponse[]>("survey", []);
    all.unshift({ ...input, id: String(Date.now()), createdAt: new Date().toISOString() });
    writeStore("survey", all);
    return true;
  }
  const { error } = await sb.from("survey_responses").insert({
    email: input.email,
    experience: input.experience,
    game: input.game,
    scores: input.scores,
    nps: input.nps,
    good: input.good,
    bad: input.bad,
    wish: input.wish,
  });
  return !error;
}

export async function getSurveys(): Promise<SurveyResponse[]> {
  await connection();
  const sb = getServerSupabase();
  if (!sb) return readStore<SurveyResponse[]>("survey", []);
  const { data, error } = await sb
    .from("survey_responses")
    .select("id, email, experience, game, scores, nps, good, bad, wish, created_at")
    .order("created_at", { ascending: false })
    .limit(500);
  if (error || !data) return [];
  return (data as Row[]).map((r) => ({
    id: String(r.id),
    email: r.email,
    experience: r.experience,
    game: r.game,
    scores: r.scores ?? {},
    nps: r.nps,
    good: r.good,
    bad: r.bad,
    wish: r.wish,
    createdAt: r.created_at,
  }));
}

/** 문항별 평균과 분포, 추천 점수(NPS = 9~10점 비율 − 0~6점 비율). 응답 수가 0이면 값은 null. */
export function summarize(all: SurveyResponse[]) {
  const items = LIKERT.map((q) => {
    const vals = all.map((r) => r.scores[q.id]).filter((v): v is number => typeof v === "number" && v >= 1 && v <= 5);
    const dist = [1, 2, 3, 4, 5].map((n) => vals.filter((v) => v === n).length);
    return { ...q, n: vals.length, mean: vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : null, dist };
  });
  const nps = all.map((r) => r.nps).filter((v): v is number => typeof v === "number");
  const promoters = nps.filter((v) => v >= 9).length;
  const detractors = nps.filter((v) => v <= 6).length;
  return {
    n: all.length,
    items,
    npsN: nps.length,
    nps: nps.length ? Math.round(((promoters - detractors) / nps.length) * 100) : null,
    npsMean: nps.length ? nps.reduce((s, v) => s + v, 0) / nps.length : null,
  };
}
