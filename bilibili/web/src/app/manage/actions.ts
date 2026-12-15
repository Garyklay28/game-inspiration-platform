"use server";

import { revalidatePath } from "next/cache";
import { cookies, draftMode } from "next/headers";
import { MANAGE_COOKIE, manageTexts, rpc, type ManageData } from "@/lib/site-texts";
import { TEXTS } from "@/lib/texts";

export type Result = { ok: true; data: ManageData; id?: number } | { ok: false; error: string };

const KNOWN = ["wrong_password", "manage_locked", "manage_not_set", "manage_signed_out", "text_empty", "text_too_long", "no_change", "not_found"];
const why = (e: unknown) => KNOWN.find((k) => String((e as Error)?.message ?? e).includes(k)) ?? "failed";
const token = async () => (await cookies()).get(MANAGE_COOKIE)?.value;

/** 고친 뒤에는 늘 새로 읽어서 돌려준다 (초안·발표된 글·기록이 화면과 어긋나지 않게) */
async function fresh(id?: number): Promise<Result> {
  const data = await manageTexts(await token());
  return data ? { ok: true, data, id } : { ok: false, error: "manage_signed_out" };
}

export async function login(password: string): Promise<Result> {
  let r: { token?: string; error?: string };
  try {
    r = await rpc("manage_login", { p_password: String(password ?? "") });
  } catch (e) {
    return { ok: false, error: why(e) };
  }
  if (!r.token) return { ok: false, error: r.error ?? "failed" };
  (await cookies()).set(MANAGE_COOKIE, r.token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 60 * 60 * 12, // DB 의 표와 같은 12시간
  });
  return fresh();
}

export async function logout(): Promise<void> {
  const t = await token();
  if (t) await rpc("manage_logout", { p_token: t }).catch(() => null);
  (await cookies()).delete(MANAGE_COOKIE);
  (await draftMode()).disable();
}

async function change(fn: string, args: Record<string, unknown>, publishes = false): Promise<Result> {
  let id: number | undefined;
  try {
    id = (await rpc<number | null>(fn, { p_token: await token(), ...args })) ?? undefined;
  } catch (e) {
    return { ok: false, error: why(e) };
  }
  if (publishes) revalidatePath("/"); // B站 홈은 정적 페이지라 발표하면 바로 다시 만든다 (메인 사이트는 /api/texts 로 30초 안에)
  return fresh(id);
}

const checkKey = (key: string) => {
  if (!TEXTS[key]) throw new Error("unknown key");
};

export async function saveDraft(key: string, zh: string, ko: string) {
  checkKey(key);
  return change("save_text_draft", { p_key: key, p_zh: zh, p_ko: ko });
}

export async function resetDraft(key: string) {
  checkKey(key);
  return change("reset_text_draft", { p_key: key });
}

export async function discardDrafts() {
  return change("discard_text_drafts", {});
}

export async function publish(note: string) {
  return change("publish_texts", { p_note: String(note ?? "").slice(0, 200) }, true);
}

export async function restore(id: number) {
  return change("restore_text_release", { p_id: Number(id) }, true);
}
