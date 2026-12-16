// 016_membership_upgrade.sql(멤버십 올리기)을 로컬 PGlite 에서 확인한다. 네트워크·실제 DB 를 쓰지 않는다.
//   npm i --no-save @electric-sql/pglite && node supabase/016_membership_upgrade.test.mjs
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
                "011_manage_data", "012_internal_and_prices", "013_delete_account", "014_manage_admin", "015_film_style"];
for (const f of BEFORE) await db.exec(file(`./${f}.sql`));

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
const credits = async (u) => (await q("select credits from profiles where id = $1", [u]))[0].credits;
const call = (u, sql, params) => as("authenticated", u, async () => (await q("select " + sql + " as r", params))[0].r);
const buy = (u, plan) => call(u, "start_checkout($1)", [plan]);
const up = (u, plan) => call(u, "start_upgrade($1)", [plan]);
const pay = (u, id) => call(u, "pay_virtual($1, 'wechat')", [id]);
const payment = async (id) => (await q("select kind, from_plan, plan_id, amount_cny::float as amount, credits, status from payments where id = $1", [id]))[0];
const member = async (u) => (await q("select plan_id, started_at, expires_at, payment_id from memberships where user_id = $1", [u]))[0];

// 016 전에 이미 가입한 사람: 예전 결제는 「new」 가 된다
const a = await user("alice@example.com");
const firstPay = await buy(a, "starter");
await pay(a, firstPay);
await db.exec(file("./016_membership_upgrade.sql"));
await db.exec(file("./016_membership_upgrade.sql")); // 다시 돌려도 안전
assert.equal((await payment(firstPay)).kind, "new");
const start = await member(a);
const bonus = 30;
assert.equal(await credits(a), bonus + 50);

// 낮추기·같은 등급은 안 된다. 새로 가입하는 길은 여전히 막혀 있다
await fails(up(a, "starter"), "not_upgrade");
await fails(buy(a, "plus"), "already_member");
await fails(up(a, "gold"), "not_found");

// 入门 → 进阶: ¥73, 75 크레딧, 끝나는 날은 그대로
const toPlus = await up(a, "plus");
assert.deepEqual(await payment(toPlus), { kind: "upgrade", from_plan: "starter", plan_id: "plus", amount: 73, credits: 75, status: "pending" });
const r = await pay(a, toPlus);
assert.equal(r.kind, "upgrade");
assert.equal(await credits(a), bonus + 125);
let now = await member(a);
assert.equal(now.plan_id, "plus");
assert.equal(now.payment_id, toPlus);
assert.equal(+now.expires_at, +start.expires_at, "끝나는 날은 그대로");
assert.equal(+now.started_at, +start.started_at);
await fails(pay(a, toPlus), "not_pending");
await fails(up(a, "starter"), "not_upgrade");
await fails(up(a, "plus"), "not_upgrade");

// 进阶 → 专业: ¥170, 175 크레딧. 모두 합치면 专业 한 번 산 것과 같다
const toPro = await up(a, "pro");
assert.deepEqual(await payment(toPro), { kind: "upgrade", from_plan: "plus", plan_id: "pro", amount: 170, credits: 175, status: "pending" });
await pay(a, toPro);
assert.equal(await credits(a), bonus + 300);
assert.equal((await q("select sum(amount_cny)::float s from payments where user_id = $1 and status = 'succeeded'", [a]))[0].s, 292);
await fails(up(a, "pro"), "not_upgrade");
await fails(up(a, "plus"), "not_upgrade");

// 入门 → 专业 한 번에: ¥243, 250 크레딧
const b = await user("bob@example.com");
await fails(up(b, "plus"), "not_member");
await pay(b, await buy(b, "starter"));
const bPro = await up(b, "pro");
assert.deepEqual([(await payment(bPro)).amount, (await payment(bPro)).credits], [243, 250]);
// 새 주문을 만들면 예전 pending 은 닫힌다
const bPlus = await up(b, "plus");
assert.equal((await payment(bPro)).status, "expired");
await fails(pay(b, bPro), "not_pending");
// 주문한 뒤 등급이 바뀌었으면 (다른 창에서 이미 올렸으면) 그 차액으로는 결제하지 않는다
await q("update memberships set plan_id = 'plus' where user_id = $1", [b]);
const left = await credits(b);
await fails(pay(b, bPlus), "plan_changed");
// 주문한 뒤 멤버십이 끝났으면 결제하지 않는다
await q("update memberships set plan_id = 'starter' where user_id = $1", [b]);
const late = await up(b, "plus");
await q("update memberships set expires_at = now() - interval '1 minute' where user_id = $1", [b]);
await fails(pay(b, late), "not_member");
assert.equal(await credits(b), left, "실패하면 크레딧도 그대로");
assert.equal((await payment(late)).status, "pending");
// 끝난 뒤에는 다시 새로 가입할 수 있다 (009 와 같음)
await pay(b, await buy(b, "plus"));
assert.equal((await member(b)).plan_id, "plus");

// 권한: 로그인하지 않으면 부를 수 없다
await fails(as("anon", null, () => q("select start_upgrade('pro')")), "permission denied");

// 관리 페이지: 「数据」 에 升级 건수, 결제 CSV 에 종류와 이전 등급. 읽기 전용 비밀번호도 그대로 읽는다
await q("select set_manage_password('correct horse battery')");
await q("select set_manage_viewer_password('professor reads only')");
for (const pw of ["correct horse battery", "professor reads only"]) {
  const tk = (await anon("select manage_login($1) r", [pw])).token;
  const stats = await anon("select manage_stats($1, true) r", [tk]);
  const pays = stats.payments ?? Object.values(stats).find((v) => v && typeof v === "object" && "upgrades" in v);
  assert.ok(pays, "数据 에 결제 묶음이 있다");
  assert.equal(pays.upgrades, 2, pw);
  assert.equal(pays.paid, 5, pw); // alice 3건 (가입 + 升级 2) · bob 2건 (가입 2)
  const rows = await anon("select manage_export($1, 'payments') r", [tk]);
  const ups = rows.filter((x) => x.kind === "upgrade").map((x) => `${x.from_plan}>${x.plan}`).sort();
  assert.deepEqual(ups, ["plus>pro", "starter>plus", "starter>plus", "starter>plus", "starter>pro"], pw); // 닫힌 주문·안 낸 주문도 줄로 남는다
  assert.ok(rows.every((x) => "kind" in x && "from_plan" in x), "CSV 칸 순서는 src/lib/manage-data.ts 가 정한다 (jsonb 는 열쇠를 길이순으로 둔다)");
}
const defs = (await q("select pg_get_functiondef('manage_stats(text, boolean)'::regprocedure) s, pg_get_functiondef('manage_export(text, text)'::regprocedure) e"))[0];
assert.equal(defs.s.split("'upgrades'").length - 1, 1, "두 번 돌려도 한 번만 넣는다");
assert.equal(defs.e.split("pm.kind").length - 1, 1, "두 번 돌려도 한 번만 넣는다");
assert.ok(defs.e.includes("public.manage_role(p_token)") && defs.s.includes("public.manage_role(p_token)"), "014 가 고친 읽기 전용 권한을 그대로 둔다");
assert.ok(defs.e.includes("as style"), "015 가 넣은 成片 스타일 칸도 그대로");

// 사이트가 payments 에서 membership_plans(...) 를 묶어 읽을 수 있게, 두 표 사이 연결은 하나뿐이어야 한다
assert.equal((await q("select count(*)::int n from pg_constraint where conrelid = 'public.payments'::regclass and confrelid = 'public.membership_plans'::regclass"))[0].n, 1);

// 누가 009 를 다시 돌려도 016 을 다시 돌리면 升级 결제가 돌아온다
await db.exec(file("./009_membership.sql"));
await db.exec(file("./016_membership_upgrade.sql"));
const c = await user("carol@example.com");
await pay(c, await buy(c, "starter"));
await pay(c, await up(c, "plus"));
assert.equal((await member(c)).plan_id, "plus");

console.log("016_membership_upgrade.sql: 모두 통과");
