import { NextResponse } from "next/server";
import { searchRemoteGames } from "@/lib/game-search";

// 신청 화면의 게임 검색: 스팀·로블록스에서 이름이 맞는 게임을 찾아 준다.
export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 40);
  if (q.length < 2) return NextResponse.json({ steam: [], roblox: [] });
  return NextResponse.json(await searchRemoteGames(q.toLowerCase()));
}
