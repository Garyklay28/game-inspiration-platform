// 012_internal_and_prices.sql(내부 계정 + 멤버십 가격)을 로컬 PGlite 에서 확인한다. 네트워크·실제 DB 를 쓰지 않는다.
//   npm i --no-save @electric-sql/pglite && node supabase/012_internal_and_prices.test.mjs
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
for (const f of ["001_accounts", "002_jobs", "003_research", "004_films", "007_film_music", "008_site_texts", "009_membership", "010_feedback", "011_manage_data"])
  await db.exec(file(`./${f}.sql`));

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
const buy = async (uid, plan) => {
  const id = (await sql1("authenticated", uid, "select start_checkout($1) id", [plan])).id;
  await as("authenticated", uid, () => q("select pay_virtual($1, 'wechat')", [id]));
  return (await q("select amount_cny::float a from payments where id = $1", [id]))[0].a;
};

// 가입 순서: a(U001) → me(U002, 우리 계정) → t(U003, .test) → b(U004)
const a = await user("alice@example.com", 0);
const me = await user("dev@example.com", 1);
const t = await user("someone@demo.test", 2);
const b = await user("bob@example.com", 3);

// 가격을 바꾸기 전에 끝난 결제는 그 금액 그대로 남아야 한다
assert.equal(await buy(a, "plus"), 59);

await db.exec(file("./012_internal_and_prices.sql"));
await db.exec(file("./012_internal_and_prices.sql")); // 다시 돌려도 안전

// 새 가격: 누구나 볼 수 있고, 새 주문은 새 가격으로
const plans = await as("anon", null, () => q("select id, price_cny::float price, credits from membership_plans order by sort"));
assert.deepEqual(plans, [
  { id: "starter", price: 49, credits: 50 },
  { id: "plus", price: 122, credits: 125 },
  { id: "pro", price: 292, credits: 300 },
]);
assert.equal(await buy(b, "plus"), 122);
assert.equal((await q("select amount_cny::float a from payments where user_id = $1", [a]))[0].a, 59);

// 영상 1건 원가 $1.27 × 6.7 에서 모든 등급의 이익률이 65% 이상, 큰 등급의 1건 값이 더 비싸지 않다
const unit = 1.27 * 6.7;
let last = Infinity;
for (const p of plans) {
  const sell = p.price / (p.credits / 25);
  assert.ok((sell - unit) / sell >= 0.65, `${p.id} 이익률 65% 미만`);
  assert.ok(sell <= last, `${p.id} 1건 값이 더 작은 등급보다 비싸다`);
  last = sell;
}

// 내부 계정 표: 사이트(공개 키·로그인 사용자)에서는 읽지도 쓰지도 못한다
await fails(as("anon", null, () => q("select * from internal_accounts")), "permission denied");
await fails(as("authenticated", me, () => q("select * from internal_accounts")), "permission denied");
await fails(as("authenticated", me, () => q("insert into internal_accounts (user_id) values ($1)", [me])), "permission denied");
await fails(as("authenticated", me, () => q("select * from stats_people()")), "permission denied");
await fails(as("anon", null, () => q("select * from stats_people()")), "permission denied");

// SQL 편집기에서 작업 번호로 우리 계정을 표시한다 (파일 머리말의 방법)
const PLAN = { titles: ["t"], shots: [{ no: 1 }] };
const myJob = (await q("insert into jobs (user_id, game_id, status, plan) values ($1,'gta6','done',$2) returning id", [me, PLAN]))[0].id;
await q("insert into jobs (user_id, game_id, status, plan) values ($1,'gta6','done',$2)", [b, PLAN]);
await q(`insert into public.internal_accounts (user_id) select distinct user_id from public.jobs where id::text like '${myJob.slice(0, 8)}%' on conflict do nothing`);
await q(`insert into public.internal_accounts (user_id) select distinct user_id from public.jobs where id::text like '${myJob.slice(0, 8)}%' on conflict do nothing`);
assert.deepEqual((await q("select user_id from internal_accounts")).map((r) => r.user_id), [me]);

// 집계: 내부 계정은 테스트 계정처럼 빠지고, 번호는 그대로
await q("select set_manage_password('correct horse battery')");
const token = (await sql1("anon", null, "select manage_login('correct horse battery') r")).r.token;
const s = (await sql1("anon", null, "select manage_stats($1) r", [token])).r;
assert.equal(s.test_users, 2);
assert.equal(s.users, 2);
assert.equal(s.makers, 1);
assert.equal(s.plans.done, 1);
assert.deepEqual(s.pay.by_plan.map((p) => [p.id, p.price, p.paid]), [["starter", 49, 0], ["plus", 122, 2], ["pro", 292, 0]]);
const all = (await sql1("anon", null, "select manage_stats($1, true) r", [token])).r;
assert.equal(all.users, 4);
assert.equal(all.makers, 2);
const jobs = (await sql1("anon", null, "select manage_export($1,'jobs') r", [token])).r;
assert.deepEqual(jobs.map((j) => [j.user, j.test]).sort(), [["U002", 1], ["U004", 0]]);
const credits = (await sql1("anon", null, "select manage_export($1,'credits') r", [token])).r;
assert.deepEqual([...new Set(credits.map((c) => `${c.user}:${c.test}`))].sort(), ["U001:0", "U002:1", "U003:1", "U004:0"]);
assert.ok(!JSON.stringify([jobs, credits]).includes("@"), "이메일이 나가면 안 된다");

console.log("012_internal_and_prices.sql: 모두 통과");
