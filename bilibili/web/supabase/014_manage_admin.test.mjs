// 014_manage_admin.sql(읽기 전용 비밀번호·「用户」「任务」·긴급 정지)을 로컬 PGlite 에서 확인한다. 네트워크·실제 DB 를 쓰지 않는다.
//   npm i --no-save @electric-sql/pglite && node supabase/014_manage_admin.test.mjs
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
const BEFORE = ["001_accounts", "002_jobs", "003_research", "004_films", "007_film_music", "008_site_texts", "009_membership", "010_feedback", "011_manage_data", "012_internal_and_prices", "013_delete_account"];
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
const user = async (email, min) => {
  const id = (await q("insert into auth.users (email) values ($1) returning id", [email]))[0].id;
  await q("update profiles set created_at = $2 where id = $1", [id, new Date(Date.UTC(2026, 11, 14, 2, min)).toISOString()]);
  return id;
};
const PLAN = { titles: ["t"], shots: [{ no: 1 }] };
const job = async (u, status, extra = {}) =>
  (await q("insert into jobs (user_id, game_id, status, plan, plan_credits, storyboard_credits, decision, progress) values ($1,'gta6',$2,$3,$4,$5,$6,$7) returning id",
    [u, status, PLAN, extra.plan ?? 10, extra.board ?? 0, extra.decision ?? null, JSON.stringify(extra.progress ?? [])]))[0].id;
const film = async (u, j, status, credits = 10) =>
  (await q("insert into films (job_id, user_id, voice, status, credits, progress) values ($1,$2,'m-young',$3,$4,'{\"stage\":\"voice\"}') returning id", [j, u, status, credits]))[0].id;
const credits = async (u) => (await q("select credits from profiles where id = $1", [u]))[0].credits;

// 가입 순서: a(U001) → t(U002, .test) → b(U003)
const a = await user("alice@example.com", 0);
const t = await user("someone@demo.test", 1);
const b = await user("bob@example.com", 2);

await db.exec(file("./014_manage_admin.sql"));
await db.exec(file("./014_manage_admin.sql")); // 다시 돌려도 안전

// ── 비밀번호 두 개 ──
await fails(q("select set_manage_viewer_password('professor pw 1')"), "manage_not_set");
await q("select set_manage_password('correct horse battery')");
await fails(q("select set_manage_viewer_password('short')"), "password_too_short");
await fails(q("select set_manage_viewer_password('correct horse battery')"), "same_as_admin");
await q("select set_manage_viewer_password('professor reads only')");
await fails(as("anon", null, () => q("select set_manage_viewer_password('x123456789')")), "permission denied");

const login = (pw) => anon("select manage_login($1) r", [pw]);
const admin = await login("correct horse battery");
const viewer = await login("professor reads only");
assert.equal(admin.role, "admin");
assert.equal(viewer.role, "viewer");
assert.equal((await login("nope")).error, "wrong_password");
assert.equal(await anon("select manage_role($1) r", [admin.token]), "admin");
assert.equal(await anon("select manage_role($1) r", [viewer.token]), "viewer");
await fails(as("anon", null, () => q("select manage_role('nope')")), "manage_signed_out");

// ── 표를 받는 함수는 모두 「읽기」 또는 「고치기」 로 나뉘어 있어야 한다 (새 함수를 모르고 열어 두지 않게) ──
const READ = ["manage_adjustments", "manage_export", "manage_logout", "manage_role", "manage_settings", "manage_stats", "manage_tasks", "manage_texts", "manage_users"];
const WRITE = ["discard_text_drafts", "manage_adjust_credits", "manage_set_daily_limit", "manage_set_stopped", "manage_stop_task", "publish_texts", "reset_text_draft", "restore_text_release", "save_text_draft"];
const withToken = (await q("select distinct p.proname n from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public' and 'p_token' = any(p.proargnames) and p.proname <> 'manage_check' order by 1")).map((r) => r.n);
assert.deepEqual(withToken, [...READ, ...WRITE].sort());

// 읽기 전용: 읽기는 되고, 고치기는 하나도 안 된다
for (const sql of ["select manage_texts($1) r", "select manage_stats($1) r", "select manage_stats($1, true) r", "select manage_export($1, 'jobs') r",
                   "select manage_users($1) r", "select manage_tasks($1) r", "select manage_settings($1) r", "select manage_adjustments($1) r"])
  assert.ok(await anon(sql, [viewer.token]), sql);
const someJob = await job(b, "queued");
for (const [sql, args] of [
  ["select save_text_draft($1, 'bili.home.hero', '가', '나')", []],
  ["select reset_text_draft($1, 'bili.home.hero')", []],
  ["select discard_text_drafts($1)", []],
  ["select publish_texts($1, 'x')", []],
  ["select restore_text_release($1, 1)", []],
  ["select manage_adjust_credits($1, $2, 5, 'x')", [a]],
  ["select manage_stop_task($1, 'job', $2)", [someJob]],
  ["select manage_set_stopped($1, true)", []],
  ["select manage_set_daily_limit($1, 9)", []],
])
  await fails(as("anon", null, () => q(sql, [viewer.token, ...args])), "manage_read_only");
assert.equal((await q("select status from jobs where id = $1", [someJob]))[0].status, "queued", "읽기 전용 표로는 아무것도 바뀌지 않는다");
// 관리 표로는 글 고치기가 그대로 된다
await anon("select save_text_draft($1, 'bili.home.hero', '가', '나') r", [admin.token]);

// 읽기 전용 비밀번호를 다시 정하면 그 사람들만 로그아웃
await q("select set_manage_viewer_password('professor second pw')");
await fails(as("anon", null, () => q("select manage_role($1)", [viewer.token])), "manage_signed_out");
assert.equal(await anon("select manage_role($1) r", [admin.token]), "admin");
const viewer2 = await login("professor second pw");
await q("select set_manage_viewer_password(null)");
assert.equal((await login("professor second pw")).error, "wrong_password", "끄면 못 들어간다");
await fails(as("anon", null, () => q("select manage_role($1)", [viewer2.token])), "manage_signed_out");
const viewer3 = await (async () => { await q("select set_manage_viewer_password('professor reads only')"); return login("professor reads only"); })();

// ── 「用户」 ──
const users = await anon("select manage_users($1) r", [admin.token]);
assert.deepEqual(users.map((u) => [u.who, u.test, u.email]), [["U003", false, "bo***@example.com"], ["U002", true, "so***@demo.test"], ["U001", false, "al***@example.com"]]);
const seen = await anon("select manage_users($1) r", [viewer3.token]);
assert.ok(seen.every((u) => u.email === null), "읽기 전용에는 이메일을 아예 주지 않는다");
assert.ok(!JSON.stringify([users, seen]).match(/alice|someone@|bob@/), "이메일 전체가 나가면 안 된다");

// 크레딧 조정: 이유 필수, 범위, 잔액 밑으로는 못 뺀다, 탈퇴한 사람은 안 된다
const tk = admin.token;
await fails(as("anon", null, () => q("select manage_adjust_credits($1,$2,0,'x')", [tk, a])), "bad_delta");
await fails(as("anon", null, () => q("select manage_adjust_credits($1,$2,5000,'x')", [tk, a])), "bad_delta");
await fails(as("anon", null, () => q("select manage_adjust_credits($1,$2,5,'  ')", [tk, a])), "note_required");
await fails(as("anon", null, () => q("select manage_adjust_credits($1,$2,-999,'too much')", [tk, a])), "insufficient_credits");
const before = await credits(a);
assert.equal(await anon("select manage_adjust_credits($1,$2,20,'시험자 보상') r", [tk, a]), before + 20);
assert.deepEqual((await q("select delta, reason, note from credit_ledger where user_id = $1 order by id desc limit 1", [a]))[0], { delta: 20, reason: "admin", note: "시험자 보상" });
assert.deepEqual((await anon("select manage_adjustments($1) r", [viewer3.token])).map((x) => [x.who, x.delta, x.note]), [["U001", 20, "시험자 보상"]], "조정 기록은 이유와 함께 보인다");
await as("authenticated", t, () => q("select delete_my_account('注销')"));
await fails(as("anon", null, () => q("select manage_adjust_credits($1,$2,5,'x')", [tk, t])), "not_found");

// ── 「任务」 와 멈추기 ──
const queued = someJob;                                              // b 의 대기 중 기획안
const runJob = await job(a, "running", { progress: ["collect", "score"] });
const run = (await q("insert into job_runs (job_id, cost_usd) values ($1, 0.12) returning id", [runJob]))[0].id;
const board = await job(a, "queued", { board: 5, decision: { action: "approve" } }); // 批准 뒤 分镜 대기
const doneJob = await job(a, "done");
const runFilm = await film(a, doneJob, "running");
await q("insert into job_runs (film_id, cost_usd) values ($1, 0.05)", [runFilm]);
await q("update profiles set credits = 100 where id in ($1, $2)", [a, b]);

const tasks = await anon("select manage_tasks($1) r", [viewer3.token]);
const jr = tasks.jobs.find((x) => x.id === runJob);
assert.equal(jr.stage, "score");
assert.equal(jr.cost_usd, 0.12);
assert.ok(jr.beat_at);
assert.equal(tasks.films.find((x) => x.id === runFilm).stage, "voice");

const stop = (kind, id) => anon("select manage_stop_task($1,$2,$3) r", [tk, kind, id]);
await stop("job", queued);
assert.deepEqual((await q("select status, error, plan_credits from jobs where id = $1", [queued]))[0], { status: "failed", error: "admin_stopped", plan_credits: 0 });
assert.equal(await credits(b), 110, "대기 중이던 기획안 크레딧을 돌려준다");

await stop("job", runJob);
assert.equal((await q("select status from jobs where id = $1", [runJob]))[0].status, "failed");
assert.equal((await q("select error from job_runs where id = $1", [run]))[0].error, "admin_stopped");
assert.equal((await q("select finish_run($1, 'done', $2) r", [run, PLAN]))[0].r, false, "작업자가 뒤늦게 보내도 받지 않는다");
assert.equal((await q("select status from jobs where id = $1", [runJob]))[0].status, "failed");

await stop("job", board);
assert.deepEqual((await q("select status, storyboard_credits, plan_credits from jobs where id = $1", [board]))[0], { status: "awaiting", storyboard_credits: 0, plan_credits: 10 }, "分镜 만 멈추면 기획안은 남는다");

await stop("film", runFilm);
assert.deepEqual((await q("select status, error, credits from films where id = $1", [runFilm]))[0], { status: "failed", error: "admin_stopped", credits: 0 });
assert.equal(await credits(a), 100 + 10 + 5 + 10);

await fails(as("anon", null, () => q("select manage_stop_task($1,'job',$2)", [tk, doneJob])), "not_live");
await fails(as("anon", null, () => q("select manage_stop_task($1,'film',$2)", [tk, doneJob])), "not_found");
await fails(as("anon", null, () => q("select manage_stop_task($1,'other',$2)", [tk, doneJob])), "not_found");

// ── 긴급 정지·하루 상한 ──
let s = await anon("select manage_settings($1) r", [viewer3.token]);
assert.equal(s.stopped, false);
assert.equal(Number(s.limit_usd), 5);
await fails(as("anon", null, () => q("select manage_set_daily_limit($1, 0)", [tk])), "bad_limit");
await fails(as("anon", null, () => q("select manage_set_daily_limit($1, 500)", [tk])), "bad_limit");
await anon("select manage_set_daily_limit($1, 8.5) r", [tk]);
await anon("select manage_set_stopped($1, true) r", [tk]);
s = await anon("select manage_settings($1) r", [tk]);
assert.equal(s.stopped, true);
assert.equal(Number(s.limit_usd), 8.5);
await job(b, "queued");
assert.equal((await q("select claim_job() r"))[0].r, null, "정지 중에는 작업자가 새 일을 가져가지 않는다");
await fails(as("authenticated", b, () => q("select create_job('gta6', '')")), "generation_stopped");
await anon("select manage_set_stopped($1, false) r", [tk]);
assert.ok((await q("select claim_job() r"))[0].r, "다시 켜면 가져간다");

// 014 를 한 번 더 돌려도 읽기 전용은 계속 읽는다
await db.exec(file("./014_manage_admin.sql"));
assert.ok(await anon("select manage_stats($1) r", [viewer3.token]));
// 누가 011 을 다시 돌리면 읽기 전용은 막히는 쪽으로 (열리는 쪽이 아니라) 돌아간다
await db.exec(file("./011_manage_data.sql"));
await fails(as("anon", null, () => q("select manage_stats($1)", [viewer3.token])), "manage_read_only");

console.log("014_manage_admin.sql: 모두 통과");
