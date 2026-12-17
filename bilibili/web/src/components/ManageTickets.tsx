"use client";

import { useState, useTransition } from "react";
import * as act from "@/app/manage/actions";
import { STATUSES, at, category, status, type ManageTicket, type Pair } from "@/lib/support";
import { T } from "./T";

const ERR: Record<string, Pair> = {
  need_reply: { zh: "标为「已回复」前要先写回复。", ko: "「답변 완료」로 바꾸려면 먼저 답변을 적어 주세요." },
  too_long: { zh: "回复最多 4000 字，备注最多 2000 字。", ko: "답변은 4000자, 메모는 2000자까지입니다." },
  not_found: { zh: "找不到这条咨询，请刷新页面。", ko: "이 문의를 찾을 수 없습니다. 새로고침해 주세요." },
  manage_signed_out: { zh: "登录已过期，请刷新页面重新登录。", ko: "로그인이 만료되었습니다. 새로고침한 뒤 다시 로그인해 주세요." },
  manage_read_only: { zh: "只读模式不能修改。", ko: "읽기 전용이라 고칠 수 없습니다." },
};
const FAILED: Pair = { zh: "没有保存成功，请稍后再试。", ko: "저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요." };

/** 문의 한 건. 관리 표면 상태·답변(사용자에게 보임)·내부 메모(여기서만 보임)를 고치고, 읽기 전용이면 보기만 한다 */
function Row({ t, admin }: { t: ManageTicket; admin: boolean }) {
  const [st, setSt] = useState(t.status);
  const [reply, setReply] = useState(t.reply);
  const [memo, setMemo] = useState(t.memo);
  const [msg, setMsg] = useState<(Pair & { tone: "ok" | "err" }) | null>(null);
  const [busy, start] = useTransition();
  const cat = category(t.category);
  const shown = status(st);

  const save = (next?: string) => {
    const s = next ?? st;
    setMsg(null);
    start(async () => {
      const r = await act.saveTicket(t.id, s, reply, memo);
      if (r.ok) {
        setSt(s);
        setMsg({ zh: "已保存。", ko: "저장했습니다.", tone: "ok" });
      } else setMsg({ ...(ERR[r.error] ?? FAILED), tone: "err" });
    });
  };

  return (
    <details className="sup__item mtk" open={t.status !== "answered"}>
      <summary>
        <span className={"tag" + (st === "answered" ? "" : " tag--pink")}>
          <T zh={shown.zh} ko={shown.ko} />
        </span>
        <span className="sup__title">{t.title}</span>
        <span className="sup__meta">
          <b>{t.who}</b>
          {t.test && (
            <>
              {" "}
              <T zh="· 测试" ko="· 테스트" />
            </>
          )}
          {t.deleted && (
            <>
              {" "}
              <T zh="· 已注销" ko="· 탈퇴" />
            </>
          )}
          {t.email ? ` · ${t.email}` : ""} · <T zh={cat.zh} ko={cat.ko} /> · {at(t.created_at)}
        </span>
      </summary>
      <div className="sup__body">
        <p className="sup__text">{t.body}</p>
        {admin ? (
          <div className="mtk__form">
            <label className="field">
              <span className="field__label">
                <T zh="回复（用户能看到）" ko="답변 (사용자에게 보임)" />
                <em>{reply.length}/4000</em>
              </span>
              <textarea rows={4} value={reply} onChange={(e) => setReply(e.target.value)} maxLength={4000} />
            </label>
            <label className="field">
              <span className="field__label">
                <T zh="内部备注（只在管理页显示）" ko="내부 메모 (관리 페이지에서만 보임)" />
              </span>
              <textarea rows={2} value={memo} onChange={(e) => setMemo(e.target.value)} maxLength={2000} />
            </label>
            <div className="mtk__acts">
              <select value={st} onChange={(e) => setSt(e.target.value)} aria-label="status">
                {STATUSES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.zh} / {s.ko}
                  </option>
                ))}
              </select>
              <button type="button" className="mbtn" disabled={busy} onClick={() => save()}>
                <T zh="保存" ko="저장" />
              </button>
              <button type="button" className="mbtn mbtn--pink" disabled={busy || !reply.trim()} onClick={() => save("answered")}>
                <T zh="回复并标为「已回复」" ko="답변하고 「답변 완료」로 표시" />
              </button>
              {msg && (
                <span className={"mtk__msg mtk__msg--" + msg.tone} role="status">
                  <T zh={msg.zh} ko={msg.ko} />
                </span>
              )}
            </div>
          </div>
        ) : (
          <>
            {t.reply ? (
              <div className="sup__reply">
                <p className="sup__who">CUTSCENE TEAM{t.replied_at ? ` · ${at(t.replied_at)}` : ""}</p>
                <p className="sup__text">{t.reply}</p>
              </div>
            ) : (
              <p className="sup__hint">
                <T zh="还没有回复。" ko="아직 답변이 없습니다." />
              </p>
            )}
            {t.memo && (
              <p className="sup__hint">
                <T zh="内部备注：" ko="내부 메모: " />
                {t.memo}
              </p>
            )}
          </>
        )}
      </div>
    </details>
  );
}

export function ManageTickets({ tickets, admin }: { tickets: ManageTicket[]; admin: boolean }) {
  return (
    <div className="sup__list">
      {tickets.map((t) => (
        <Row key={t.id} t={t} admin={admin} />
      ))}
    </div>
  );
}
