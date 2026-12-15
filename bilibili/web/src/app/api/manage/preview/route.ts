import { cookies, draftMode } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { MANAGE_COOKIE, manageTexts } from "@/lib/site-texts";

// 관리 페이지의 미리 보기를 켜고 끈다. 켤 때는 관리 표가 맞아야 한다 (손님이 이 주소를 열어도 초안은 안 보인다)
export async function GET(req: NextRequest) {
  const dm = await draftMode();
  if (req.nextUrl.searchParams.has("off")) {
    dm.disable();
  } else if (await manageTexts((await cookies()).get(MANAGE_COOKIE)?.value)) {
    dm.enable();
  } else {
    return NextResponse.redirect(new URL("/manage", req.url));
  }
  return NextResponse.redirect(new URL("/", req.url));
}
