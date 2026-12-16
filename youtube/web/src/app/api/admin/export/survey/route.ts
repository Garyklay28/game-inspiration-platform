import { getSurveys } from "@/lib/survey";
import { LIKERT } from "@/lib/survey-types";

// 설문 응답 CSV. /api/admin/* 는 src/proxy.ts 에서 로그인 세션으로 잠겨 있다.
export async function GET() {
  const all = await getSurveys();
  // 엑셀에서 수식으로 읽히지 않게 =, +, -, @ 로 시작하는 주관식 답 앞에 작은따옴표를 붙인다.
  const cell = (v: unknown) => {
    const t = String(v ?? "");
    return `"${(/^[=+\-@]/.test(t) && typeof v === "string" ? "'" + t : t).replace(/"/g, '""')}"`;
  };
  const head = ["id", "created_at", "email", "experience", "game", ...LIKERT.map((q) => q.id), "nps", "good", "bad", "wish"];
  const rows = all.map((r) =>
    [r.id, r.createdAt, r.email, r.experience, r.game, ...LIKERT.map((q) => r.scores[q.id] ?? ""), r.nps ?? "", r.good, r.bad, r.wish].map(cell).join(","),
  );
  return new Response("﻿" + [head.join(","), ...rows].join("\n"), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="survey.csv"' },
  });
}
