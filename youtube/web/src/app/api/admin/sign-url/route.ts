import { NextResponse } from "next/server";
import { getSignedVideoUrl } from "@/lib/db";

// Admin이 고객이 올린 원본 녹화(비공개 Storage 경로)를 보러 갈 때, 짧게 유효한
// 서명 URL로 바꿔서 그 자리에서 리다이렉트한다. /api/admin/* 전체가 proxy.ts에서
// 로그인 세션으로 잠겨 있다.
export async function GET(req: Request) {
  const path = new URL(req.url).searchParams.get("path");
  if (!path) {
    return NextResponse.json({ error: "path가 없습니다." }, { status: 400 });
  }

  const signedUrl = await getSignedVideoUrl(path, 600);
  if (!signedUrl) {
    return NextResponse.json({ error: "서명 URL을 만들 수 없습니다." }, { status: 503 });
  }
  return NextResponse.redirect(signedUrl);
}
