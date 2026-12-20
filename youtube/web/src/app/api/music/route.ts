import { NextResponse } from "next/server";
import { searchMusic } from "@/lib/music-search";

// 12/21: 기획안의 "공개 음악 찾기". 상업 이용과 고쳐 쓰기가 되는 곡만 돌려준다.
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q") ?? "";
  if (!q.trim()) return NextResponse.json({ tracks: [] });
  return NextResponse.json(await searchMusic(q));
}
