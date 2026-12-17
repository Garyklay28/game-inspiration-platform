"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { CATEGORIES, type Pair } from "@/lib/support";
import { browserSupabase } from "@/lib/supabase/client";
import { T } from "./T";

type Msg = (Pair & { tone: "ok" | "err" }) | null;

/** 017_support.sql 의 오류 코드 → 사용자에게 보일 말 */
const ERR: Record<string, Pair> = {
  too_many: { zh: "24 小时内最多提交 5 条咨询，请等回复，或明天再提交。", ko: "24시간 안에는 문의를 5건까지 남길 수 있습니다. 답변을 기다리거나 내일 다시 남겨 주세요." },
  empty: { zh: "标题和内容都要写。", ko: "제목과 내용을 모두 적어 주세요." },
  too_long: { zh: "标题最多 120 字，内容最多 4000 字。", ko: "제목은 120자, 내용은 4000자까지입니다." },
  not_signed_in: { zh: "登录已过期，请重新登录。", ko: "로그인이 만료되었습니다. 다시 로그인해 주세요." },
};
const FAILED: Pair = { zh: "没有提交成功，请稍后再试。", ko: "보내지 못했습니다. 잠시 뒤 다시 시도해 주세요." };

/** 로그인한 사람만 보이는 문의 쓰기 칸. 보내면 아래 「我的咨询」 목록을 새로 읽는다 */
export function SupportForm({ email }: { email: string }) {
  const router = useRouter();
  const [cat, setCat] = useState("plan");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);

  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return setMsg({ ...ERR.empty, tone: "err" });
    setBusy(true);
    setMsg(null);
    const { error } = await browserSupabase()!.rpc("submit_ticket", { p_category: cat, p_title: title, p_body: body });
    setBusy(false);
    if (error) {
      const code = Object.keys(ERR).find((k) => error.message.includes(k));
      return setMsg({ ...(code ? ERR[code] : FAILED), tone: "err" });
    }
    setTitle("");
    setBody("");
    setMsg({ zh: "咨询已经提交。团队回复后会显示在下面的列表里。", ko: "문의가 접수되었습니다. 답변이 달리면 아래 목록에 보입니다.", tone: "ok" });
    router.refresh();
  };

  return (
    <form className="sup__form" onSubmit={send}>
      <fieldset className="sup__cats">
        <legend className="field__label">
          <T zh="类型" ko="종류" />
        </legend>
        <div className="sup__picks">
          {CATEGORIES.map((c) => (
            <label key={c.id} className="pick">
              <input type="radio" name="category" value={c.id} checked={cat === c.id} onChange={() => setCat(c.id)} />
              <span>
                <T zh={c.zh} ko={c.ko} />
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="field">
        <span className="field__label">
          <T zh="标题" ko="제목" />
          <em>{title.length}/120</em>
        </span>
        <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} required />
      </label>
      <label className="field">
        <span className="field__label">
          <T zh="内容" ko="내용" />
          <em>{body.length}/4000</em>
        </span>
        <textarea rows={6} value={body} onChange={(e) => setBody(e.target.value)} maxLength={4000} required />
        <span className="sup__hint">
          <T
            zh={`用 ${email} 提交。如果是某份策划案或成片的问题，把那一页的网址贴进来，我们能更快找到。`}
            ko={`${email} 계정으로 남깁니다. 특정 기획안이나 영상에 대한 문의라면 그 페이지 주소를 붙여 주시면 더 빨리 확인할 수 있습니다.`}
          />
        </span>
      </label>
      {msg && (
        <p className={"auth__msg auth__msg--" + msg.tone} role="status">
          <T zh={msg.zh} ko={msg.ko} />
        </p>
      )}
      <div>
        <button type="submit" className="go" disabled={busy}>
          {busy ? <T zh="提交中…" ko="보내는 중…" /> : <T zh="提交咨询 →" ko="문의 보내기 →" />}
        </button>
      </div>
    </form>
  );
}
