import { NextResponse } from "next/server";
import { TICKET_STATUSES, updateTicket, type TicketStatus } from "@/lib/support";

// 관리자: 문의 상태·답변·내부 메모 저장. /api/admin/* 는 src/proxy.ts 에서 로그인 세션으로 잠겨 있다.
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { id?: string; status?: string; adminReply?: string; adminMemo?: string };
  if (!body.id) return NextResponse.json({ error: "id가 없습니다." }, { status: 400 });
  const status = (TICKET_STATUSES as readonly string[]).includes(body.status ?? "") ? (body.status as TicketStatus) : undefined;
  const ok = await updateTicket(body.id, {
    status,
    adminReply: typeof body.adminReply === "string" ? body.adminReply.slice(0, 4000) : undefined,
    adminMemo: typeof body.adminMemo === "string" ? body.adminMemo.slice(0, 2000) : undefined,
  });
  return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "저장에 실패했습니다." }, { status: 500 });
}
