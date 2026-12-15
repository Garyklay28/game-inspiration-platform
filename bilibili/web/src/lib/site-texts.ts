// 사이트에 보일 글을 DB 에서 가져온다 (서버 전용). 고친 글이 없거나 DB 가 안 되면 빈 값 → 코드의 원래 글
import { createClient } from "@supabase/supabase-js";
import { cookies, draftMode } from "next/headers";
import { cache } from "react";
import { SUPABASE_KEY, SUPABASE_URL, hasSupabase } from "./supabase/env";
import { known, type TextMap } from "./texts";

/** 관리 페이지의 표(token). httpOnly 라 브라우저의 스크립트는 못 읽는다 */
export const MANAGE_COOKIE = "cutscene_manage";

export type Release = { id: number; at: string; note: string | null; restored_from: number | null; count: number };
export type ManageData = { drafts: TextMap; live: TextMap; releases: Release[] };

/** 로그인 세션 없이 부른다. 발표된 글은 누구나 보고, 관리 함수는 표로만 확인한다 */
export async function rpc<R>(fn: string, args?: Record<string, unknown>): Promise<R> {
  if (!hasSupabase) throw new Error("no_supabase");
  const sb = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await sb.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as R;
}

export async function liveTexts(): Promise<TextMap> {
  try {
    return known(await rpc("live_texts"));
  } catch {
    return {};
  }
}

/** 표가 맞으면 초안·발표된 글·기록, 아니면(만료·로그아웃) null */
export async function manageTexts(token: string | undefined): Promise<ManageData | null> {
  if (!token) return null;
  try {
    const d = await rpc<{ drafts: unknown; live: unknown; releases: Release[] }>("manage_texts", { p_token: token });
    return { drafts: known(d.drafts), live: known(d.live), releases: d.releases ?? [] };
  } catch {
    return null;
  }
}

/**
 * 이 요청에서 보일 글. 관리 페이지의 미리 보기(draft mode + 관리 표)면 초안, 아니면 발표된 글.
 * 손님에게는 draft mode 가 꺼져 있으므로 홈은 지금처럼 정적 페이지로 남는다.
 */
export const pageTexts = cache(async (): Promise<TextMap> => {
  if ((await draftMode()).isEnabled) {
    const m = await manageTexts((await cookies()).get(MANAGE_COOKIE)?.value);
    if (m) return m.drafts;
  }
  return liveTexts();
});
