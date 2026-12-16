import { NextResponse } from "next/server";
import { currentEmail } from "@/lib/account";
import { saveSurvey } from "@/lib/survey";
import { EXPERIENCE, LIKERT } from "@/lib/survey-types";

// 설문 응답 저장. 로그인 없이도 낼 수 있고, 계정이 있으면 이메일을 함께 남긴다.
export async function POST(req: Request) {
  const form = await req.formData();
  const scores: Record<string, number> = {};
  for (const q of LIKERT) {
    const v = Number(form.get(`q_${q.id}`));
    if (Number.isInteger(v) && v >= 1 && v <= 5) scores[q.id] = v;
  }
  const npsRaw = form.get("nps");
  const npsNum = npsRaw === null || npsRaw === "" ? NaN : Number(npsRaw);
  const text = (k: string, n: number) => String(form.get(k) ?? "").trim().slice(0, n);
  const experience = text("experience", 20);

  if (Object.keys(scores).length < 3) {
    return NextResponse.redirect(new URL("/youtube/survey?error=1", req.url), { status: 303 });
  }
  const ok = await saveSurvey({
    email: await currentEmail(),
    experience: EXPERIENCE.some((e) => e.id === experience) ? experience : "",
    game: text("game", 80),
    scores,
    nps: Number.isInteger(npsNum) && npsNum >= 0 && npsNum <= 10 ? npsNum : null,
    good: text("good", 2000),
    bad: text("bad", 2000),
    wish: text("wish", 2000),
  });
  return NextResponse.redirect(new URL(ok ? "/youtube/survey?sent=1" : "/youtube/survey?error=2", req.url), { status: 303 });
}
