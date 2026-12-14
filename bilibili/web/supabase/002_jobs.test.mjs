// 002_jobs.sql, 003_research.sql, 006_manual_approve.sql 을 로컬 PGlite(브라우저용 Postgres)에서 확인한다. 네트워크·실제 DB 를 쓰지 않는다.
//   npm i --no-save @electric-sql/pglite && node supabase/002_jobs.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const file = (n) => readFileSync(new URL(n, import.meta.url), "utf8");
const db = new PGlite();
// Supabase 가 미리 만들어 두는 것들 (역할, auth.users, auth.uid())
await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create schema auth; create table auth.users (id uuid primary key default gen_random_uuid());
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  grant usage on schema auth, public to anon, authenticated, service_role;
`);
await db.exec(file("./001_accounts.sql"));
await db.exec(file("./002_jobs.sql"));
await db.exec(file("./002_jobs.sql")); // 다시 돌려도 안전
await db.exec(file("./003_research.sql"));
await db.exec(file("./003_research.sql"));
await db.exec(file("./006_manual_approve.sql"));
await db.exec(file("./006_manual_approve.sql"));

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
const credits = async (u) => (await q("select credits from profiles where id=$1", [u]))[0].credits;
const job = async (id) => (await q("select * from jobs where id=$1", [id]))[0];
const newUser = async () => (await q("insert into auth.users default values returning id"))[0].id;
const create = (u, game = "genshin_impact", idea = "") =>
  as("authenticated", u, async () => (await q("select create_job($1, $2) as id", [game, idea]))[0].id);
const claim = () => as("service_role", null, async () => (await q("select claim_job() as j"))[0].j);
const finish = (run, outcome, { plan = null, review = null, error = null, cost = 0.6, run_id = "20261213-000000" } = {}) =>
  as("service_role", null, async () =>
    (await q("select finish_run($1,$2,$3,$4,$5,$6,$7) as ok", [run, outcome, plan, review, error, cost, run_id]))[0].ok);
const decide = (u, id, rid, action, comment = "") =>
  as("authenticated", u, () => q("select decide_job($1,$2,$3,$4)", [id, rid, action, comment]));
const R = (id, ok = true, rw = true) => ({ review_id: id, digest: "d-" + id, can_approve: ok, can_rewrite: rw });

const a = await newUser();
const b = await newUser();
assert.equal(await credits(a), 30);

// 만들기: 10 차감, 진행 중에는 하나만
const j1 = await create(a, "genshin_impact", "  想做新手向攻略  ");
assert.equal(await credits(a), 20);
assert.equal((await job(j1)).idea, "想做新手向攻略");
await fails(create(a), "job_in_progress");
await fails(create(b, "not_a_game"), "unknown_game");
await fails(create(b, "genshin_impact", "字".repeat(201)), "idea_too_long");
await fails(create(null), "not_signed_in");

// 다른 사람 작업은 보이지도, 건드려지지도 않는다. 브라우저 역할은 쓰기·작업자 함수를 못 쓴다
assert.equal((await as("authenticated", b, () => q("select id from jobs"))).length, 0);
assert.equal((await as("authenticated", a, () => q("select id from jobs"))).length, 1);
await fails(as("authenticated", b, () => q("select cancel_job($1)", [j1])), "not_found");
await fails(as("authenticated", a, () => q("update jobs set status='done'")), "permission denied");
await fails(as("authenticated", a, () => q("update profiles set credits=999")), "permission denied");
await fails(as("authenticated", a, () => q("select * from job_runs")), "permission denied");
for (const f of ["claim_job()", "cost_today()", `fail_job('${j1}','x')`, `move_credits('${a}',100,'admin',null)`, "finish_run(1,'done')"])
  await fails(as("authenticated", a, () => q("select " + f)), "permission denied");
await fails(as("anon", null, () => q("select create_job('genshin_impact')")), "permission denied");

// 작업자: 가져가기 → 신호 → 기획안 완성
const c1 = await claim();
assert.equal(c1.job_id, j1);
assert.equal(c1.decision, null);
assert.equal(await claim(), null); // 하나뿐
await fails(as("authenticated", a, () => q("select cancel_job($1)", [j1])), "already_started");
assert.equal((await as("service_role", null, () => q("select job_beat($1,$2,$3) as ok", [c1.run, ["collect"], 0.1])))[0].ok, true);
assert.deepEqual((await job(j1)).progress, ["collect"]);
assert.equal(await finish(c1.run, "awaiting", { plan: { titles: ["v1"] }, review: R("r1") }), true);
assert.equal(await finish(c1.run, "failed"), false); // 끝난 실행은 다시 못 끝낸다
assert.equal((await job(j1)).status, "awaiting");

// 打回: 의견 필수, 무료, 지난 원고에 대한 답은 거절
await fails(decide(a, j1, "r1", "rewrite", "  "), "comment_required");
await fails(decide(b, j1, "r1", "approve"), "not_found");
await decide(a, j1, "r1", "rewrite", "开头太慢");
assert.equal(await credits(a), 20);
await fails(decide(a, j1, "r1", "approve"), "stale_review");
const c2 = await claim();
assert.equal(c2.decision.action, "rewrite");
assert.equal(c2.decision.digest, "d-r1");
assert.equal(c2.run_id, "20261213-000000"); // 이어 하기 파일을 찾을 번호
await finish(c2.run, "awaiting", { plan: { titles: ["v2"] }, review: R("r2", true, false) });
await fails(decide(a, j1, "r2", "rewrite", "再改"), "cannot_rewrite");

// 批准: 5 차감. 分镜 이 실패하면 5 환불하고 다시 批准 할 수 있다
await decide(a, j1, "r2", "approve");
assert.equal(await credits(a), 15);
const c3 = await claim();
await finish(c3.run, "failed", { error: "boom", review: { research: null } });
assert.equal((await job(j1)).review.review_id, "r2");
assert.equal(await credits(a), 20);
assert.equal((await job(j1)).status, "awaiting");
assert.equal((await job(j1)).error, "storyboard_failed");
await decide(a, j1, "r2", "approve");
const c4 = await claim();
await finish(c4.run, "done", { plan: { titles: ["v2"], shots: [1] } });
assert.equal((await job(j1)).status, "done");
assert.equal(await credits(a), 15);

// 첫 실행 실패 → 10 환불. 시작 전 취소 → 10 환불
const j2 = await create(b);
await finish((await claim()).run, "failed", { error: "no_plan" });
assert.equal((await job(j2)).status, "failed");
assert.equal(await credits(b), 30);
const j3 = await create(b);
await as("authenticated", b, () => q("select cancel_job($1)", [j3]));
assert.equal(await credits(b), 30);

// 방향의 자료가 없어 멈춤 → 전액 환불하고 조사 기록은 남는다. 分镜 실패 때는 승인 화면을 덮어쓰지 않는다
const j7 = await create(b, "gta6", "第三章怎么健身");
await finish((await claim()).run, "failed", { error: "no_material", review: { research: { facts: 0, searches: ["gym"] } } });
assert.equal((await job(j7)).status, "failed");
assert.equal((await job(j7)).error, "no_material");
assert.deepEqual((await job(j7)).review.research.searches, ["gym"]);
assert.equal(await credits(b), 30);
await as("authenticated", a, () => q("select * from jobs")).then((rows) => assert.ok(rows.every((x) => x.id !== j7)));

// 검사를 통과하지 못한 원고를 放弃 하면 환불. 통과한 원고를 放弃 하면 환불 없음
const j4 = await create(b);
await finish((await claim()).run, "awaiting", { plan: {}, review: R("r4", false, false) });
await decide(b, j4, "r4", "stop");
assert.equal(await credits(b), 30);

// 검사를 통과하지 못한 원고도 사람이 批准 할 수 있다 (分镜 5 차감). 본인 것이 아니거나 예전 원고에 대한 답은 여전히 안 된다
const c = await newUser();
const j8 = await create(c);
await finish((await claim()).run, "awaiting", { plan: {}, review: R("r8", false, true), cost: 0 }); // cost 0: 아래 하루 상한 계산에 끼지 않게
await fails(decide(a, j8, "r8", "approve"), "not_found");
await fails(decide(c, j8, "old", "approve"), "stale_review");
await decide(c, j8, "r8", "approve");
assert.equal(await credits(c), 15);
await fails(decide(c, j8, "r8", "approve"), "stale_review"); // 두 번 눌러도 한 번만
assert.equal(await credits(c), 15);
const c8 = await claim();
assert.equal(c8.decision.action, "approve");
await finish(c8.run, "failed", { error: "storyboard_failed", cost: 0 }); // 分镜 을 못 쓰면 5 만 돌려주고 다시 정하게 한다
assert.equal((await job(j8)).status, "awaiting");
assert.equal(await credits(c), 20);
await decide(c, j8, "r8", "approve");
await finish((await claim()).run, "done", { plan: { shots: [1] }, cost: 0 });
assert.equal((await job(j8)).status, "done");
assert.equal(await credits(c), 15);

// 작업 도중 Mac 이 꺼짐: 다음 claim 때 실패 처리 + 환불, 늦게 온 결과는 버린다
const j5 = await create(b);
const c5 = await claim();
await db.exec("update job_runs set heartbeat_at = now() - interval '10 minutes' where finished_at is null");
assert.equal(await claim(), null);
assert.equal((await job(j5)).error, "worker_lost");
assert.equal(await credits(b), 30);
assert.equal(await finish(c5.run, "awaiting", { plan: {}, review: R("x") }), false);

// 멈춤 스위치와 하루 상한 (지금까지 쓴 비용 0.6 × 끝낸 실행)
await db.exec("update app_settings set generation_stopped = true");
await fails(create(b), "generation_stopped");
await db.exec("update app_settings set generation_stopped = false");
const spent = Number((await q("select cost_today() as c"))[0].c);
assert.ok(spent > 3 && spent < 5, "spent " + spent);
await db.exec(`update app_settings set daily_cost_limit_usd = ${spent + 0.5}`);
await fails(create(b), "daily_limit"); // 예상 비용 0.8 을 더하면 넘는다
await db.exec(`update app_settings set daily_cost_limit_usd = ${spent + 1}`);
const j6 = await create(b);
await db.exec(`update app_settings set daily_cost_limit_usd = ${spent}`);
assert.equal(await claim(), null); // 상한에 닿으면 기다린다
assert.equal((await job(j6)).status, "queued");
await db.exec("update job_runs set started_at = now() - interval '1 day'");
assert.equal((await claim()).job_id, j6); // 다음 날 이어서

// 크레딧이 모자라면 작업도 생기지 않는다. 장부의 합 = 잔액
await db.exec(`update profiles set credits = 3 where id = '${a}'`);
await fails(create(a), "insufficient_credits");
assert.equal((await q("select count(*)::int as n from jobs where user_id=$1", [a]))[0].n, 1);
await db.exec(`update profiles set credits = 15 where id = '${a}'`);
for (const u of [a, b, c]) assert.equal((await q("select sum(delta)::int as s from credit_ledger where user_id=$1", [u]))[0].s, await credits(u));

console.log("002_jobs.sql + 003_research.sql + 006_manual_approve.sql: 모두 통과");
