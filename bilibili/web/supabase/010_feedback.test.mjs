// 010_feedback.sql(사이트 안 고객 의견)을 로컬 PGlite 에서 확인한다. 네트워크·실제 DB 를 쓰지 않는다.
//   npm i --no-save @electric-sql/pglite && node supabase/010_feedback.test.mjs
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
for (const f of ["./001_accounts.sql", "./002_jobs.sql", "./003_research.sql", "./004_films.sql", "./007_film_music.sql", "./010_feedback.sql", "./010_feedback.sql"])
  await db.exec(file(f)); // 010 은 다시 돌려도 안전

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
const jobOf = async (u, status = "done") =>
  (await q("insert into jobs (user_id, game_id, status, plan) values ($1,'gta6',$2,$3) returning id", [u, status, { titles: ["t"], shots: [{ no: 1 }] }]))[0].id;
const filmOf = async (u, job, status = "done") =>
  (await q("insert into films (job_id, user_id, voice, status) values ($1,$2,'m-young',$3) returning id", [job, u, status]))[0].id;
const send = (u, job, film, rating, use, comment = "") =>
  as("authenticated", u, () => q("select submit_feedback($1,$2,$3,$4,$5)", [job, film, rating, use, comment]));
const rows = async () => q("select user_id, job_id, film_id, rating, would_use, comment from feedback order by id");

const a = await newUser();
const b = await newUser();
const done = await jobOf(a);
const waiting = await jobOf(a, "awaiting");
const film = await filmOf(a, done);
const making = await filmOf(a, done, "running");
const other = await jobOf(b);

// 로그인하지 않은 사람, 표에 직접 쓰기는 막는다
await fails(as("anon", null, () => q("select submit_feedback($1,null,5,'as_is','')", [done])), "permission denied");
await fails(as("anon", null, () => q("select * from feedback")), "permission denied");
await fails(as("authenticated", a, () => q("insert into feedback (user_id, job_id, rating, would_use) values ($1,$2,5,'as_is')", [a, done])), "permission denied");
await fails(send(null, done, null, 5, "as_is"), "not_signed_in");

// 답이 정해진 범위 밖이면 막는다
await fails(send(a, done, null, 0, "as_is"), "bad_rating");
await fails(send(a, done, null, 6, "as_is"), "bad_rating");
await fails(send(a, done, null, null, "as_is"), "bad_rating");
await fails(send(a, done, null, 4, "maybe"), "bad_use");
await fails(send(a, done, null, 4, "as_is", "字".repeat(301)), "too_long");

// 남의 기획안, 아직 끝나지 않은 기획안, 남의 기획안에 붙인 내 영상 번호는 안 된다
await fails(send(a, other, null, 5, "as_is"), "not_found");
await fails(send(b, done, null, 5, "as_is"), "not_found");
await fails(send(a, waiting, null, 5, "as_is"), "not_found");
await fails(send(a, done, making, 5, "as_is"), "not_found");
await fails(send(a, other, film, 5, "as_is"), "not_found");
await fails(send(b, done, film, 5, "as_is"), "not_found");
assert.equal((await rows()).length, 0);

// 기획안 의견: 한 줄. 다시 내면 그 줄을 고친다 (앞뒤 공백은 지운다)
await send(a, done, null, 3, "edited", "  标题不错，开头太慢  ");
await send(a, done, null, 4, "edited", "  标题不错，开头太慢  ");
assert.deepEqual(await rows(), [{ user_id: a, job_id: done, film_id: null, rating: 4, would_use: "edited", comment: "标题不错，开头太慢" }]);

// 영상 의견은 따로 한 줄. 한 줄 의견은 비워도 된다
await send(a, done, film, 5, "as_is");
await send(a, done, film, 2, "no", null);
const all = await rows();
assert.equal(all.length, 2);
assert.deepEqual(all[1], { user_id: a, job_id: done, film_id: film, rating: 2, would_use: "no", comment: "" });

// 자기 답만 읽는다
assert.equal((await as("authenticated", a, () => q("select * from feedback"))).length, 2);
assert.equal((await as("authenticated", b, () => q("select * from feedback"))).length, 0);
await send(b, other, null, 5, "as_is");
assert.equal((await as("authenticated", b, () => q("select * from feedback"))).length, 1);
await fails(as("authenticated", a, () => q("update feedback set rating = 1")), "permission denied");

console.log("010_feedback.sql: 모두 통과");
