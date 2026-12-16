"use client";

import { useEffect, useState, useTransition } from "react";
import * as act from "@/app/manage/actions";
import type { ManageSettings } from "@/lib/manage-admin";
import { T } from "./T";

type Msg = { tone: "ok" | "err"; zh: string; ko: string } | null;
const FAIL = { zh: "出错了，请刷新页面再试。", ko: "문제가 생겼습니다. 새로고침한 뒤 다시 시도해 주세요." };
const ERR: Record<string, { zh: string; ko: string }> = {
  bad_limit: { zh: "上限要在 0 到 100 美元之间。", ko: "상한은 0 ~ 100 달러 사이여야 합니다." },
  not_live: { zh: "它已经结束了，不用停。", ko: "이미 끝나서 멈출 필요가 없습니다." },
  manage_signed_out: { zh: "登录已过期，请刷新页面重新登录。", ko: "로그인이 만료되었습니다. 새로고침한 뒤 다시 로그인해 주세요." },
  manage_read_only: { zh: "只读模式不能修改。", ko: "읽기 전용이라 고칠 수 없습니다." },
};
const errOf = (code: string) => ERR[code] ?? FAIL;

/** 두 번 눌러야 실행되는 버튼의 「한 번 누름」 상태. 6초 뒤 풀린다 */
function useArmed() {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 6000);
    return () => clearTimeout(t);
  }, [armed]);
  return [armed, setArmed] as const;
}

/** 「任务」 맨 위: 긴급 정지 스위치, 오늘 비용과 하루 상한, 작업자 상태 */
export function RunPanel({ s, now, isAdmin }: { s: ManageSettings; now: number; isAdmin: boolean }) {
  const [armed, setArmed] = useArmed();
  const [limit, setLimit] = useState(String(s.limit_usd));
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, start] = useTransition();
  const seen = s.worker_seen_at ? Math.round((now - new Date(s.worker_seen_at).getTime()) / 60_000) : null;
  const share = Math.min(1, s.limit_usd > 0 ? s.cost_today / s.limit_usd : 1);
  const full = !s.stopped && s.cost_today >= s.limit_usd; // 오늘 상한에 닿음: 새 생성을 받지 않는다

  const toggle = () => {
    if (!armed) return setArmed(true);
    setArmed(false);
    start(async () => {
      const r = await act.setStopped(!s.stopped);
      setMsg(r.ok ? { tone: "ok", ...(s.stopped ? { zh: "已恢复生成。", ko: "생성을 다시 켰습니다." } : { zh: "已紧急停止。", ko: "긴급 정지했습니다." }) } : { tone: "err", ...errOf(r.error) });
    });
  };
  const saveLimit = () =>
    start(async () => {
      const r = await act.setDailyLimit(Number(limit));
      setMsg(r.ok ? { tone: "ok", zh: `每日上限改成 $${Number(limit)}。`, ko: `하루 상한을 $${Number(limit)}로 바꿨습니다.` } : { tone: "err", ...errOf(r.error) });
    });

  return (
    <section className={"mrun" + (s.stopped || full ? " is-stopped" : "")}>
      <div className="mrun__state">
        <b>{s.stopped ? <T zh="已紧急停止" ko="긴급 정지 중" /> : full ? <T zh="今天已到费用上限" ko="오늘 비용 상한 도달" /> : <T zh="正常运行" ko="정상 운영" />}</b>
        <span>
          {s.stopped ? (
            <T zh="网站不接新的策划案和成片，后台程序也不开始新的。" ko="사이트가 새 기획안·영상을 받지 않고, 작업자도 새 일을 시작하지 않습니다." />
          ) : full ? (
            <T zh="今天的费用已经到上限，网站暂时不接新的生成，北京时间零点自动恢复。要继续可以调高上限。" ko="오늘 비용이 상한에 닿아 사이트가 새 생성을 잠시 받지 않습니다. 베이징 시간 0시에 자동으로 해제됩니다. 계속하려면 상한을 올리면 됩니다." />
          ) : (
            <T zh="网站正常接单。紧急停止后不再接新的；已经在做的会做完。" ko="사이트가 정상적으로 받고 있습니다. 긴급 정지하면 새 일을 받지 않고, 이미 하던 것은 끝까지 합니다." />
          )}
        </span>
        {isAdmin && (
          <button type="button" className={"mbtn" + (armed || !s.stopped ? " mbtn--pink" : "")} disabled={busy} onClick={toggle}>
            {armed ? (
              s.stopped ? <T zh="确认恢复" ko="다시 켜기 확인" /> : <T zh="确认紧急停止" ko="긴급 정지 확인" />
            ) : s.stopped ? (
              <T zh="恢复生成" ko="다시 켜기" />
            ) : (
              <T zh="紧急停止" ko="긴급 정지" />
            )}
          </button>
        )}
      </div>
      <div className="mdata__tiles">
        <div className="mtile">
          <b>
            ${s.cost_today.toFixed(2)} <small>/ ${Number(s.limit_usd).toFixed(2)}</small>
          </b>
          <span>
            <T zh="今天的 Claude 费用 / 每日上限" ko="오늘 Claude 비용 / 하루 상한" />
          </span>
          <i className="mrun__bar" style={{ width: `${Math.round(share * 100)}%` }} aria-hidden="true" />
          <small>
            <T zh="到上限后当天不再接新的生成（北京时间零点重算）。" ko="상한에 닿으면 그날은 새 생성을 받지 않습니다 (베이징 시간 0시에 초기화)." />
          </small>
          {isAdmin && (
            <span className="mrun__limit">
              <input type="number" min={0.5} max={100} step={0.5} value={limit} onChange={(e) => setLimit(e.target.value)} aria-label="limit" />
              <button type="button" className="mbtn" disabled={busy || Number(limit) === Number(s.limit_usd)} onClick={saveLimit}>
                <T zh="改上限" ko="상한 변경" />
              </button>
            </span>
          )}
        </div>
        <div className="mtile">
          <b>{seen === null ? "—" : seen < 1 ? <T zh="刚刚" ko="방금" /> : <T zh={`${seen} 分钟前`} ko={`${seen}분 전`} />}</b>
          <span>
            <T zh="后台程序（Mac）最后一次出现" ko="작업자(Mac)가 마지막으로 보인 때" />
          </span>
          <small>
            {seen !== null && seen <= 2 ? (
              s.stopped || full ? (
                <T zh="在线，但现在不开始新的任务。" ko="켜져 있지만 지금은 새 일을 시작하지 않습니다." />
              ) : (
                <T zh="在线：有任务会马上开始。" ko="켜져 있음: 일이 오면 바로 시작합니다." />
              )
            ) : (
              <T zh="超过 2 分钟没出现，可能没在运行，新的任务会一直排队。" ko="2분 넘게 보이지 않았습니다. 꺼져 있을 수 있고, 새 일은 계속 대기합니다." />
            )}
          </small>
        </div>
        <div className="mtile">
          <b>{s.live}</b>
          <span>
            <T zh="正在排队或生成" ko="대기 또는 생성 중" />
          </span>
          <small>
            <T zh="策划案和成片加在一起。" ko="기획안과 영상을 합친 수." />
          </small>
        </div>
      </div>
      {msg && (
        <p className={"mpub__msg mpub__msg--" + msg.tone} role={msg.tone === "err" ? "alert" : "status"}>
          <T zh={msg.zh} ko={msg.ko} />
        </p>
      )}
    </section>
  );
}

/** 대기·진행 중인 작업 한 줄의 「멈추고 환불」 (두 번 눌러야 실행) */
export function StopButton({ kind, id }: { kind: "job" | "film"; id: string }) {
  const [armed, setArmed] = useArmed();
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, start] = useTransition();
  const click = () => {
    if (!armed) return setArmed(true);
    setArmed(false);
    start(async () => {
      const r = await act.stopTask(kind, id);
      setMsg(r.ok ? null : { tone: "err", ...errOf(r.error) });
    });
  };
  return (
    <>
      <button type="button" className={"mbtn mbtn--sm" + (armed ? " mbtn--pink" : "")} disabled={busy} onClick={click}>
        {armed ? <T zh="确认停止" ko="멈추기 확인" /> : <T zh="停止并退积分" ko="멈추고 환불" />}
      </button>
      {msg && (
        <small className="mstop__err" role="alert">
          <T zh={msg.zh} ko={msg.ko} />
        </small>
      )}
    </>
  );
}
