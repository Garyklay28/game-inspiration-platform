import { cookies } from "next/headers";
import { CSV_KINDS, isCsvKind, toCsv } from "@/lib/manage-data";
import { MANAGE_COOKIE, rpc } from "@/lib/site-texts";

// 관리 페이지 「数据」의 CSV 내려받기. 관리 표(httpOnly 쿠키)가 맞을 때만 DB 가 줄을 준다
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const kind = new URL(req.url).searchParams.get("kind") ?? "";
  if (!isCsvKind(kind)) return new Response("not found", { status: 404 });
  const token = (await cookies()).get(MANAGE_COOKIE)?.value;
  if (!token) return new Response("signed out", { status: 401 });

  let rows: Record<string, unknown>[];
  try {
    rows =
      kind === "survey" // 설문은 018_survey.sql 의 따로 된 함수
        ? await rpc<Record<string, unknown>[]>("manage_survey_export", { p_token: token })
        : await rpc<Record<string, unknown>[]>("manage_export", { p_token: token, p_kind: kind });
  } catch (e) {
    const out = String((e as Error)?.message).includes("manage_signed_out");
    return new Response(out ? "signed out" : "failed", { status: out ? 401 : 500 });
  }
  const day = new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10); // 베이징 날짜
  return new Response(toCsv(rows ?? [], CSV_KINDS[kind]), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="cutscene-bilibili-${kind}-${day}.csv"`,
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
