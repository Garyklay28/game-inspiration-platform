// 관리 페이지 「用户」「任务」 와 긴급 정지: supabase/014_manage_admin.sql 의 함수를 부른다 (서버 전용)
import { rpc } from "./site-texts";

export type Role = "admin" | "viewer";
type Pair = { zh: string; ko: string };

export type ManageUser = {
  id: string;
  who: string;
  test: boolean;
  joined_at: string;
  deleted_at: string | null;
  email: string | null; // 관리 표에만, 앞 두 글자만
  credits: number;
  member: (Pair & { until: string }) | null;
  plans: number;
  films: number;
  paid: number;
  last_at: string;
};

type TaskBase = {
  id: string;
  who: string;
  test: boolean;
  game: Pair;
  status: string;
  stage: string | null;
  error: string | null;
  credits: number;
  created_at: string;
  updated_at: string;
  finished_at: string | null;
  cost_usd: number;
  beat_at: string | null; // 진행 중인 실행의 마지막 신호
};
export type TaskJob = TaskBase & { idea: string; decision: string | null };
export type TaskFilm = TaskBase & { job_id: string; voice: string; music: string; style?: string; expires_at: string | null; files_deleted_at: string | null };
export type ManageTasks = { jobs: TaskJob[]; films: TaskFilm[] };

export type Adjustment = { who: string; delta: number; balance_after: number; note: string; at: string };

export type ManageSettings = { stopped: boolean; limit_usd: number; cost_today: number; worker_seen_at: string | null; live: number };

/** 표가 살아 있으면 역할, 아니면 null (로그인 화면을 보인다) */
export async function manageRole(token: string | undefined): Promise<Role | null> {
  if (!token) return null;
  try {
    return await rpc<Role>("manage_role", { p_token: token });
  } catch {
    return null;
  }
}

/** 읽기 함수 하나. 표가 끝났으면 "signed_out", 그 밖의 문제(014 를 아직 DB 에 안 넣음 등)는 "failed" */
export async function manageRead<R>(fn: "manage_users" | "manage_tasks" | "manage_settings" | "manage_adjustments" | "manage_tickets", token: string | undefined): Promise<R | "signed_out" | "failed"> {
  if (!token) return "signed_out";
  try {
    return await rpc<R>(fn, { p_token: token });
  } catch (e) {
    return String((e as Error)?.message).includes("manage_signed_out") ? "signed_out" : "failed";
  }
}

/** 베이징 시간 「12-16 14:05」. 서버와 브라우저가 같은 글자를 그린다 */
export function at(iso: string | null | undefined): string {
  if (!iso) return "—";
  const t = new Date(new Date(iso).getTime() + 8 * 3600_000);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(t.getUTCMonth() + 1)}-${p(t.getUTCDate())} ${p(t.getUTCHours())}:${p(t.getUTCMinutes())}`;
}

/** 걸린 시간(분). 아직 안 끝났으면 지금까지 */
export function minutes(from: string, to: string | null, now: number): string {
  const m = ((to ? new Date(to).getTime() : now) - new Date(from).getTime()) / 60_000;
  return m < 1 ? "<1′" : m < 100 ? `${Math.round(m)}′` : `${(m / 60).toFixed(1)}h`;
}
