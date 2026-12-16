"use client";

import { useState } from "react";
import { TICKET_STATUSES, type Ticket, type TicketStatus } from "@/lib/support-types";

// 문의 한 건: 상태를 바꾸고, 사용자에게 보이는 답변과 관리자만 보는 내부 메모를 적는다.
export default function TicketRow({ ticket }: { ticket: Ticket }) {
  const [status, setStatus] = useState<TicketStatus>(ticket.status);
  const [reply, setReply] = useState(ticket.adminReply ?? "");
  const [memo, setMemo] = useState(ticket.adminMemo ?? "");
  const [state, setState] = useState<"" | "saving" | "saved" | "error">("");

  async function save(next?: TicketStatus) {
    setState("saving");
    const s = next ?? status;
    if (next) setStatus(next);
    const res = await fetch("/api/admin/support", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: ticket.id, status: s, adminReply: reply, adminMemo: memo }),
    }).catch(() => null);
    setState(res?.ok ? "saved" : "error");
  }

  return (
    <details className="ticket" open={ticket.status !== "답변 완료"}>
      <summary>
        <span className={"tag" + (status === "답변 완료" ? "" : " tag--hot")}>{status}</span>
        <span className="ticket__title">{ticket.title}</span>
        <span className="ticket__meta">
          {ticket.email} · {ticket.category} · {new Date(ticket.createdAt).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })}
        </span>
      </summary>
      <div className="ticket__body">
        <p>{ticket.body}</p>
        <div className="field">
          <label className="field__label">답변 (사용자에게 보임)</label>
          <textarea rows={3} value={reply} onChange={(e) => setReply(e.target.value)} />
        </div>
        <div className="field">
          <label className="field__label">내부 메모 (관리자만 봄)</label>
          <textarea rows={2} value={memo} onChange={(e) => setMemo(e.target.value)} />
        </div>
        <div className="rowcard__acts" style={{ alignItems: "center" }}>
          <div className="field" style={{ minWidth: 160 }}>
            <select value={status} onChange={(e) => setStatus(e.target.value as TicketStatus)} aria-label="상태">
              {TICKET_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <button onClick={() => save()} disabled={state === "saving"} className="go go--line">
            저장
          </button>
          <button onClick={() => save("답변 완료")} disabled={state === "saving" || !reply.trim()} className="go" style={{ padding: "13px 18px", fontSize: "var(--t-body)" }}>
            답변 보내고 완료 처리
          </button>
          <span className="field__hint">
            {state === "saving" ? "저장 중…" : state === "saved" ? "저장됐습니다." : state === "error" ? "저장에 실패했습니다." : ""}
          </span>
        </div>
      </div>
    </details>
  );
}
