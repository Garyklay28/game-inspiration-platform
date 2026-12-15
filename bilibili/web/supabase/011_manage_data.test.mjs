// 011_manage_data.sql(관리 페이지 「数据」: 집계와 CSV)을 로컬 PGlite 에서 확인한다. 네트워크·실제 DB 를 쓰지 않는다.
//   npm i --no-save @electric-sql/pglite && node supabase/011_manage_data.test.mjs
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
for (const f of ["001_accounts", "002_jobs", "003_research", "004_films", "007_film_music", "008_site_texts", "009_membership", "010_feedback", "011_manage_data", "011_manage_data"])
  await db.exec(file(`./${f}.sql`)); // 011 은 다시 돌려도 안전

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
const user = async (email, at) => {
  const id = (await q("insert into auth.users (email) values ($1) returning id", [email]))[0].id;
  await q("update profiles set created_at = $2 where id = $1", [id, at]);
  return id;
};
const T0 = "2026-12-14 10:00:00+08";
const at = (min) => new Date(new Date(T0).getTime() + min * 60_000).toISOString();
const PLAN = { titles: ["t"], shots: [{ no: 1 }] };
const job = async (u, status, created, plan = PLAN) =>
  (await q("insert into jobs (user_id, game_id, status, plan, created_at, finished_at) values ($1,'gta6',$2,$3,$4,$5) returning id",
    [u, status, plan, at(created), ["queued", "running"].includes(status) ? null : at(created + 30)]))[0].id;
const run = (col, id, start, end, cost) =>
  q(`insert into job_runs (${col}, started_at, finished_at, cost_usd) values ($1,$2,$3,$4)`, [id, at(start), end === null ? null : at(end), cost]);
const film = async (u, j, status, created, mins, result = null) =>
  (await q("insert into films (job_id, user_id, voice, status, created_at, finished_at, result) values ($1,$2,'m-young',$3,$4,$5,$6) returning id",
    [j, u, status, at(created), at(created + mins), result]))[0].id;
const sql1 = async (role, uid, sql, params) => (await as(role, uid, () => q(sql, params)))[0];

// 사람: 가입 순서 a(U001) → t(U002, 테스트 계정) → b(U003)
const a = await user("alice@example.com", at(-300));
const t = await user("someone@demo.test", at(-200));
const b = await user("bob@example.com", at(-100));

// 기획안: a 완성(4분 만에 기획안, 콘티 1분), a 실패, b 포기(6분), b 취소, b 진행 중, t 완성(테스트)
const j1 = await job(a, "done", 0);
await run("job_id", j1, 1, 4, 0.7);
await run("job_id", j1, 10, 11, 0.08);
const j2 = await job(a, "failed", 5, null);
await run("job_id", j2, 5, 9, 0.3);
const j3 = await job(b, "stopped", 20);
await run("job_id", j3, 21, 26, 0.5);
await job(b, "cancelled", 40, null);
const j5 = await job(b, "running", 50, null);
await run("job_id", j5, 51, null, 0);
const j6 = await job(t, "done", 60);
await run("job_id", j6, 60, 61, 9.99);

// 영상: a 완성(6분), a 실패, t 완성(테스트)
const f1 = await film(a, j1, "done", 100, 6, { length: 62.5, cuts: 14 });
await run("film_id", f1, 101, 105, 0.15);
await film(a, j1, "failed", 120, 2);
const f3 = await film(t, j6, "done", 130, 3, { length: 30, cuts: 5 });
await run("film_id", f3, 130, 132, 5);

// 가격 페이지 → 주문 → 가상 결제: a 는 결제, b 는 취소, t(테스트)는 결제
for (const u of [a, b, t]) await as("authenticated", u, () => q("select note_pricing_view()"));
const pa = (await sql1("authenticated", a, "select start_checkout('plus') id")).id;
await as("authenticated", a, () => q("select pay_virtual($1,'wechat')", [pa]));
const pb = (await sql1("authenticated", b, "select start_checkout('pro') id")).id;
await as("authenticated", b, () => q("select cancel_checkout($1)", [pb]));
const pt = (await sql1("authenticated", t, "select start_checkout('pro') id")).id;
await as("authenticated", t, () => q("select pay_virtual($1,'alipay')", [pt]));

// 의견: a 기획안 4점(고쳐서 쓴다), a 영상 5점(그대로 쓴다), t 1점(테스트)
await as("authenticated", a, () => q("select submit_feedback($1,null,4,'edited','开头太慢')", [j1]));
await as("authenticated", a, () => q("select submit_feedback($1,$2,5,'as_is','')", [j1, f1]));
await as("authenticated", t, () => q("select submit_feedback($1,null,1,'no','测试')", [j6]));

// 관리 표 없이는 아무것도 못 본다. 안쪽 함수와 표도 직접 못 부른다
await q("select set_manage_password('correct horse battery')");
const token = (await sql1("anon", null, "select manage_login('correct horse battery') r")).r.token;
assert.ok(token);
await fails(as("anon", null, () => q("select manage_stats(null)")), "manage_signed_out");
await fails(as("anon", null, () => q("select manage_stats('nope')")), "manage_signed_out");
await fails(as("anon", null, () => q("select manage_export('nope','jobs')")), "manage_signed_out");
for (const fn of ["stats_people()", "stats_jobs()", "stats_films()"])
  await fails(as("anon", null, () => q(`select * from ${fn}`)), "permission denied");
await fails(as("authenticated", a, () => q("select * from stats_people()")), "permission denied");
await fails(as("anon", null, () => q("select manage_export($1,'users')", [token])), "not_found");

// 집계: 테스트 계정은 빼고
const s = (await sql1("anon", null, "select manage_stats($1) r", [token])).r;
assert.equal(s.test_users, 1);
assert.deepEqual({ ...s.pricing }, { plan: 10, storyboard: 5, film: 10, film_voice: 3 });
assert.equal(s.users, 2);
assert.equal(s.makers, 2);
assert.deepEqual(
  { ...s.plans },
  {
    submitted: 4, ended: 3, live: 1, written: 2, done: 1, awaiting: 0, stopped: 1, failed: 1, cancelled: 1,
    plan_min_median: 5, plan_min_avg: 5, board_min_median: 1, cost_median: 0.78, cost_avg: 0.78, cost_all: 1.58,
  },
);
assert.deepEqual(
  { ...s.films },
  { made: 2, done: 1, failed: 1, live: 0, plans: 1, min_median: 6, min_avg: 6, cost_median: 0.15, cost_avg: 0.15, cost_all: 0.15 },
);
assert.equal(s.pay.viewers, 2);
assert.equal(s.pay.orderers, 2);
assert.equal(s.pay.payers, 1);
assert.equal(s.pay.orders, 2);
assert.equal(s.pay.paid, 1);
assert.equal(s.pay.cancelled, 1);
assert.equal(Number(s.pay.revenue), 59);
assert.equal(s.pay.wechat, 1);
assert.equal(s.pay.alipay, 0);
assert.deepEqual(s.pay.by_plan.map((p) => [p.id, p.paid]), [["starter", 0], ["plus", 1], ["pro", 0]]);
assert.deepEqual({ ...s.voc.plan }, { n: 1, avg: 4, as_is: 0, edited: 1, no: 0 });
assert.deepEqual({ ...s.voc.film }, { n: 1, avg: 5, as_is: 1, edited: 0, no: 0 });
assert.deepEqual(s.voc.said.map((v) => [v.rating, v.use, v.comment, v.film]), [[4, "edited", "开头太慢", false]]);

// p_all: 테스트 계정도 넣으면
const all = (await sql1("anon", null, "select manage_stats($1, true) r", [token])).r;
assert.equal(all.users, 3);
assert.equal(all.plans.done, 2);
assert.equal(all.pay.paid, 2);
assert.equal(Number(all.pay.revenue), 188);
assert.equal(all.voc.plan.n, 2);

// CSV 줄: 모두 넣고 테스트 계정은 test=1. 이메일·계정 번호는 나가지 않는다
const ex = async (kind) => (await sql1("anon", null, "select manage_export($1,$2) r", [token, kind])).r;
const jobs = await ex("jobs");
assert.equal(jobs.length, 6);
assert.deepEqual(
  { ...jobs[0] },
  {
    job: j1.slice(0, 8), user: "U001", test: 0, game: "gta6", idea: "", status: "done", error: null, decision: null,
    created_at: "2026-12-14 10:00:00", finished_at: "2026-12-14 10:30:00", plan_ready_min: 4, total_min: 30,
    runs: 2, machine_min: 4, cost_usd: 0.78, credits: 0, rating: 4, would_use: "edited",
  },
);
assert.deepEqual(jobs.map((j) => [j.user, j.test]), [["U001", 0], ["U001", 0], ["U003", 0], ["U003", 0], ["U003", 0], ["U002", 1]]);
const films = await ex("films");
assert.deepEqual(films.map((f) => [f.film, f.user, f.status, f.total_min, f.length_s, f.cuts, f.rating]), [
  [f1.slice(0, 8), "U001", "done", 6, 62.5, 14, 5],
  [films[1].film, "U001", "failed", 2, null, null, null],
  [f3.slice(0, 8), "U002", "done", 3, 30, 5, null],
]);
const pays = await ex("payments");
assert.deepEqual(pays.map((p) => [p.user, p.plan, p.status, p.method, p.test]), [["U001", "plus", "succeeded", "wechat", 0], ["U003", "pro", "cancelled", null, 0], ["U002", "pro", "succeeded", "alipay", 1]]);
assert.match(pays[0].ref, /^VIRTUAL-/);
const credits = await ex("credits");
assert.deepEqual(credits.filter((c) => c.user === "U001").map((c) => [c.reason, c.delta, c.balance_after]), [["signup_bonus", 30, 30], ["topup", 125, 155]]);
const votes = await ex("feedback");
assert.deepEqual(votes.map((v) => [v.user, v.kind, v.rating, v.would_use, v.comment, v.test]), [
  ["U001", "plan", 4, "edited", "开头太慢", 0], ["U001", "film", 5, "as_is", "", 0], ["U002", "plan", 1, "no", "测试", 1],
]);
assert.equal((await ex("views")).length, 3);
const everything = JSON.stringify([jobs, films, pays, credits, votes, await ex("views")]);
assert.ok(!everything.includes("@"), "이메일이 나가면 안 된다");
for (const id of [a, b, t]) assert.ok(!everything.includes(id), "계정 번호가 나가면 안 된다");

console.log("011_manage_data.sql: 모두 통과");
