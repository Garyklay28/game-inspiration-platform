// 004_films.sql(자동 영상)과 007_film_music.sql(배경 음악)을 로컬 PGlite 에서 확인한다. 네트워크·실제 DB 를 쓰지 않는다.
//   npm i --no-save @electric-sql/pglite && node supabase/004_films.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const file = (n) => readFileSync(new URL(n, import.meta.url), "utf8");
const db = new PGlite();
// Supabase 가 미리 만들어 두는 것들 (역할, auth, storage)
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
  grant select, insert, update, delete on storage.objects to anon, authenticated;
`);
for (const f of ["./001_accounts.sql", "./002_jobs.sql", "./003_research.sql", "./004_films.sql", "./007_film_music.sql", "./004_films.sql", "./007_film_music.sql"])
  await db.exec(file(f)); // 다시 돌려도 안전 (004 를 다시 돌려도 007 이 예전 create_film 을 지운다)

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
const film = async (id) => (await q("select * from films where id=$1", [id]))[0];
const newUser = async () => (await q("insert into auth.users default values returning id"))[0].id;
const worker = (sql, params) => as("service_role", null, async () => (await q("select " + sql + " as r", params))[0].r);
const make = (u, job, voice = "m-young") => as("authenticated", u, async () => (await q("select create_film($1,$2) as id", [job, voice]))[0].id);
const makeWith = (u, job, voice, music) => as("authenticated", u, async () => (await q("select create_film(p_job_id => $1, p_voice => $2, p_music => $3) as id", [job, voice, music]))[0].id);
const finish = (run, outcome, result = null, error = null, cost = 0.4) => worker("finish_film($1,$2,$3,$4,$5)", [run, outcome, result, error, cost]);
const PLAN = { titles: ["t"], shots: [{ no: 1 }] };
const jobOf = async (u, status = "done", plan = PLAN) =>
  (await q("insert into jobs (user_id, game_id, status, plan) values ($1,'gta6',$2,$3) returning id", [u, status, plan]))[0].id;

const a = await newUser();
const b = await newUser();
const j = await jobOf(a);

// 만들 수 있는 조건: 내 작업, 분镜 까지 끝남, 정해진 목소리
await fails(make(null, j), "not_signed_in");
await fails(make(b, j), "not_found");
await fails(make(a, await jobOf(a, "awaiting")), "no_storyboard");
await fails(make(a, await jobOf(a, "done", { titles: ["t"] })), "no_storyboard");
await fails(make(a, j, "someone-else"), "films_voice_check");
await fails(makeWith(a, j, "m-young", "someone-elses-song"), "films_music_check");
assert.equal((await q("select count(*)::int as n from pg_proc where proname = 'create_film'"))[0].n, 1); // 예전 두 인자짜리는 없다
assert.equal(await credits(a), 30); // 실패한 요청은 크레딧을 건드리지 않는다

// 10 차감. 한 사람이 한 번에 하나만
const f1 = await make(a, j);
assert.equal(await credits(a), 20);
await fails(make(a, j, "f-warm"), "film_in_progress");

// 남의 것은 보이지도, 취소되지도 않는다. 브라우저 역할은 쓰기·작업자 함수를 못 쓴다
assert.equal((await as("authenticated", b, () => q("select id from films"))).length, 0);
assert.equal((await as("authenticated", a, () => q("select id from films"))).length, 1);
await fails(as("authenticated", b, () => q("select cancel_film($1)", [f1])), "not_found");
await fails(as("authenticated", a, () => q("update films set status='done'")), "permission denied");
for (const f of ["claim_film()", "expired_films()", "cost_expected()", `fail_film('${f1}','x')`, `film_files_deleted('${f1}')`, "film_beat(1,'{}',0)", "finish_film(1,'done')"])
  await fails(as("authenticated", a, () => q("select " + f)), "permission denied");
await fails(as("anon", null, () => q("select * from films")), "permission denied");

// 시작 전 취소 → 전액 환불
await as("authenticated", a, () => q("select cancel_film($1)", [f1]));
assert.equal((await film(f1)).status, "cancelled");
assert.equal(await credits(a), 30);

// 작업자: 가져가기 → 신호 → 완성. 기획안 작업자와 서로의 일을 가져가지 않는다
const f2 = await make(a, j);
assert.equal(await worker("claim_job()"), null);
const c2 = await worker("claim_film()");
assert.equal(c2.film_id, f2);
assert.deepEqual([c2.job_id, c2.user_id, c2.voice, c2.music, c2.game_id, c2.plan.shots.length], [j, a, "m-young", "crypto", "gta6", 1]); // 음악을 안 고르면 Crypto
assert.equal(await worker("claim_film()"), null);
await fails(as("authenticated", a, () => q("select cancel_film($1)", [f2])), "already_started");
assert.equal(await worker("film_beat($1,$2,$3)", [c2.run, { stage: "voice", done: 3, total: 9 }, 0.3]), true);
assert.deepEqual((await film(f2)).progress, { stage: "voice", done: 3, total: 9 });
assert.equal(await finish(c2.run, "done", { path: `${a}/${f2}/film.mp4`, poster: `${a}/${f2}/poster.jpg` }), true);
assert.equal(await finish(c2.run, "failed"), false); // 끝난 실행은 다시 못 끝낸다
const done = await film(f2);
assert.equal(done.status, "done");
assert.equal(Math.round((done.expires_at - done.finished_at) / 86400000), 7);
assert.equal(await credits(a), 20);

// 같은 목소리·같은 음악은 막고, 하나라도 다르면 3 크레딧
await fails(make(a, j), "film_same_choice");
await fails(makeWith(a, j, "m-young", "crypto"), "film_same_choice");
const fm = await makeWith(a, j, "m-young", "heroic");
assert.equal(await credits(a), 17);
const cm = await worker("claim_film()");
assert.equal(cm.film_id, fm);
assert.equal(cm.music, "heroic");
assert.equal(await finish(cm.run, "failed", null, "x"), true); // 환불하고 아래 시험을 이어 간다
assert.equal(await credits(a), 20);
const f3 = await make(a, j, "f-warm");
assert.equal(await credits(a), 17);

// 실패 → 낸 만큼만 환불. 다시 만들 수 있다
const c3 = await worker("claim_film()");
assert.equal(await finish(c3.run, "failed", null, "no_pictures"), true);
assert.equal((await film(f3)).error, "no_pictures");
assert.equal(await credits(a), 20);

// 도중에 Mac 이 꺼짐: 다음 claim_film 때 환불하고, 늦게 온 결과는 버린다. claim_job 은 영상 실행을 건드리지 않는다
const f4 = await make(a, j, "f-warm");
const c4 = await worker("claim_film()");
await db.exec("update job_runs set heartbeat_at = now() - interval '10 minutes' where finished_at is null");
await worker("claim_job()");
assert.equal((await film(f4)).status, "running");
assert.equal(await worker("claim_film()"), null);
assert.equal((await film(f4)).error, "worker_lost");
assert.equal(await credits(a), 20);
assert.equal(await finish(c4.run, "done", {}), false);

// 파일은 자기 폴더만 보인다. 브라우저에서 올리거나 지울 수 없다
await q("insert into storage.objects (bucket_id, name) values ('films',$1),('films',$2),('other',$1)", [`${a}/${f2}/film.mp4`, `${b}/x/film.mp4`]);
assert.deepEqual((await as("authenticated", a, () => q("select bucket_id, name from storage.objects"))).map((x) => x.bucket_id + x.name), [`films${a}/${f2}/film.mp4`]);
assert.equal((await as("anon", null, () => q("select name from storage.objects"))).length, 0);
await fails(as("authenticated", a, () => q("insert into storage.objects (bucket_id, name) values ('films',$1)", [`${a}/x.mp4`])), "row-level security");
assert.equal((await as("authenticated", a, () => q("delete from storage.objects returning id"))).length, 0);

// 보관 기간이 지나면 지울 목록에 나오고, 지운 뒤에는 나오지 않는다. 같은 목소리로 다시 만들 수 있다
assert.deepEqual(await worker("expired_films()"), []);
await worker("film_files_deleted($1)", [f2]);
assert.equal((await film(f2)).files_deleted_at, null); // 아직 기간이 남은 것은 지운 것으로 표시되지 않는다
await db.exec(`update films set expires_at = now() - interval '1 hour' where id = '${f2}'`);
assert.equal((await worker("expired_films()"))[0].path, `${a}/${f2}/film.mp4`);
await worker("film_files_deleted($1)", [f2]);
assert.deepEqual(await worker("expired_films()"), []);
await as("authenticated", a, () => q("select cancel_film($1)", [f2])).then(() => assert.fail(), (e) => assert.ok(e.message.includes("already_started")));

// 하루 상한은 기획안과 영상이 함께 쓴다
const spent = Number((await q("select cost_today() as c"))[0].c);
await db.exec(`update app_settings set daily_cost_limit_usd = ${spent + 0.9}`);
const f5 = await make(a, j); // 0.5 → 남은 자리 0.4
await fails(as("authenticated", b, () => q("select create_job('gta6')")), "daily_limit");
await fails(make(b, await jobOf(b)), "daily_limit");
await db.exec(`update app_settings set daily_cost_limit_usd = ${spent}`);
assert.equal(await worker("claim_film()"), null);
assert.equal((await film(f5)).status, "queued");
await db.exec("update app_settings set daily_cost_limit_usd = 5, generation_stopped = true");
await fails(make(b, await jobOf(b)), "generation_stopped");
assert.equal(await worker("claim_film()"), null);
await db.exec("update app_settings set generation_stopped = false");
assert.equal((await worker("claim_film()")).film_id, f5);

// 크레딧이 모자라면 영상도 생기지 않는다. 장부의 합 = 잔액
await db.exec(`update profiles set credits = 2 where id = '${b}'`);
const n = (await q("select count(*)::int as n from films"))[0].n;
await fails(make(b, await jobOf(b)), "insufficient_credits");
assert.equal((await q("select count(*)::int as n from films"))[0].n, n);
await db.exec(`update profiles set credits = 30 where id = '${b}'`);
for (const u of [a, b]) assert.equal((await q("select sum(delta)::int as s from credit_ledger where user_id=$1", [u]))[0].s, await credits(u));

console.log("004_films.sql + 007_film_music.sql: 모두 통과");
