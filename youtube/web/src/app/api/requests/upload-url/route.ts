import { NextResponse } from "next/server";
import { createPartUploadUrl, createPartsBase, createRecordingUploadUrl } from "@/lib/db";

// 12/15: 신청 폼에서 녹화 영상(혹은 녹화 대신 올리는 이미지)을 올리기 전, 브라우저가
// Supabase Storage에 직접 PUT할 수 있는 서명된 업로드 URL을 발급한다. 로그인이
// 없어서 누구나 호출할 수 있지만, 결과는 "이 한 파일을 recordings/ 또는 images/
// 밑에 한 번 올릴 수 있는 URL" 하나뿐이라 다른 데이터를 읽거나 바꿀 수 없다.
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as {
    filename?: string;
    folder?: "recordings" | "images" | "audio"; // audio: 기획안에서 고객이 직접 올리는 배경 음악
    chunked?: boolean; // 큰 녹화본을 조각으로 올리기 시작할 때: 조각을 담을 폴더 이름을 받는다
    base?: string; // 그 폴더
    part?: number; // 몇 번째 조각인지(0부터)
  };
  // 12/17: 50MB 가 넘는 녹화본은 조각으로 나눠 올린다. 조각마다 "그 한 조각을 올릴 수 있는 URL" 하나만 준다.
  if (body.chunked) {
    const base = await createPartsBase((body.filename ?? "recording").trim() || "recording");
    return base ? NextResponse.json({ base }) : NextResponse.json({ error: "no storage" }, { status: 503 });
  }
  if (body.base !== undefined) {
    const part = await createPartUploadUrl(String(body.base), Number(body.part));
    return part ? NextResponse.json(part) : NextResponse.json({ error: "bad part" }, { status: 400 });
  }
  const filename = (body.filename ?? "recording").trim() || "recording";
  const folder = body.folder === "images" ? "images" : body.folder === "audio" ? "audio" : "recordings";
  if (folder === "audio" && !/\.(mp3|m4a|wav|aac|ogg)$/i.test(filename)) {
    return NextResponse.json({ error: "음악 파일은 mp3, m4a, wav, aac, ogg 만 받습니다." }, { status: 400 });
  }

  const result = await createRecordingUploadUrl(folder, filename);
  if (!result) {
    return NextResponse.json(
      { error: "업로드 URL을 만들 수 없습니다 (Supabase 연결 확인 필요)." },
      { status: 503 },
    );
  }
  return NextResponse.json(result);
}
