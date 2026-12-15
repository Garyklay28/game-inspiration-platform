import { NextResponse } from "next/server";
import { liveTexts } from "@/lib/site-texts";

// 메인 사이트(정적 페이지)가 발표된 글을 가져가는 곳. 누구나 볼 수 있는 글이라 아무 사이트에서나 읽게 둔다.
// Vercel CDN 만 30초 동안 같은 답을 준다 → 발표하면 메인 사이트는 30초쯤 안에 바뀐다.
// 브라우저는 매번 새로 묻는다 (브라우저까지 오래된 답을 쓰게 하면 발표한 글이 몇 분씩 늦게 보인다)
export async function GET() {
  const texts = Object.fromEntries(
    Object.entries(await liveTexts())
      .filter(([k]) => k.startsWith("main."))
      .map(([k, v]) => [k.slice(5), v]),
  );
  return NextResponse.json(
    { texts },
    {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "no-cache",
        "Vercel-CDN-Cache-Control": "max-age=30, stale-while-revalidate=30",
      },
    },
  );
}
