// 017_support.sql(문의 게시판)을 로컬 PGlite 에서 확인한다. 네트워크·실제 DB 를 쓰지 않는다.
//   npm i --no-save @electric-sql/pglite && node supabase/017_support.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

const file = (n) => readFileSync(new URL(n, import.meta.url), "utf8");
const db = new PGlite({ extensions: { pgcrypto } });
await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create schema extensions; grant usage on schema extensions to anon, authenticated, service_role;
  create schema auth; create table auth.users (id uuid primary key default gen_random_uuid(), email text);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
  create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
  alter table storage.objects enable row level security;
  grant usage on schema auth, public, storage to anon, authenticated, service_role;
`);
const BEFORE = ["001_accounts", "002_jobs", "003_research", "004_films", "007_film_music", "008_site_texts", "009_membership", "010_feedback",
                "011_manage_data", "012_internal_and_prices", "013_delete_account", "014_manage_admin", "015_film_style", "016_membership_upgrade"];
for (const f of BEFORE) await db.exec(file(`./${f}.sql`));
await db.exec(file("./017_support.sql"));
await db.exec(file("./017_support.sql")); // 다시 돌려도 안전

const q = async (sql, params) => (await db.query(sql, params)).rows;
const as = async (role, uid, fn) => {
  await db.exec(`select set_config('test.uid', '${uid ?? ""}', false); set role ${role};`);
  try {
    return await fn();
  } finally {
    await db.exec("reset role; select set_config('test.uid', '', false);");
  }
};
const fails = (p, code) => assert.rejects(p, (e) => e.message.includes(code), code);
const anon = async (sql, params) => (await as("anon", null, () => q(sql, params)))[0]?.r;
const user = async (email) => (await q("insert into auth.users (email) values ($1) returning id", [email]))[0].id;
const call = (u, sql, params) => as("authenticated", u, async () => (await q("select " + sql + " as r", params))[0].r);
const submit = (u, cat, title, body) => call(u, "submit_ticket($1, $2, $3)", [cat, title, body]);
const mine = (u) => call(u, "my_tickets()");

const a = await user("alice@example.com");
const b = await user("bob@example.com");
const t = await user("tester@cutscene.test");

// 로그인해야 남길 수 있다. 종류·빈칸·길이 확인
await fails(as("anon", null, () => q("select submit_ticket('bug', '제목', '내용')")), "permission denied");
await fails(submit(a, "refund", "제목", "내용"), "bad_category");
await fails(submit(a, "bug", "   ", "내용"), "empty");
await fails(submit(a, "bug", "제목", ""), "empty");
await fails(submit(a, "bug", "x".repeat(121), "내용"), "too_long");
const id1 = Number(await submit(a, "film", "  成片没有声音  ", "第二段之后听不到配音"));
assert.ok(id1 > 0);

// 표를 직접 읽거나 쓰지 못한다
await fails(as("authenticated", a, () => q("select * from support_tickets")), "permission denied");
await fails(as("anon", null, () => q("insert into support_tickets (user_id, category, title, body) values ($1, 'bug', 'x', 'y')", [a])), "permission denied");

// 자기 문의만 보인다. 제목 앞뒤 빈칸은 지운다. 내부 메모는 없다
let list = await mine(a);
assert.equal(list.length, 1);
assert.deepEqual(
  { id: list[0].id, category: list[0].category, title: list[0].title, status: list[0].status, reply: list[0].reply },
  { id: id1, category: "film", title: "成片没有声音", status: "open", reply: null },
);
assert.ok(!("memo" in list[0]), "내부 메모는 사용자에게 안 간다");
assert.deepEqual(await mine(b), []);
assert.deepEqual(await as("anon", null, async () => (await q("select my_tickets() r").catch(() => [{ r: "denied" }]))[0].r), "denied");

// 하루 5건까지
for (let i = 2; i <= 5; i++) await submit(a, "other", `문의 ${i}`, "내용");
await fails(submit(a, "other", "문의 6", "내용"), "too_many");
await db.query("update support_tickets set created_at = now() - interval '25 hours' where user_id = $1", [a]);
await submit(a, "other", "다음 날 문의", "내용");
await submit(t, "bug", "테스트 계정 문의", "내용");

// 관리 페이지: 표가 있어야 하고, 읽기 전용 표는 보기만
await q("select set_manage_password('correct horse battery')");
await q("select set_manage_viewer_password('professor reads only')");
const login = (pw) => anon("select manage_login($1) r", [pw]);
const admin = (await login("correct horse battery")).token;
const viewer = (await login("professor reads only")).token;
await fails(as("anon", null, () => q("select manage_tickets(null)")), "manage_signed_out");
await fails(as("anon", null, () => q("select manage_tickets('nope')")), "manage_signed_out");

let all = await anon("select manage_tickets($1) r", [admin]);
assert.equal(all.length, 7);
const first = all.find((x) => x.id === id1);
assert.equal(first.who, "U001");
assert.equal(first.email, "al***@example.com");
assert.equal(first.test, false);
assert.equal(all.find((x) => x.title === "테스트 계정 문의").test, true, ".test 이메일은 테스트로 표시");
const seenByViewer = await anon("select manage_tickets($1) r", [viewer]);
assert.equal(seenByViewer.length, 7);
assert.equal(seenByViewer.find((x) => x.id === id1).email, null, "읽기 전용 표에는 이메일을 안 보인다");

const save = (tok, id, st, rep, memo) => anon("select manage_ticket_save($1, $2, $3, $4, $5) r", [tok, id, st, rep, memo]);
await fails(as("anon", null, () => q("select manage_ticket_save($1, $2, 'working', '', '')", [viewer, id1])), "manage_read_only");
await fails(save(admin, id1, "done", "", ""), "bad_status");
await fails(save(admin, id1, "answered", "  ", ""), "need_reply");
await fails(save(admin, 999999, "working", "", ""), "not_found");

// 처리 중 + 내부 메모: 사용자에게는 메모가 안 보이고 답변도 아직 없다
await save(admin, id1, "working", "", "worker 로그 확인 필요");
list = await mine(a);
const mineFirst = list.find((x) => x.id === id1);
assert.equal(mineFirst.status, "working");
assert.equal(mineFirst.reply, null);
assert.equal(mineFirst.replied_at, null);

// 답변하고 완료: 사용자에게 답변과 시간이 보인다
await save(admin, id1, "answered", "已经修好了，请重新生成一次。", "worker 로그 확인 필요");
list = await mine(a);
const answered = list.find((x) => x.id === id1);
assert.equal(answered.status, "answered");
assert.equal(answered.reply, "已经修好了，请重新生成一次。");
assert.ok(answered.replied_at);
const repliedAt = answered.replied_at;
// 메모만 고치면 답변 시간은 그대로
await save(admin, id1, "answered", "已经修好了，请重新生成一次。", "메모 수정");
assert.equal((await mine(a)).find((x) => x.id === id1).replied_at, repliedAt);
// 답변을 지우면 답변 시간도 지운다
await save(admin, id1, "working", "", "메모 수정");
assert.equal((await mine(a)).find((x) => x.id === id1).replied_at, null);
await save(admin, id1, "answered", "已经修好了。", "");

// 목록 순서: 답변을 기다리는 것이 먼저, 답변 완료는 뒤로
all = await anon("select manage_tickets($1) r", [admin]);
assert.equal(all.at(-1).id, id1);
assert.ok(all.slice(0, -1).every((x) => x.status !== "answered"));

// 탈퇴해도 문의는 남고, 누구 것인지(이메일)는 사라진다
await call(b, "delete_my_account('탈퇴')");
await submit(a, "account", "탈퇴 전 확인", "내용");
const bTicketBefore = await submit(t, "other", "남는지 확인", "내용");
await call(t, "delete_my_account('注销')");
all = await anon("select manage_tickets($1) r", [admin]);
const kept = all.find((x) => x.id === Number(bTicketBefore));
assert.ok(kept, "탈퇴한 사람의 문의도 남는다");
assert.equal(kept.email, null);
assert.equal(kept.deleted, true);
assert.equal(kept.test, true, "테스트 계정 표시는 탈퇴 뒤에도 남는다");

console.log("017_support.sql: 모두 통과");
