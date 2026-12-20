import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { SITE_TEXT_TAG, saveSiteText } from "@/lib/site-text";
import { TEXT_KEY } from "@/lib/text-key";

// 12/20: 관리자가 화면에서 고친 문구를 저장한다. 관리자 주소에서 로그인한 상태로만 올 수 있다(proxy.ts).
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { key?: string; ko?: unknown; en?: unknown; reset?: boolean } | null;
  if (!body?.key || !TEXT_KEY.test(body.key)) return NextResponse.json({ status: "bad_key" }, { status: 400 });
  const ko = body.reset ? null : typeof body.ko === "string" ? body.ko : null;
  const en = body.reset ? null : typeof body.en === "string" ? body.en : null;
  if (!body.reset && ko === null && en === null) return NextResponse.json({ status: "empty" }, { status: 400 });
  if (ko !== null && !ko.trim()) return NextResponse.json({ status: "blank" }, { status: 400 });
  const all = await saveSiteText(body.key, ko, en);
  if (!all) return NextResponse.json({ status: "failed" }, { status: 500 });
  revalidateTag(SITE_TEXT_TAG, { expire: 0 });
  return NextResponse.json({ status: "ok", overrides: all });
}
