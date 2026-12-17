import { NextResponse } from "next/server";
import { createRequest } from "@/lib/db";
import { REQUEST_COST, getCurrentAccount, spendCredits } from "@/lib/account";
import { ensureGameTrend } from "@/lib/game-trend";

// 결제로 받은 크레딧을 실제로 쓰는 경로. 12/15: 결제 완료 화면이
// 요금제/Admin으로만 돌아가고 "써볼" 곳이 없다는 지적 반영 — 신청을 받아
// Admin 큐에 쌓고, 실제 제작은 사람이 yt_pipeline으로 직접 한다.
// 12/15 추가: 녹화 영상을 텍스트로 "어디 있다"고만 적던 것에서, 실제 파일을
// Supabase Storage(yt-recordings, 비공개)에 올리는 것으로 바꿨다. 파일 자체는
// Vercel 서버리스 함수의 4.5MB 본문 제한을 피해 브라우저가 직접 올리고
// (/api/requests/upload-url), 여기는 그 결과 경로(recordingPath)만 받는다.
export async function POST(req: Request) {
  const form = await req.formData();
  const game = String(form.get("game") ?? "").trim();
  const note = String(form.get("note") ?? "").trim();
  const recordingPath = String(form.get("recordingPath") ?? "").trim() || null;
  const wantsRecordingRaw = String(form.get("wantsRecording") ?? "").trim();
  const wantsRecording = wantsRecordingRaw === "yes" || wantsRecordingRaw === "no" ? wantsRecordingRaw : null;
  const imagePathsRaw = String(form.get("imagePaths") ?? "").trim();
  const imagePaths = imagePathsRaw ? (JSON.parse(imagePathsRaw) as string[]) : null;

  const wantsReview = String(form.get("wantsReview") ?? "yes") !== "no";

  if (!game) {
    return NextResponse.json({ status: "missing_fields" }, { status: 400 });
  }

  // 12/15: 신청은 계정(이메일)으로 하고, 1건에 REQUEST_COST 크레딧을 쓴다.
  const account = await getCurrentAccount();
  if (!account) {
    return NextResponse.json({ status: "no_account" }, { status: 401 });
  }
  // 12/17: 이 게임의 인기 쇼츠 요약(길이, 제목 형식)을 먼저 받아 둔다. 워커가 신청을 가져가 기획안을 쓸 때 근거로 쓴다.
  await Promise.race([ensureGameTrend(game), new Promise((r) => setTimeout(r, 9000))]);

  if (!(await spendCredits(account, REQUEST_COST, "video_edit"))) {
    return NextResponse.json({ status: "insufficient_credits", need: REQUEST_COST }, { status: 402 });
  }

  const email = account.email;
  await createRequest({
    email,
    game,
    note,
    creditsReserved: REQUEST_COST,
    recordingPath,
    wantsRecording,
    imagePaths,
    wantsReview,
  });

  const url = new URL("/youtube/my", req.url);
  url.searchParams.set("email", email);
  url.searchParams.set("submitted", "1");
  return NextResponse.redirect(url, { status: 303 });
}
