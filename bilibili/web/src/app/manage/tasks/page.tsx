import type { Metadata } from "next";
import { cookies } from "next/headers";
import { ManageLogin } from "@/components/Manage";
import { RunPanel, StopButton } from "@/components/ManageOps";
import { ManageTabs } from "@/components/ManageTabs";
import { T } from "@/components/T";
import { filmFailText, musicName, STAGES as FILM_STAGES, voiceName } from "@/lib/films";
import { failText, STAGE, STATUS, type Status, type Text } from "@/lib/jobs";
import { at, manageRead, manageRole, minutes, type ManageSettings, type ManageTasks } from "@/lib/manage-admin";
import { MANAGE_COOKIE } from "@/lib/site-texts";
import { hasSupabase } from "@/lib/supabase/env";

// 2026-12-16: 최근 기획안·영상의 상태와 긴급 정지 (014_manage_admin.sql). 관리 비밀번호면 멈추기·스위치도
export const metadata: Metadata = {
  title: "TASKS | CUTSCENE BILIBILI",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

const FILM_STATUS: Record<string, { zh: string; ko: string }> = {
  queued: { zh: "排队中", ko: "대기 중" },
  running: { zh: "制作中", ko: "만드는 중" },
  done: { zh: "已完成", ko: "완료" },
  failed: { zh: "失败", ko: "실패" },
  cancelled: { zh: "已取消", ko: "취소됨" },
};
const live = (s: string) => s === "queued" || s === "running";
/** 진행 중인데 작업자 신호가 3분 넘게 없으면 (작업자가 다음에 돌 때 실패 처리하고 환불한다) */
const stuck = (s: string, beat: string | null, now: number) => s === "running" && (!beat || now - new Date(beat).getTime() > 3 * 60_000);

function State({ label, status, beat, now }: { label: { zh: string; ko: string }; status: string; beat: string | null; now: number }) {
  return (
    <>
      <span className={"mstate mstate--" + status}>
        <T {...label} />
      </span>
      {stuck(status, beat, now) && (
        <span className="tag tag--pink">
          <T zh="可能卡住" ko="멈춘 듯" />
        </span>
      )}
    </>
  );
}

/** 진행 중이면 지금 단계, 실패면 사용자에게 보이는 이유와 원래 코드 */
function Step({ live, stage, error, explain }: { live: boolean; stage: Text | undefined; error: string | null; explain: (e: string | null) => Text }) {
  if (live) return stage ? <T {...stage} /> : <>—</>;
  if (!error) return <>—</>;
  return (
    <>
      <T {...explain(error)} />
      <small className="mlist__sub">{error}</small>
    </>
  );
}

function Who({ who, test }: { who: string; test: boolean }) {
  return (
    <>
      {who}
      {test && (
        <span className="tag">
          <T zh="测试" ko="테스트" />
        </span>
      )}
    </>
  );
}

export default async function ManageTasksPage() {
  const tok = (await cookies()).get(MANAGE_COOKIE)?.value;
  const [tasks, settings, role] = hasSupabase
    ? await Promise.all([manageRead<ManageTasks>("manage_tasks", tok), manageRead<ManageSettings>("manage_settings", tok), manageRole(tok)])
    : (["failed", "failed", null] as const);
  const isAdmin = role === "admin";
  const now = Date.now();

  return (
    <main className="page manage">
      <header className="page-head">
        <p className="page-head__kicker">
          <T zh="管理" ko="관리" />
        </p>
        <h1 className="page-head__title">TASKS</h1>
        <p className="page-head__meta">
          <T
            zh="最近的策划案和成片：现在的状态、做到哪一步、花了多少。上面是紧急停止和每日费用上限。"
            ko="최근 기획안과 영상: 지금 상태, 어느 단계인지, 비용. 위에는 긴급 정지와 하루 비용 상한이 있습니다."
          />
        </p>
      </header>
      {tasks === "signed_out" || settings === "signed_out" || (tasks !== "failed" && !role) ? (
        <ManageLogin />
      ) : tasks === "failed" || settings === "failed" ? (
        <p className="note">
          <T zh="读不到任务。数据库里可能还没有加这个功能（014_manage_admin.sql）。" ko="작업을 읽지 못했습니다. DB 에 이 기능(014_manage_admin.sql)이 아직 없을 수 있습니다." />
        </p>
      ) : (
        <>
          <ManageTabs on="tasks" role={role!} />
          <div className="mdata">
            <RunPanel s={{ ...settings, limit_usd: Number(settings.limit_usd), cost_today: Number(settings.cost_today) }} now={now} isAdmin={isAdmin} />

            <section className="mdata__sec">
              <h2 className="title">
                <T zh={`策划案（最近 ${tasks.jobs.length} 份）`} ko={`기획안 (최근 ${tasks.jobs.length}개)`} />
              </h2>
              <div className="mlist-wrap">
                <table className="mlist">
                  <thead>
                    <tr>
                      <th><T zh="提交" ko="제출" /></th>
                      <th><T zh="用户" ko="사용자" /></th>
                      <th><T zh="游戏 · 方向" ko="게임 · 방향" /></th>
                      <th><T zh="状态" ko="상태" /></th>
                      <th><T zh="步骤 / 原因" ko="단계 / 이유" /></th>
                      <th className="num"><T zh="用时" ko="시간" /></th>
                      <th className="num"><T zh="费用" ko="비용" /></th>
                      <th className="num"><T zh="积分" ko="크레딧" /></th>
                      {isAdmin && <th />}
                    </tr>
                  </thead>
                  <tbody>
                    {tasks.jobs.map((j) => (
                      <tr key={j.id}>
                        <td>{at(j.created_at)}</td>
                        <td><Who who={j.who} test={j.test} /></td>
                        <td>
                          <T zh={j.game.zh} ko={j.game.ko} />
                          {j.idea && <small className="mlist__sub">{j.idea}</small>}
                        </td>
                        <td><State label={STATUS[j.status as Status] ?? { zh: j.status, ko: j.status }} status={j.status} beat={j.beat_at} now={now} /></td>
                        <td className="dim mlist__why">
                          <Step live={j.status === "running"} stage={j.stage ? STAGE[j.stage] ?? { zh: j.stage, ko: j.stage } : undefined} error={j.status === "failed" ? j.error : null} explain={failText} />
                        </td>
                        <td className="num">{minutes(j.created_at, live(j.status) ? null : j.finished_at ?? j.updated_at, now)}</td>
                        <td className="num">${Number(j.cost_usd).toFixed(2)}</td>
                        <td className="num">{j.credits}</td>
                        {isAdmin && <td>{live(j.status) && <StopButton kind="job" id={j.id} />}</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="mdata__sec">
              <h2 className="title">
                <T zh={`成片（最近 ${tasks.films.length} 条）`} ko={`영상 (최근 ${tasks.films.length}개)`} />
              </h2>
              <div className="mlist-wrap">
                <table className="mlist">
                  <thead>
                    <tr>
                      <th><T zh="下单" ko="주문" /></th>
                      <th><T zh="用户" ko="사용자" /></th>
                      <th><T zh="游戏 · 声音 · 音乐" ko="게임 · 목소리 · 음악" /></th>
                      <th><T zh="状态" ko="상태" /></th>
                      <th><T zh="步骤 / 原因" ko="단계 / 이유" /></th>
                      <th className="num"><T zh="用时" ko="시간" /></th>
                      <th className="num"><T zh="费用" ko="비용" /></th>
                      <th className="num"><T zh="积分" ko="크레딧" /></th>
                      <th><T zh="文件" ko="파일" /></th>
                      {isAdmin && <th />}
                    </tr>
                  </thead>
                  <tbody>
                    {tasks.films.map((f) => {
                      const stage = FILM_STAGES.find((x) => x.id === f.stage);
                      return (
                        <tr key={f.id}>
                          <td>{at(f.created_at)}</td>
                          <td><Who who={f.who} test={f.test} /></td>
                          <td>
                            <T zh={f.game.zh} ko={f.game.ko} />
                            <small className="mlist__sub">
                              <T zh={`${voiceName(f.voice).zh} · ${musicName(f.music).zh}`} ko={`${voiceName(f.voice).ko} · ${musicName(f.music).ko}`} />
                            </small>
                          </td>
                          <td><State label={FILM_STATUS[f.status] ?? { zh: f.status, ko: f.status }} status={f.status} beat={f.beat_at} now={now} /></td>
                          <td className="dim mlist__why">
                            <Step live={f.status === "running"} stage={stage?.name} error={f.status === "failed" ? f.error : null} explain={filmFailText} />
                          </td>
                          <td className="num">{minutes(f.created_at, live(f.status) ? null : f.finished_at ?? f.updated_at, now)}</td>
                          <td className="num">${Number(f.cost_usd).toFixed(2)}</td>
                          <td className="num">{f.credits}</td>
                          <td className="dim">
                            {f.status !== "done" || !f.expires_at ? "—" : f.files_deleted_at || new Date(f.expires_at).getTime() <= now ? <T zh="已删除" ko="지움" /> : <T zh={`留到 ${at(f.expires_at).slice(0, 5)}`} ko={`${at(f.expires_at).slice(0, 5)}까지`} />}
                          </td>
                          {isAdmin && <td>{live(f.status) && <StopButton kind="film" id={f.id} />}</td>}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="note">
                <T
                  zh="「停止并退积分」：排队中的直接取消；生成中的会立刻退积分、标成失败，后台程序这一轮跑完也不会再写进去。用户看到的是「管理员停止了这次生成，积分已退回」。"
                  ko="「멈추고 환불」: 대기 중이면 바로 취소합니다. 생성 중이면 곧바로 환불하고 실패로 적으며, 작업자가 하던 일을 마쳐도 결과를 받지 않습니다. 사용자에게는 「관리자가 이번 생성을 멈췄습니다. 크레딧은 돌려드렸습니다」 가 보입니다."
                />
              </p>
            </section>
          </div>
        </>
      )}
    </main>
  );
}
