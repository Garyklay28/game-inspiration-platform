import { cacheLife, cacheTag } from "next/cache";
import { getServerSupabase } from "./supabase";
import { TEXT_KEY, type TextOverrides } from "./text-key";

// 12/20: 관리자가 화면에서 고친 문구. 저장소(yt-recordings/status/site-text.json)에 "열쇠 → 고친 한국어·영어"로 둔다.
// 코드에 적힌 원문은 그대로 두고, 여기 있는 값이 있을 때만 바꿔 보여 준다. 지우면 원문으로 돌아간다.
const BUCKET = "yt-recordings";
const PATH = "status/site-text.json";
export const SITE_TEXT_TAG = "site-text";
const MAX_LEN = 600;
const MAX_KEYS = 2000;

function clean(raw: unknown): TextOverrides {
  const out: TextOverrides = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>).slice(0, MAX_KEYS)) {
    if (!TEXT_KEY.test(k) || !v || typeof v !== "object") continue;
    const o = v as Record<string, unknown>;
    const ko = typeof o.ko === "string" ? o.ko.slice(0, MAX_LEN) : undefined;
    const en = typeof o.en === "string" ? o.en.slice(0, MAX_LEN) : undefined;
    if (ko !== undefined || en !== undefined) out[k] = { ...(ko !== undefined ? { ko } : {}), ...(en !== undefined ? { en } : {}) };
  }
  return out;
}

async function readStored(): Promise<TextOverrides> {
  const sb = getServerSupabase();
  if (!sb) return {};
  const { data } = await sb.storage.from(BUCKET).download(PATH);
  if (!data) return {};
  try {
    return clean(JSON.parse(await data.text()));
  } catch {
    return {};
  }
}

/** 모든 페이지가 쓰는 고친 문구. 저장하면 바로 새로 읽고, 그 밖에는 5분마다 다시 읽는다. */
export async function getSiteText(): Promise<TextOverrides> {
  "use cache";
  cacheTag(SITE_TEXT_TAG);
  cacheLife({ stale: 60, revalidate: 300, expire: 3600 });
  try {
    return await readStored();
  } catch {
    return {};
  }
}

/** 문구 하나를 고치거나(ko, en) 원래대로 돌린다(둘 다 null). 저장된 전체를 돌려준다. */
export async function saveSiteText(key: string, ko: string | null, en: string | null): Promise<TextOverrides | null> {
  const sb = getServerSupabase();
  if (!sb || !TEXT_KEY.test(key)) return null;
  const all = await readStored();
  if (ko === null && en === null) delete all[key];
  else all[key] = { ...(ko !== null ? { ko: ko.slice(0, MAX_LEN) } : {}), ...(en !== null ? { en: en.slice(0, MAX_LEN) } : {}) };
  if (Object.keys(all).length > MAX_KEYS) return null;
  const up = await sb.storage.from(BUCKET).upload(PATH, Buffer.from(JSON.stringify(all, null, 1), "utf-8"), { contentType: "application/json", upsert: true });
  return up.error ? null : all;
}
