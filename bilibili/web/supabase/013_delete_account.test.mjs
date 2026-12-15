// 013_delete_account.sql(회원 탈퇴)을 로컬 PGlite 에서 확인한다. 네트워크·실제 DB 를 쓰지 않는다.
//   npm i --no-save @electric-sql/pglite && node supabase/013_delete_account.test.mjs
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
for (const f of ["001_accounts", "002_jobs", "003_research", "004_films", "007_film_music", "008_site_texts", "009_membership", "010_feedback", "011_manage_data", "012_internal_and_prices", "013_delete_account", "013_delete_account"])
  await db.exec(file(`./${f}.sql`)); // 013 은 다시 돌려도 안전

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
const sql1 = async (role, uid, sql, params) => (await as(role, uid, () => q(sql, params)))[0];
const user = async (email, min) => {
  const id = (await q("insert into auth.users (email) values ($1) returning id", [email]))[0].id;
  await q("update profiles set created_at = $2 where id = $1", [id, new Date(Date.UTC(2026, 11, 14, 2, min)).toISOString()]);
  return id;
};
const PLAN = { titles: ["t"], shots: [{ no: 1 }] };
const job = async (u, status = "done") => (await q("insert into jobs (user_id, game_id, status, plan) values ($1,'gta6',$2,$3) returning id", [u, status, PLAN]))[0].id;
const film = async (u, j, status = "done") =>
  (await q("insert into films (job_id, user_id, voice, status, expires_at) values ($1,$2,'m-young',$3, now() + interval '7 days') returning id", [j, u, status]))[0].id;
const quit = (u, word) => as("authenticated", u, () => q("select delete_my_account($1)", [word]));

// 가입 순서: a(U001) → t(U002, .test) → b(U003) → c(U004)
const a = await user("alice@example.com", 0);
const t = await user("someone@demo.test", 1);
const b = await user("bob@example.com", 2);
const c = await user("carol@example.com", 3);

// a: 기획안·영상·평가·가상 결제가 다 있는 사람
const aJob = await job(a);
const aFilm = await film(a, aJob);
await as("authenticated", a, () => q("select submit_feedback($1,null,4,'edited','좋아요')", [aJob]));
const pay = (await sql1("authenticated", a, "select start_checkout('plus') id")).id;
await as("authenticated", a, () => q("select pay_virtual($1, 'wechat')", [pay]));
await job(t);
const bJob = await job(b, "running");
await job(c, "awaiting");

// 관리 페이지에서 보는 숫자와 CSV 전부 (탈퇴 전)
await q("select set_manage_password('correct horse battery')");
const token = (await sql1("anon", null, "select manage_login('correct horse battery') r")).r.token;
const KINDS = ["jobs", "films", "credits", "payments", "feedback", "views"];
const snapshot = async () => {
  const out = { stats: (await sql1("anon", null, "select manage_stats($1, true) r", [token])).r, real: (await sql1("anon", null, "select manage_stats($1) r", [token])).r };
  for (const k of KINDS) out[k] = (await sql1("anon", null, "select manage_export($1,$2) r", [token, k])).r;
  return out;
};
const before = await snapshot();

// 막는 경우: 로그인 안 함, 확인 말이 다름, 만드는 중
await fails(as("anon", null, () => q("select delete_my_account('注销')")), "permission denied");
await fails(quit(null, "注销"), "not_signed_in");
await fails(quit(a, "确认"), "bad_confirm");
await fails(quit(a, ""), "bad_confirm");
await fails(quit(a, null), "bad_confirm");
await fails(quit(b, "注销"), "busy");
await q("update films set status = 'running' where id = $1", [aFilm]);
await fails(quit(a, "注销"), "busy");
await q("update films set status = 'done' where id = $1", [aFilm]);
assert.equal((await q("select count(*)::int n from auth.users"))[0].n, 4, "막혔으면 아무것도 지우지 않는다");

// a 탈퇴 (앞뒤 빈칸은 괜찮다), t 는 한국어 확인 말로 탈퇴
await quit(a, " 注销 ");
await quit(t, "탈퇴");

// 로그인 계정(이메일)은 사라지고, 프로필은 이메일 없는 번호로 남는다
assert.deepEqual((await q("select email from auth.users order by email")).map((r) => r.email), ["bob@example.com", "carol@example.com"]);
const gone = await q("select id from profiles where deleted_at is not null order by created_at");
assert.deepEqual(gone.map((r) => r.id), [a, t]);

// 기록은 남고, 「数据」 숫자·CSV·U 번호는 그대로 (t 는 계속 테스트 계정으로 빠진다)
const after = await snapshot();
for (const k of ["stats", "real", ...KINDS]) assert.deepEqual(after[k], before[k], `${k} 가 바뀌면 안 된다`);
assert.ok(!JSON.stringify(after).includes("@"), "이메일이 나가면 안 된다");

// a 의 영상 파일은 작업자가 다음에 지우도록 보관 기간이 지났다
const expired = (await q("select expired_films() r"))[0].r;
assert.deepEqual(expired.map((e) => e.film_id), [aFilm]);

// 승인을 기다리던 기획안은 「그만둠」 으로 닫힌다
await quit(c, "注销");
assert.deepEqual((await q("select status from jobs where user_id = $1", [c])).map((r) => r.status), ["cancelled"]);

// 만들던 작업이 끝나면 탈퇴할 수 있다
await q("update jobs set status = 'done' where id = $1", [bJob]);
await quit(b, "注销");
assert.equal((await q("select count(*)::int n from auth.users"))[0].n, 0);
assert.equal((await q("select count(*)::int n from profiles"))[0].n, 4);

console.log("013_delete_account.sql: 모두 통과");
