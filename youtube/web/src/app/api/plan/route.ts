import { NextResponse } from "next/server";
import { confirmPlan, type PlanChoice } from "@/lib/db";

// 12/17: 기획안 화면의 "이대로 영상 만들기". 고친 제목·자막·고른 형식을 저장하고 워커에 제작을 맡긴다.
// 로그인이 없어 신청 번호 + 신청 때 적은 이메일이 맞아야 받는다(/youtube/my 조회와 같은 수준).
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as {
    id?: string;
    email?: string;
    title?: string;
    keep?: unknown;
    captions?: unknown;
    sfx?: unknown;
    choice?: PlanChoice;
  } | null;
  if (!body?.id || !body.email) {
    return NextResponse.json({ status: "missing_fields" }, { status: 400 });
  }
  const keep = Array.isArray(body.keep) ? body.keep.slice(0, 40).map((k) => k !== false) : [];
  const captions = Array.isArray(body.captions) ? body.captions.slice(0, 40).map((c) => String(c ?? "")) : [];
  const sfx = Array.isArray(body.sfx) ? body.sfx.slice(0, 40).map((c) => String(c ?? "")) : [];
  const result = await confirmPlan(String(body.id), body.email.trim(), {
    title: String(body.title ?? ""),
    keep,
    captions,
    sfx,
    choice: (body.choice ?? {}) as PlanChoice,
  });
  const code = result === "ok" ? 200 : result === "not_found" ? 404 : result === "not_ready" ? 409 : result === "empty" ? 400 : 500;
  return NextResponse.json({ status: result }, { status: code });
}
