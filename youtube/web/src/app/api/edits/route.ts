import { NextResponse } from "next/server";
import { requestRerender, sanitizeTimeline } from "@/lib/db";

// 12/15: 편집 화면(/youtube/edit)의 "내보내기". 고친 타임라인을 저장하고 워커에
// 다시 렌더를 맡긴다. 로그인이 없어 신청 번호 + 신청 때 적은 이메일이 맞아야 받는다
// (/youtube/my 조회와 같은 수준).
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as {
    id?: string;
    email?: string;
    title?: string;
    timeline?: unknown;
    choice?: unknown;
  } | null;
  if (!body?.id || !body.email) {
    return NextResponse.json({ status: "missing_fields" }, { status: 400 });
  }

  const timeline = sanitizeTimeline(body.timeline);
  const total = timeline.reduce((sum, s) => sum + (s.out - s.in) / s.speed, 0);
  if (timeline.length === 0 || total < 3 || total > 180) {
    return NextResponse.json({ status: "bad_length", total }, { status: 400 });
  }

  const result = await requestRerender(String(body.id), body.email.trim(), timeline, String(body.title ?? "").slice(0, 80), body.choice);
  const code = result === "ok" ? 200 : result === "not_found" ? 404 : result === "busy" ? 409 : 500;
  return NextResponse.json({ status: result }, { status: code });
}
