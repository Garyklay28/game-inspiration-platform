"use client";

import { useState, useTransition, type FormEvent } from "react";
import * as act from "@/app/manage/actions";
import type { ManageUser } from "@/lib/manage-admin";
import { T } from "./T";

type Msg = { tone: "ok" | "err"; zh: string; ko: string } | null;

const ERR: Record<string, { zh: string; ko: string }> = {
  bad_delta: { zh: "数量要在 -1000 到 1000 之间，不能是 0。", ko: "수량은 -1000 ~ 1000 사이, 0 이 아니어야 합니다." },
  note_required: { zh: "请写上原因（最多 200 字）。", ko: "이유를 적어 주세요 (200자까지)." },
  insufficient_credits: { zh: "这个人的积分不够扣。", ko: "이 사람의 크레딧이 모자랍니다." },
  not_found: { zh: "找不到这个用户，或者已经注销了。", ko: "이 사용자를 찾을 수 없거나 이미 탈퇴했습니다." },
  manage_signed_out: { zh: "登录已过期，请刷新页面重新登录。", ko: "로그인이 끝났습니다. 새로 고침한 뒤 다시 로그인해 주세요." },
  manage_read_only: { zh: "只读模式不能修改。", ko: "읽기 전용이라 고칠 수 없습니다." },
};

/** 관리자만: 한 사람의 크레딧을 더하거나 뺀다. 이유는 크레딧 기록에 남고, 두 번 눌러야 실행된다 */
export function AdjustCredits({ users }: { users: ManageUser[] }) {
  const live = users.filter((u) => !u.deleted_at);
  const [user, setUser] = useState("");
  const [delta, setDelta] = useState("");
  const [note, setNote] = useState("");
  const [armed, setArmed] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, start] = useTransition();
  const who = live.find((u) => u.id === user);
  const n = Math.trunc(Number(delta));
  const ready = !!who && Number.isFinite(n) && n !== 0 && note.trim() !== "";

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    setMsg(null);
    if (!armed) return setArmed(true);
    setArmed(false);
    start(async () => {
      const r = await act.adjustCredits(user, n, note);
      if (r.ok) {
        setMsg({ tone: "ok", zh: `已给 ${who!.who} ${n > 0 ? "加" : "扣"} ${Math.abs(n)} 积分。`, ko: `${who!.who} 에게 ${Math.abs(n)} 크레딧을 ${n > 0 ? "더했습니다" : "뺐습니다"}.` });
        setDelta("");
        setNote("");
      } else setMsg({ tone: "err", ...(ERR[r.error] ?? { zh: "出错了，请稍后再试。", ko: "문제가 생겼습니다. 잠시 뒤에 다시 해 주세요." }) });
    });
  };

  return (
    <form className="madj" onSubmit={submit}>
      <h2 className="title">
        <T zh="调整积分" ko="크레딧 조정" />
      </h2>
      <p className="note">
        <T
          zh="比如给参加测试的人补积分。正数是加，负数是扣。原因记在下面的「最近的积分调整」里；用户自己的积分记录只显示「调整」。"
          ko="예: 테스트에 참여한 사람에게 크레딧을 더 줄 때. 양수는 더하기, 음수는 빼기입니다. 이유는 아래 「최근 크레딧 조정」 에 남고, 사용자 본인의 크레딧 기록에는 「조정」 으로만 보입니다."
        />
      </p>
      <div className="madj__row">
        <label className="field">
          <span className="field__label">
            <T zh="用户" ko="사용자" />
          </span>
          <select value={user} onChange={(e) => (setUser(e.target.value), setArmed(false))} required>
            <option value="">—</option>
            {live.map((u) => (
              <option key={u.id} value={u.id}>
                {u.who} · {u.email ?? ""} · {u.credits}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span className="field__label">
            <T zh="数量" ko="수량" />
          </span>
          <input type="number" inputMode="numeric" min={-1000} max={1000} step={1} value={delta} onChange={(e) => (setDelta(e.target.value), setArmed(false))} required />
        </label>
        <label className="field madj__note">
          <span className="field__label">
            <T zh="原因" ko="이유" />
          </span>
          <input maxLength={200} value={note} onChange={(e) => (setNote(e.target.value), setArmed(false))} required />
        </label>
        <button type="submit" className={"mbtn" + (armed ? " mbtn--pink" : "")} disabled={!ready || busy}>
          {armed && who ? (
            <T zh={`确认：${who.who} ${n > 0 ? "+" : "−"}${Math.abs(n)}`} ko={`확인: ${who.who} ${n > 0 ? "+" : "−"}${Math.abs(n)}`} />
          ) : (
            <T zh="调整" ko="조정" />
          )}
        </button>
      </div>
      {msg && (
        <p className={"mpub__msg mpub__msg--" + msg.tone} role={msg.tone === "err" ? "alert" : "status"}>
          <T zh={msg.zh} ko={msg.ko} />
        </p>
      )}
    </form>
  );
}
