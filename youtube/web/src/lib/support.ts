import { connection } from "next/server";
import { getServerSupabase } from "./supabase";
import { readStore, writeStore } from "./mock-store";

// 12/16 교수님 피드백: 문의 게시판. 사용자가 문의를 남기면 접수 → 처리 중 → 답변 완료로
// 상태가 바뀌고, 관리자 화면에서 답변과 내부 메모를 적는다.
// 테이블: supabase/credit_schema.sql 의 support_tickets. 환경변수가 없으면 파일 저장소로 폴백.
import type { Ticket, TicketStatus } from "./support-types";
export { TICKET_CATEGORIES, TICKET_STATUSES, type Ticket, type TicketStatus } from "./support-types";

type Row = {
  id: number;
  email: string;
  category: string;
  title: string;
  body: string;
  status: TicketStatus;
  admin_reply: string | null;
  admin_memo: string | null;
  created_at: string;
  replied_at: string | null;
};

const COLS = "id, email, category, title, body, status, admin_reply, admin_memo, created_at, replied_at";
const map = (r: Row): Ticket => ({
  id: String(r.id),
  email: r.email,
  category: r.category,
  title: r.title,
  body: r.body,
  status: r.status,
  adminReply: r.admin_reply,
  adminMemo: r.admin_memo,
  createdAt: r.created_at,
  repliedAt: r.replied_at,
});

/** email 을 주면 그 사람 문의만(내부 메모는 뺀다), 안 주면 전체(관리자용). */
export async function getTickets(email?: string): Promise<Ticket[]> {
  await connection();
  const sb = getServerSupabase();
  let all: Ticket[];
  if (!sb) {
    all = readStore<Ticket[]>("tickets", []);
    if (email) all = all.filter((t) => t.email === email);
  } else {
    let q = sb.from("support_tickets").select(COLS).order("created_at", { ascending: false }).limit(200);
    if (email) q = q.eq("email", email);
    const { data, error } = await q;
    if (error || !data) return [];
    all = (data as Row[]).map(map);
  }
  return email ? all.map((t) => ({ ...t, adminMemo: null })) : all;
}

export async function createTicket(input: { email: string; category: string; title: string; body: string }): Promise<boolean> {
  const sb = getServerSupabase();
  if (!sb) {
    const all = readStore<Ticket[]>("tickets", []);
    all.unshift({
      id: String(Date.now()),
      ...input,
      status: "접수",
      adminReply: null,
      adminMemo: null,
      createdAt: new Date().toISOString(),
      repliedAt: null,
    });
    writeStore("tickets", all);
    return true;
  }
  const { error } = await sb.from("support_tickets").insert(input);
  return !error;
}

export async function updateTicket(
  id: string,
  patch: { status?: TicketStatus; adminReply?: string; adminMemo?: string },
): Promise<boolean> {
  const sb = getServerSupabase();
  if (!sb) {
    const all = readStore<Ticket[]>("tickets", []);
    const t = all.find((x) => x.id === id);
    if (!t) return false;
    if (patch.status) t.status = patch.status;
    if (patch.adminReply !== undefined) {
      t.adminReply = patch.adminReply || null;
      t.repliedAt = patch.adminReply ? new Date().toISOString() : null;
    }
    if (patch.adminMemo !== undefined) t.adminMemo = patch.adminMemo || null;
    writeStore("tickets", all);
    return true;
  }
  const update: Record<string, unknown> = {};
  if (patch.status) update.status = patch.status;
  if (patch.adminReply !== undefined) {
    update.admin_reply = patch.adminReply || null;
    update.replied_at = patch.adminReply ? new Date().toISOString() : null;
  }
  if (patch.adminMemo !== undefined) update.admin_memo = patch.adminMemo || null;
  const { error } = await sb.from("support_tickets").update(update).eq("id", id);
  return !error;
}
