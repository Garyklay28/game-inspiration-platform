// 관리 페이지 「数据」: 집계(manage_stats)와 CSV(manage_export). 모두 supabase/011_manage_data.sql 이 관리 표로 확인한 뒤 돌려준다 (서버 전용)
import { rpc } from "./site-texts";
import type { SurveyStats } from "./survey";

type Counts = { n: number; avg: number | null; as_is: number; edited: number; no: number };
export type ManageStats = {
  test_users: number;
  pricing: Record<string, number>;
  users: number;
  makers: number;
  first_at: string | null;
  last_at: string | null;
  plans: {
    submitted: number; ended: number; live: number; written: number; done: number; awaiting: number; stopped: number; failed: number; cancelled: number;
    plan_min_median: number | null; plan_min_avg: number | null; board_min_median: number | null;
    cost_median: number | null; cost_avg: number | null; cost_all: number;
  };
  films: {
    made: number; done: number; failed: number; live: number; plans: number;
    min_median: number | null; min_avg: number | null; cost_median: number | null; cost_avg: number | null; cost_all: number;
  };
  pay: {
    viewers: number; orderers: number; payers: number; orders: number; paid: number; upgrades?: number; cancelled: number; expired: number; revenue: number;
    by_plan: { id: string; zh: string; ko: string; price: number; credits: number; paid: number }[];
    alipay: number; wechat: number;
  };
  voc: { plan: Counts; film: Counts; said: { at: string; film: boolean; rating: number; use: string; comment: string }[] };
};

/** 표가 맞으면 집계, 표가 없거나 끝났으면 "signed_out", 그 밖의 문제(011 을 아직 DB 에 안 넣음 등)는 "failed" */
export async function manageStats(token: string | undefined, all: boolean): Promise<ManageStats | "signed_out" | "failed"> {
  if (!token) return "signed_out";
  try {
    return await rpc<ManageStats>("manage_stats", { p_token: token, p_all: all });
  } catch (e) {
    return String((e as Error)?.message).includes("manage_signed_out") ? "signed_out" : "failed";
  }
}

/** /survey 설문 집계 (supabase/018_survey.sql). 읽지 못하면(018 을 아직 DB 에 안 넣음 등) null — 나머지 숫자는 그대로 보인다 */
export async function manageSurvey(token: string | undefined, all: boolean): Promise<SurveyStats | null> {
  if (!token) return null;
  try {
    return await rpc<SurveyStats>("manage_survey", { p_token: token, p_all: all });
  } catch {
    return null;
  }
}

/** 내려받을 CSV 와 열 순서 (DB 가 주는 jsonb 는 열 순서를 지키지 않으므로 여기서 정한다) */
export const CSV_KINDS = {
  jobs: ["job", "user", "test", "game", "idea", "status", "error", "decision", "created_at", "finished_at", "plan_ready_min", "total_min", "runs", "machine_min", "cost_usd", "credits", "rating", "would_use"],
  films: ["film", "job", "user", "test", "voice", "music", "status", "error", "created_at", "finished_at", "total_min", "machine_min", "cost_usd", "credits", "length_s", "cuts", "rating", "would_use"],
  credits: ["id", "at", "user", "test", "reason", "delta", "balance_after", "job"],
  payments: ["ref", "user", "test", "plan", "kind", "from_plan", "amount_cny", "credits", "method", "status", "created_at", "paid_at"],
  feedback: ["at", "user", "test", "kind", "job", "film", "rating", "would_use", "comment"],
  views: ["day", "user", "test", "kind"],
  survey: ["id", "at", "user", "test", "lang", "experience", "game", "trends", "plan", "storyboard", "film", "ease", "speed", "price", "nps", "good", "bad", "wish"],
} as const;
export type CsvKind = keyof typeof CSV_KINDS;
export const isCsvKind = (k: string): k is CsvKind => Object.hasOwn(CSV_KINDS, k);

/** 한 칸. 글은 따옴표로 감싸고, 엑셀이 수식으로 읽지 않게 = + - @ 로 시작하면 앞에 ' 를 붙인다 */
function cell(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  let s = typeof v === "string" ? v : JSON.stringify(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** 엑셀에서 중국어·한국어가 깨지지 않게 BOM 을 붙인다 */
export function toCsv(rows: Record<string, unknown>[], cols: readonly string[]): string {
  return "﻿" + [cols.join(","), ...rows.map((r) => cols.map((c) => cell(r[c])).join(","))].join("\r\n") + "\r\n";
}
