"use client";

import { useEffect, useState } from "react";
import { browserSupabase } from "@/lib/supabase/client";
import type { Text } from "@/lib/jobs";
import { T } from "./T";

/** 쓸 건가 (supabase/010_feedback.sql 의 would_use 와 같은 값) */
type Use = "as_is" | "edited" | "no";
const USES: { id: Use; name: Text }[] = [
  { id: "as_is", name: { zh: "直接用", ko: "그대로 쓴다" } },
  { id: "edited", name: { zh: "改了再用", ko: "고쳐서 쓴다" } },
  { id: "no", name: { zh: "不会用", ko: "안 쓴다" } },
];
const SCORES = [1, 2, 3, 4, 5];
const FAILED: Text = { zh: "没有提交成功，请稍后再试。", ko: "보내지 못했습니다. 잠시 뒤 다시 시도해 주세요." };

/**
 * 결과가 나온 자리에서 묻는 세 가지 (고객 의견 VoC): 만족도 1~5 · 쓸 건가 · 한 줄 의견.
 * filmId 가 없으면 기획안에 대한 의견. 이미 낸 답이 있으면 채워서 보이고 고칠 수 있다.
 */
export function Feedback({ jobId, filmId }: { jobId: string; filmId?: string }) {
  const film = !!filmId;
  const [rating, setRating] = useState(0);
  const [use, setUse] = useState<Use | "">("");
  const [comment, setComment] = useState("");
  const [saved, setSaved] = useState(false);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Text | null>(null);

  useEffect(() => {
    let on = true;
    const sb = browserSupabase();
    if (!sb) return;
    let q = sb.from("feedback").select("rating, would_use, comment").eq("job_id", jobId);
    q = filmId ? q.eq("film_id", filmId) : q.is("film_id", null);
    q.maybeSingle().then(({ data }) => {
      if (!on || !data) return;
      setRating(data.rating as number);
      setUse(data.would_use as Use);
      setComment((data.comment as string) ?? "");
      setSaved(true);
    });
    return () => {
      on = false;
    };
  }, [jobId, filmId]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rating || !use) return;
    setBusy(true);
    setMsg(null);
    const { error } = await browserSupabase()!.rpc("submit_feedback", {
      p_job: jobId,
      p_film: filmId ?? null,
      p_rating: rating,
      p_use: use,
      p_comment: comment,
    });
    setBusy(false);
    if (error) return setMsg(FAILED);
    setSaved(true);
    setEditing(false);
  };

  const what: Text = film ? { zh: "这条成片", ko: "이 영상" } : { zh: "这份策划案", ko: "이 기획안" };
  const useName = USES.find((u) => u.id === use)?.name;

  if (saved && !editing)
    return (
      <section className="vote vote--done" id="feedback" aria-live="polite">
        <p className="vote__thanks">
          <T zh="谢谢，已经收到你的评价。" ko="평가를 받았습니다. 고맙습니다." />
        </p>
        <p className="vote__sum">
          <T zh={`满意度 ${rating}/5 · ${useName?.zh ?? ""}`} ko={`만족도 ${rating}/5 · ${useName?.ko ?? ""}`} />
        </p>
        {comment && <p className="vote__said">“{comment}”</p>}
        <button className="btn btn--quiet" onClick={() => setEditing(true)}>
          <T zh="修改评价" ko="평가 고치기" />
        </button>
      </section>
    );

  return (
    <form className="vote" id="feedback" onSubmit={send}>
      <p className="vote__kicker">/ FEEDBACK</p>
      <h2 className="vote__h">
        <T zh={`给${what.zh}打个分`} ko={`${what.ko}을 평가해 주세요`} />
      </h2>

      <fieldset className="vote__q">
        <legend>
          <T zh={`1. ${what.zh}你满意吗？`} ko={`1. ${what.ko}이 마음에 드나요?`} />
        </legend>
        <div className="vote__scale">
          {SCORES.map((n) => (
            <button type="button" key={n} className={rating === n ? "on" : ""} aria-pressed={rating === n} onClick={() => setRating(n)}>
              {n}
            </button>
          ))}
        </div>
        <p className="vote__ends">
          <T zh="1 很不满意" ko="1 매우 불만족" />
          <T zh="5 很满意" ko="5 매우 만족" />
        </p>
      </fieldset>

      <fieldset className="vote__q">
        <legend>
          <T zh={`2. 你会用${what.zh}吗？`} ko={`2. ${what.ko}을 실제로 쓸 건가요?`} />
        </legend>
        <div className="vote__uses">
          {USES.map((u) => (
            <button type="button" key={u.id} className={use === u.id ? "on" : ""} aria-pressed={use === u.id} onClick={() => setUse(u.id)}>
              <T {...u.name} />
            </button>
          ))}
        </div>
      </fieldset>

      <div className="field vote__q">
        <label className="field__label" htmlFor={`vote-${filmId ?? jobId}`}>
          <T zh="3. 一句话意见（可不填）" ko="3. 한 줄 의견 (안 써도 됩니다)" />
          <em>{comment.length}/300</em>
        </label>
        <textarea
          id={`vote-${filmId ?? jobId}`}
          rows={2}
          maxLength={300}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
        />
      </div>

      {msg && (
        <p className="auth__msg auth__msg--err" role="alert">
          <T {...msg} />
        </p>
      )}
      <div className="vote__go">
        <button className="auth__go" type="submit" disabled={busy || !rating || !use}>
          {busy ? <T zh="提交中…" ko="보내는 중…" /> : <T zh="提交评价" ko="평가 보내기" />}
        </button>
        {saved && (
          <button type="button" className="btn btn--quiet" onClick={() => setEditing(false)}>
            <T zh="取消" ko="취소" />
          </button>
        )}
      </div>
      <p className="vote__note">
        <T
          zh="回答只用来改进这个网站，也会不记名地写进我们的课程报告。"
          ko="답변은 이 사이트를 고치는 데 쓰고, 이름 없이 수업 보고서의 통계에도 씁니다."
        />
      </p>
    </form>
  );
}
