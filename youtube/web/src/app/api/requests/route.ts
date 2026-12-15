import { NextResponse } from "next/server";
import { createRequest } from "@/lib/db";

// 결제로 받은 크레딧을 실제로 쓰는 경로. 12/15: 결제 완료 화면이
// 요금제/Admin으로만 돌아가고 "써볼" 곳이 없다는 지적 반영 — 신청을 받아
// Admin 큐에 쌓고, 실제 제작은 사람이 yt_pipeline으로 직접 한다.
// 12/15 추가: 녹화 영상을 텍스트로 "어디 있다"고만 적던 것에서, 실제 파일을
// Supabase Storage(yt-recordings, 비공개)에 올리는 것으로 바꿨다. 파일 자체는
// Vercel 서버리스 함수의 4.5MB 본문 제한을 피해 브라우저가 직접 올리고
// (/api/requests/upload-url), 여기는 그 결과 경로(recordingPath)만 받는다.
export async function POST(req: Request) {
  const form = await req.formData();
  const email = String(form.get("email") ?? "").trim();
  const game = String(form.get("game") ?? "").trim();
  const note = String(form.get("note") ?? "").trim();
  const credits = Number(form.get("credits") ?? 0) || 0;
  const recordingPath = String(form.get("recordingPath") ?? "").trim() || null;
  const wantsRecordingRaw = String(form.get("wantsRecording") ?? "").trim();
  const wantsRecording = wantsRecordingRaw === "yes" || wantsRecordingRaw === "no" ? wantsRecordingRaw : null;
  const imagePathsRaw = String(form.get("imagePaths") ?? "").trim();
  const imagePaths = imagePathsRaw ? (JSON.parse(imagePathsRaw) as string[]) : null;

  if (!email || !game) {
    return NextResponse.json({ status: "missing_fields" }, { status: 400 });
  }

  await createRequest({
    email,
    game,
    note,
    creditsReserved: credits,
    recordingPath,
    wantsRecording,
    imagePaths,
  });

  const url = new URL("/youtube/my", req.url);
  url.searchParams.set("email", email);
  url.searchParams.set("submitted", "1");
  return NextResponse.redirect(url, { status: 303 });
}
