import { NextResponse } from "next/server";
import { createRecordingUploadUrl } from "@/lib/db";

// 12/15: 신청 폼에서 녹화 영상(혹은 녹화 대신 올리는 이미지)을 올리기 전, 브라우저가
// Supabase Storage에 직접 PUT할 수 있는 서명된 업로드 URL을 발급한다. 로그인이
// 없어서 누구나 호출할 수 있지만, 결과는 "이 한 파일을 recordings/ 또는 images/
// 밑에 한 번 올릴 수 있는 URL" 하나뿐이라 다른 데이터를 읽거나 바꿀 수 없다.
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as {
    filename?: string;
    folder?: "recordings" | "images";
  };
  const filename = (body.filename ?? "recording").trim() || "recording";
  const folder = body.folder === "images" ? "images" : "recordings";

  const result = await createRecordingUploadUrl(folder, filename);
  if (!result) {
    return NextResponse.json(
      { error: "업로드 URL을 만들 수 없습니다 (Supabase 연결 확인 필요)." },
      { status: 503 },
    );
  }
  return NextResponse.json(result);
}
