import { NextResponse } from "next/server";
import { createRequest } from "@/lib/db";

// 결제로 받은 크레딧을 실제로 쓰는 경로. 12/15: 결제 완료 화면이
// 요금제/Admin으로만 돌아가고 "써볼" 곳이 없다는 지적 반영 — 신청을 받아
// Admin 큐에 쌓고, 실제 제작은 사람이 yt_pipeline으로 직접 한다.
export async function POST(req: Request) {
  const form = await req.formData();
  const email = String(form.get("email") ?? "").trim();
  const game = String(form.get("game") ?? "").trim();
  const note = String(form.get("note") ?? "").trim();
  const credits = Number(form.get("credits") ?? 0) || 0;

  if (!email || !game) {
    return NextResponse.json({ status: "missing_fields" }, { status: 400 });
  }

  await createRequest({ email, game, note, creditsReserved: credits });

  const url = new URL("/youtube/my", req.url);
  url.searchParams.set("email", email);
  url.searchParams.set("submitted", "1");
  return NextResponse.redirect(url, { status: 303 });
}
