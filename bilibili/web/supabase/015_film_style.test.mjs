// 015_film_style.sql(成片 화면 스타일)을 로컬 PGlite 에서 확인한다. 네트워크·실제 DB 를 쓰지 않는다.
//   npm i --no-save @electric-sql/pglite && node supabase/015_film_style.test.mjs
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
                "011_manage_data", "012_internal_and_prices", "013_delete_account", "014_manage_admin"];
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
const credits = async (u) => (await q("select credits from profiles where id = $1", [u]))[0].credits;
const worker = (sql, params) => as("service_role", null, async () => (await q("select " + sql + " as r", params))[0].r);
const claim = () => worker("claim_film()");
const done = (c) => worker("finish_film($1,'done',$2,null,0.1)", [c.run, { path: `${c.user_id}/${c.film_id}/film.mp4`, poster: `${c.user_id}/${c.film_id}/poster.jpg` }]);
// 지금 사이트가 부르는 모양 (p_style 없음) 과 새 사이트가 부르는 모양
const makeOld = (u, j, voice = "m-young", music = "crypto") =>
  as("authenticated", u, async () => (await q("select create_film(p_job_id => $1, p_voice => $2, p_music => $3) as id", [j, voice, music]))[0].id);
const make = (u, j, style, voice = "m-young", music = "crypto") =>
  as("authenticated", u, async () => (await q("select create_film(p_job_id => $1, p_voice => $2, p_music => $3, p_style => $4) as id", [j, voice, music, style]))[0].id);
const PLAN = { titles: ["t"], shots: [{ no: 1 }] };
const jobOf = async (u) => (await q("insert into jobs (user_id, game_id, status, plan) values ($1,'gta6','done',$2) returning id", [u, PLAN]))[0].id;

// 015 전에 만든 영상: 스타일 칸이 생기면 霓虹 이 된다
const a = (await q("insert into auth.users (email) values ('alice@example.com') returning id"))[0].id;
await q("update profiles set credits = 100 where id = $1", [a]);
const j = await jobOf(a);
const before = await makeOld(a, j);

await db.exec(file("./015_film_style.sql"));
await db.exec(file("./015_film_style.sql")); // 다시 돌려도 안전
assert.equal((await q("select style from films where id = $1", [before]))[0].style, "neon");
assert.equal((await q("select count(*)::int as n from pg_proc where proname = 'create_film'"))[0].n, 1, "예전 create_film 은 지운다");
assert.equal((await q("select label_zh from pricing where kind = 'film_voice'"))[0].label_zh, "成片换声音、音乐或风格");

// 권한: 로그인한 사람만 만들고, 작업자만 가져간다
await fails(as("anon", null, () => q("select create_film($1, 'm-young', 'crypto', 'clean')", [j])), "permission denied");
await fails(as("authenticated", a, () => q("select claim_film()")), "permission denied");

// 작업자는 스타일을 받는다. 예전 모양으로 부르면 霓虹
let c = await claim();
assert.equal(c.film_id, before);
assert.equal(c.style, "neon");
assert.equal(await done(c), true);

// 정해진 스타일만. 실패한 요청은 크레딧을 건드리지 않는다
const left = await credits(a);
await fails(make(a, j, "rainbow"), "films_style_check");
assert.equal(await credits(a), left);

// 같은 목소리·음악·스타일은 막고, 스타일만 바꿔도 다시 만들 수 있다 (3 크레딧)
await fails(makeOld(a, j), "film_same_choice");
await fails(make(a, j, "neon"), "film_same_choice");
const pop = await make(a, j, "variety");
assert.equal(await credits(a), left - 3);
c = await claim();
assert.deepEqual([c.film_id, c.style, c.voice, c.music], [pop, "variety", "m-young", "crypto"]);
assert.equal(await done(c), true);
await fails(make(a, j, "variety"), "film_same_choice");

// 새 기획안의 첫 영상은 스타일을 골라도 10
const j2 = await jobOf(a);
const clean = await make(a, j2, "clean", "f-warm", "heroic");
assert.equal(await credits(a), left - 13);
assert.equal((await q("select style, credits from films where id = $1", [clean]))[0].style, "clean");

// 관리 페이지: 「任务」 목록과 CSV 에 스타일이 보이고, 읽기 전용 비밀번호도 계속 읽는다
await q("select set_manage_password('correct horse battery')");
await q("select set_manage_viewer_password('professor reads only')");
for (const pw of ["correct horse battery", "professor reads only"]) {
  const tk = (await anon("select manage_login($1) r", [pw])).token;
  const tasks = await anon("select manage_tasks($1) r", [tk]);
  assert.deepEqual(Object.fromEntries(tasks.films.map((f) => [f.id, f.style])), { [before]: "neon", [pop]: "variety", [clean]: "clean" }, pw);
  const rows = await anon("select manage_export($1, 'films') r", [tk]);
  assert.deepEqual(rows.map((r) => r.style).sort(), ["clean", "neon", "variety"], pw);
  assert.equal(Object.keys(rows[0]).indexOf("style"), Object.keys(rows[0]).indexOf("music") + 1, "CSV 에서 음악 다음 칸");
}
const defs = (await q("select pg_get_functiondef('manage_tasks(text)'::regprocedure) t, pg_get_functiondef('manage_export(text, text)'::regprocedure) e"))[0];
assert.equal(defs.t.split("'style'").length - 1, 1, "두 번 돌려도 한 번만 넣는다");
assert.equal(defs.e.split("as style").length - 1, 1, "두 번 돌려도 한 번만 넣는다");
assert.ok(defs.e.includes("public.manage_role(p_token)"), "014 가 고친 읽기 전용 권한을 그대로 둔다");

// 누가 007 을 다시 돌려도 015 를 다시 돌리면 돌아온다
await db.exec(file("./007_film_music.sql"));
await db.exec(file("./015_film_style.sql"));
assert.equal((await q("select count(*)::int as n from pg_proc where proname = 'create_film'"))[0].n, 1);
await as("authenticated", a, () => q("select cancel_film($1)", [clean]));
const again = await make(a, j2, "variety");
c = await claim();
assert.deepEqual([c.film_id, c.style], [again, "variety"]);

console.log("015_film_style.sql: 모두 통과");
