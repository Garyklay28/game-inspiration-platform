import { NextResponse } from "next/server";
import { getGameRanking } from "@/lib/game-live";

// 게임 순위와, 순위를 만들 때 영상이 어떻게 묶였는지(묶인 제목·안 묶인 제목)를 그대로 보여 준다.
// 유튜브 인기 급상승에 공개된 영상 제목뿐이라 비밀 값은 없다. 별칭 목록을 다듬을 때 본다.
export async function GET() {
  return NextResponse.json(await getGameRanking());
}
