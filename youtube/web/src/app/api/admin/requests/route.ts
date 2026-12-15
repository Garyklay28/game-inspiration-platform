import { NextResponse } from "next/server";
import { updateRequest } from "@/lib/db";

// Admin에서 신청 상태·완성 영상 링크를 갱신한다. /api/admin/* 전체가
// src/proxy.ts에서 로그인 세션으로 잠겨 있다.
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as {
    id?: string;
    status?: "접수됨" | "작업중" | "완료";
    videoUrl?: string;
  };

  if (!body.id) {
    return NextResponse.json({ error: "id가 없습니다." }, { status: 400 });
  }

  await updateRequest(body.id, {
    status: body.status,
    videoUrl: body.videoUrl !== undefined ? body.videoUrl || null : undefined,
  });

  return NextResponse.json({ ok: true });
}
