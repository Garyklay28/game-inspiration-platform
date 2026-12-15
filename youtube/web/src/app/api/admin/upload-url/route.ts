import { NextResponse } from "next/server";
import { createRecordingUploadUrl } from "@/lib/db";

// Admin이 완성 영상을 올릴 때 쓰는 서명 업로드 URL 발급. /api/admin/* 전체가
// proxy.ts에서 로그인 세션으로 잠겨 있다. 큰 mp4도 Vercel 함수 본문 제한(4.5MB) 없이
// 브라우저가 Supabase Storage(yt-recordings/finals)로 직접 올릴 수 있게 한다.
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { filename?: string };
  const filename = (body.filename ?? "final").trim() || "final";

  const result = await createRecordingUploadUrl("finals", filename);
  if (!result) {
    return NextResponse.json(
      { error: "업로드 URL을 만들 수 없습니다 (Supabase 연결 확인 필요)." },
      { status: 503 },
    );
  }
  return NextResponse.json(result);
}
