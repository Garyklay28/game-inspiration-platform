"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  JOB_COLUMNS, STAGE, STATUS, creditsChanged, errorText, failText, isLive, stepsFor, workerOffline,
  type Action, type Job, type Text,
} from "@/lib/jobs";
import { browserSupabase } from "@/lib/supabase/client";
import { Feedback } from "./Feedback";
import { PlanDoc } from "./PlanDoc";
import { T } from "./T";

const POLL_MS = 4000;

function Steps({ job, offline }: { job: Job; offline: boolean }) {
  const steps = stepsFor(job.decision?.action);
  const now = job.status === "running" ? (job.progress.at(-1) ?? steps[0]) : null;
  const at = now ? steps.indexOf(now) : -1;
  const draft = job.progress.filter((s) => s === "write").length;
  return (
    <section className="run" aria-live="polite">
      <ol className="run__steps">
        {steps.map((s, i) => (
          <li key={s} className={i < at ? "is-past" : i === at ? "is-now" : ""}>
            <i aria-hidden="true" />
            <span>
              <T {...STAGE[s]} />
              {s === "write" && draft > 1 && <T zh={` · 第 ${draft} 稿`} ko={` · ${draft}번째 원고`} />}
            </span>
          </li>
        ))}
      </ol>
      <p className="make__note">
        {offline ? (
          <T
            zh="负责生成的电脑现在没开机。任务已经排进队列，开机后会自动开始，不用重新提交。"
            ko="작업하는 컴퓨터가 지금 꺼져 있습니다. 작업은 대기열에 들어가 있고, 켜지면 자동으로 시작하니 다시 제출하지 않아도 됩니다."
          />
        ) : job.status === "queued" ? (
          <T zh="正在排队，马上开始。" ko="곧 시작합니다." />
        ) : job.decision?.action === "approve" ? (
          <T zh="写分镜一般需要 1 分钟左右。" ko="콘티는 보통 1분 정도 걸립니다." />
        ) : (
          <T
            zh="一般需要 2～6 分钟。可以先关掉页面，之后从账户页回来看。"
            ko="보통 2~6분 걸립니다. 화면을 닫아도 되고, 나중에 계정 화면에서 다시 볼 수 있습니다."
          />
        )}
      </p>
    </section>
  );
}

function ReviewPanel({ job, price, act, busy }: { job: Job; price: number; act: (a: Action, comment?: string) => void; busy: boolean }) {
  const r = job.review!;
  const weak = r.scores.filter((s) => s.score !== null && s.score < 4).map((s) => s.name.replace(/^\S\s/, "")).join("、");
  const [open, setOpen] = useState(false);
  const [comment, setComment] = useState("");
  return (
    <section className="judge" aria-label="Review">
      {r.kept_previous && (
        <p className="judge__note">
          <T zh="这次打回没有改出新内容，下面还是上一稿。" ko="이번에는 새로 고친 내용이 없어, 아래는 지난 원고 그대로입니다." />
        </p>
      )}
      <p className="judge__ask">
        {!r.can_approve ? (
          <T zh="这一稿没过自动检查，原因写在下面。用不用，你说了算。" ko="이번 원고는 자동 검사를 통과하지 못했습니다. 이유는 아래에 있고, 사용할지는 직접 결정해 주세요." />
        ) : r.passed !== false ? (
          <T zh="策划案写好了，看看要不要用。" ko="기획안이 완성되었습니다. 사용할지 확인해 보세요." />
        ) : weak ? (
          <T zh={`策划案写好了。AI 评审觉得「${weak}」偏弱，原因在下面。要不要用，由你决定。`} ko={`기획안이 완성되었습니다. AI 평가에서 「${weak}」 점수가 낮았습니다(이유는 아래). 쓸지는 직접 결정해 주세요.`} />
        ) : (
          <T zh="策划案写好了。AI 评审还有意见，写在下面。要不要用，由你决定。" ko="기획안이 완성되었습니다. AI 평가 의견이 아래에 있습니다. 쓸지는 직접 결정해 주세요." />
        )}
      </p>
      <div className="judge__btns">
        <button className="auth__go" disabled={busy} onClick={() => act("approve")}>
          {r.can_approve ? (
            <T zh={`批准，写分镜 · ${price} 积分`} ko={`승인하고 콘티 만들기 · ${price} 크레딧`} />
          ) : (
            <T zh={`仍然批准，写分镜 · ${price} 积分`} ko={`그래도 승인하고 콘티 만들기 · ${price} 크레딧`} />
          )}
        </button>
        {r.can_rewrite && (
          <button className="btn" disabled={busy} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            <T zh={`打回重写 · 还能 ${r.rewrites_left} 次`} ko={`수정 요청 · ${r.rewrites_left}번 남음`} />
          </button>
        )}
        <button className="btn btn--quiet" disabled={busy} onClick={() => act("stop")}>
          <T zh="放弃" ko="포기" />
        </button>
      </div>
      {open && r.can_rewrite && (
        <form
          className="field"
          onSubmit={(e) => {
            e.preventDefault();
            act("rewrite", comment);
          }}
        >
          <label className="field__label" htmlFor="comment">
            <T zh="要改什么？写得越具体越好，不另外扣积分。" ko="무엇을 고칠까요? 구체적일수록 좋습니다. 크레딧은 더 들지 않습니다." />
            <em>{comment.length}/500</em>
          </label>
          <textarea id="comment" rows={3} maxLength={500} required value={comment} onChange={(e) => setComment(e.target.value)} />
          <button className="btn" type="submit" disabled={busy || !comment.trim()}>
            <T zh="按这个意见重写 →" ko="이 의견으로 다시 쓰기 →" />
          </button>
        </form>
      )}
      <p className="judge__note">
        {r.can_approve ? (
          <T zh="放弃的话，写策划案的积分不退。" ko="포기하면 기획안에 쓴 크레딧은 돌려드리지 않습니다." />
        ) : (
          <T zh="批准后开始写分镜。放弃的话，写策划案的积分会退回。" ko="승인하면 콘티를 만듭니다. 포기하면 기획안에 쓴 크레딧을 돌려드립니다." />
        )}
      </p>
      <details className="judge__more" open={!r.can_approve || r.passed === false}>
        <summary>
          {!r.scores.length ? (
            <T zh={`没通过的自动检查（共写 ${r.drafts} 稿，选了最好的一稿）`} ko={`통과하지 못한 자동 검사 (원고 ${r.drafts}개 중 가장 좋은 것)`} />
          ) : r.drafts > 1 ? (
            <T zh={`AI 评审打分（共写 ${r.drafts} 稿，选了最好的一稿）`} ko={`AI 평가 점수 (원고 ${r.drafts}개 중 가장 좋은 것)`} />
          ) : (
            <T zh="AI 评审打分" ko="AI 평가 점수" />
          )}
        </summary>
        <ul>
          {r.scores.map((s) => (
            <li key={s.name}>
              <b>
                {s.name} {s.score ?? "–"}/5
              </b>
              <p>{s.reason_zh}</p>
            </li>
          ))}
          {[...r.problems.map((p) => `${p.where ?? ""} ${p.problem ?? ""}`), ...r.minor].map((x, i) => (
            <li key={i}>
              <p>{x}</p>
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}

/** 작업 하나의 화면: 진행 → 승인 → 결과. 움직이는 동안만 4초마다 다시 읽는다 */
/** filmPrice: 자동 영상 가격. 없으면(004_films.sql 을 아직 적용하지 않았으면) 버튼을 숨긴다 */
export function JobView({ first, seen, storyboardPrice, filmPrice }: { first: Job; seen: string | null; storyboardPrice: number; filmPrice: number | null }) {
  const [job, setJob] = useState(first);
  const [offline, setOffline] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Text | null>(null);
  const live = isLive(job.status);

  useEffect(() => setOffline(workerOffline(seen)), [seen]); // 서버와 브라우저 시계 차이로 어긋나지 않게 브라우저에서만 판단

  const reload = useCallback(async () => {
    const sb = browserSupabase()!;
    const [{ data }, { data: s }] = await Promise.all([
      sb.from("jobs").select(JOB_COLUMNS).eq("id", first.id).maybeSingle(),
      sb.from("app_settings").select("worker_seen_at").eq("id", 1).maybeSingle(),
    ]);
    if (s) setOffline(workerOffline(s.worker_seen_at));
    if (data) setJob(data as unknown as Job);
  }, [first.id]);

  useEffect(() => {
    if (!live) {
      creditsChanged(); // 실패하면 환불되므로 메뉴 숫자를 맞춘다
      return;
    }
    const t = window.setInterval(() => {
      if (!document.hidden) reload();
    }, POLL_MS);
    const back = () => !document.hidden && reload();
    document.addEventListener("visibilitychange", back);
    return () => {
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", back);
    };
  }, [live, reload]);

  const call = async (fn: string, args: Record<string, string>) => {
    setBusy(true);
    setMsg(null);
    const { error } = await browserSupabase()!.rpc(fn, args);
    if (error) setMsg(errorText(error.message));
    await reload();
    creditsChanged();
    setBusy(false);
  };
  const act = (action: Action, comment = "") =>
    call("decide_job", { p_job_id: job.id, p_review_id: job.review!.review_id, p_action: action, p_comment: comment });

  return (
    <>
      <p className={"job__status job__status--" + job.status}>
        <T {...STATUS[job.status]} />
      </p>

      {job.error === "storyboard_failed" && job.status === "awaiting" && (
        <p className="auth__msg auth__msg--err">
          <T zh={`分镜没有写成，${storyboardPrice} 积分已退回。可以再批准一次重试。`} ko={`콘티를 만들지 못해 ${storyboardPrice} 크레딧을 돌려드렸습니다. 다시 승인하면 한 번 더 시도합니다.`} />
        </p>
      )}
      {job.status === "failed" && (
        <p className="auth__msg auth__msg--err">
          <T {...failText(job.error)} />
        </p>
      )}
      {msg && (
        <p className="auth__msg auth__msg--err" role="alert">
          <T {...msg} />
        </p>
      )}

      {live && <Steps job={job} offline={offline} />}
      {job.status === "queued" && !job.decision && (
        <button className="btn btn--quiet" disabled={busy} onClick={() => call("cancel_job", { p_job_id: job.id })}>
          <T zh="取消，退回积分" ko="취소하고 크레딧 돌려받기" />
        </button>
      )}
      {job.status === "awaiting" && job.review && <ReviewPanel job={job} price={storyboardPrice} act={act} busy={busy} />}
      {["failed", "cancelled", "stopped", "done"].includes(job.status) && (
        <p className="job__next">
          {job.status === "done" && !!job.plan?.shots?.length && filmPrice !== null && (
            <Link className="auth__go" href={`/plan/${job.id}/film`}>
              <T zh="用分镜自动成片 →" ko="이 콘티로 자동 영상 만들기 →" />
            </Link>
          )}
          <Link className="btn" href={`/plan?game=${job.game_id}`}>
            <T zh="再生成一份 →" ko="하나 더 만들기 →" />
          </Link>
          {job.status === "done" && (
            <a className="btn btn--quiet" href="#feedback">
              <T zh="给这份策划案打个分 ↓" ko="이 기획안 평가하기 ↓" />
            </a>
          )}
        </p>
      )}
      {job.status === "failed" && job.error === "no_material" && !!job.review?.research?.alternatives_zh.length && (
        <section className="alts">
          <p>
            <T zh="可以试试这些相近的方向：" ko="이런 비슷한 방향은 어떨까요:" />
          </p>
          <div>
            {job.review.research.alternatives_zh.map((a) => (
              <Link className="btn" key={a} href={`/plan?game=${encodeURIComponent(job.game_id)}&idea=${encodeURIComponent(a)}`}>
                {a} →
              </Link>
            ))}
          </div>
        </section>
      )}
      {job.plan && <PlanDoc plan={job.plan} />}
      {job.status === "done" && <Feedback jobId={job.id} />}
    </>
  );
}
