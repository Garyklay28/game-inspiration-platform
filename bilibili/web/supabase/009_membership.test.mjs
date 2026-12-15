// 009_membership.sql(월 멤버십 + 가상 결제)을 로컬 PGlite 에서 확인한다. 네트워크·실제 DB 를 쓰지 않는다.
//   npm i --no-save @electric-sql/pglite && node supabase/009_membership.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const file = (n) => readFileSync(new URL(n, import.meta.url), "utf8");
const db = new PGlite();
await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create schema auth; create table auth.users (id uuid primary key default gen_random_uuid());
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
  create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
  alter table storage.objects enable row level security;
  grant usage on schema auth, public, storage to anon, authenticated, service_role;
`);
for (const f of ["./001_accounts.sql", "./002_jobs.sql", "./003_research.sql", "./004_films.sql", "./007_film_music.sql", "./009_membership.sql", "./009_membership.sql"])
  await db.exec(file(f)); // 009 는 다시 돌려도 안전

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
const newUser = async () => (await q("insert into auth.users default values returning id"))[0].id;
const credits = async (u) => (await q("select credits from profiles where id=$1", [u]))[0].credits;
const start = (u, plan) => as("authenticated", u, async () => (await q("select start_checkout($1) as id", [plan]))[0].id);
const pay = (u, id, method = "alipay") => as("authenticated", u, async () => (await q("select pay_virtual($1,$2) as r", [id, method]))[0].r);
const payment = async (id) => (await q("select * from payments where id=$1", [id]))[0];

const a = await newUser();
const b = await newUser();

// 등급은 누구나 읽는다 (가격 페이지). 표를 고치거나 결제 기록을 직접 읽을 수는 없다
const plans = await as("anon", null, () => q("select id, price_cny::float as price, credits from membership_plans order by sort"));
assert.deepEqual(plans, [
  { id: "starter", price: 29, credits: 50 },
  { id: "plus", price: 59, credits: 125 },
  { id: "pro", price: 129, credits: 300 },
]);
await fails(as("anon", null, () => q("select * from payments")), "permission denied");
await fails(as("authenticated", a, () => q("update membership_plans set price_cny = 1")), "permission denied");
await fails(as("authenticated", a, () => q("insert into memberships (user_id, plan_id, started_at, expires_at) values ($1,'pro',now(),now()+interval '1 year')", [a])), "permission denied");
await fails(as("anon", null, () => q("select start_checkout('plus')")), "permission denied");
await fails(start(null, "plus"), "not_signed_in");
await fails(start(a, "gold"), "not_found");

// 주문 → pending, VIRTUAL- 번호, 금액·크레딧은 등급표에서 (브라우저가 정하지 않는다)
const o1 = await start(a, "plus");
let p = await payment(o1);
assert.equal(p.status, "pending");
assert.match(p.provider_ref, /^VIRTUAL-[0-9A-F]{10}$/);
assert.equal(Number(p.amount_cny), 59);
assert.equal(p.credits, 125);
assert.equal(await credits(a), 30); // 주문만으로는 아무것도 안 들어온다

// 남의 주문은 못 보고 못 낸다. 결제 수단은 둘 중 하나
assert.equal((await as("authenticated", b, () => q("select id from payments"))).length, 0);
await fails(pay(b, o1), "not_found");
await fails(pay(a, o1, "visa"), "bad_method");
await fails(pay(a, o1, null), "bad_method");

// 새 주문을 만들면 예전 pending 은 닫힌다
const o2 = await start(a, "plus");
assert.equal((await payment(o1)).status, "expired");
await fails(pay(a, o1), "not_pending");

// 가상 결제: 크레딧 +125, 장부 'topup', 멤버십 30일
const r = await pay(a, o2, "wechat");
assert.equal(r.credits, 125);
assert.equal(r.balance, 155);
assert.equal(await credits(a), 155);
p = await payment(o2);
assert.equal(p.status, "succeeded");
assert.equal(p.method, "wechat");
assert.ok(p.paid_at);
const led = await q("select delta, reason, balance_after from credit_ledger where user_id=$1 order by id desc limit 1", [a]);
assert.deepEqual(led, [{ delta: 125, reason: "topup", balance_after: 155 }]);
const mem = await as("authenticated", a, () => q("select plan_id, round(extract(epoch from expires_at - started_at) / 86400) as days from memberships"));
assert.deepEqual(mem.map((m) => [m.plan_id, Number(m.days)]), [["plus", 30]]);
assert.equal((await as("authenticated", b, () => q("select * from memberships"))).length, 0);

// 같은 주문을 두 번 낼 수 없고, 멤버십 기간 안에는 다시 살 수 없다
await fails(pay(a, o2), "not_pending");
await fails(start(a, "pro"), "already_member");

// 기간이 끝나면 다시 살 수 있다
await q("update memberships set expires_at = now() - interval '1 minute' where user_id=$1", [a]);
const o3 = await start(a, "pro");
await pay(a, o3);
assert.equal(await credits(a), 455);
assert.equal((await q("select plan_id from memberships where user_id=$1", [a]))[0].plan_id, "pro");

// 30분이 지난 주문은 낼 수 없다. 취소는 내 pending 만
const o4 = await start(b, "starter");
await q("update payments set created_at = now() - interval '31 minutes' where id=$1", [o4]);
await fails(pay(b, o4), "order_expired");
assert.equal(await credits(b), 30);
const o5 = await start(b, "starter");
await fails(as("authenticated", a, () => q("select cancel_checkout($1)", [o5])), "not_pending");
await as("authenticated", b, () => q("select cancel_checkout($1)", [o5]));
assert.equal((await payment(o5)).status, "cancelled");
await fails(pay(b, o5), "not_pending");

// 하루 주문은 10건까지 (o4, o5 포함)
for (let i = 0; i < 8; i++) await start(b, "starter");
await fails(start(b, "starter"), "too_many_orders");

// 가격 페이지 방문: 로그인한 사람만, 하루 한 줄
await fails(as("anon", null, () => q("select note_pricing_view()")), "permission denied");
for (let i = 0; i < 3; i++) await as("authenticated", a, () => q("select note_pricing_view()"));
await as("authenticated", b, () => q("select note_pricing_view()"));
assert.equal((await q("select count(*)::int as n from site_events"))[0].n, 2);
await fails(as("authenticated", a, () => q("select * from site_events")), "permission denied");

console.log("009_membership.sql: 모두 통과");
