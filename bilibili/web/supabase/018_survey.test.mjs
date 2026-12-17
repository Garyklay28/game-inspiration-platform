// 018_survey.sql(사용자 설문)을 로컬 PGlite 에서 확인한다. 네트워크·실제 DB 를 쓰지 않는다.
//   npm i --no-save @electric-sql/pglite && node supabase/018_survey.test.mjs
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
                "011_manage_data", "012_internal_and_prices", "013_delete_account", "014_manage_admin", "015_film_style", "016_membership_upgrade", "017_support"];
for (const f of BEFORE) await db.exec(file(`./${f}.sql`));
await db.exec(file("./018_survey.sql"));
await db.exec(file("./018_survey.sql")); // 다시 돌려도 안전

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
const SUBMIT = "submit_survey($1, $2, $3, $4::jsonb, $5, $6, $7, $8)";
const args = (o = {}) => [o.lang ?? "zh", o.exp ?? "sometimes", o.game ?? "GTA6", JSON.stringify(o.scores ?? { trends: 4, plan: 5, film: 3 }), o.nps ?? null,
                          o.good ?? "", o.bad ?? "", o.wish ?? ""];
const send = (uid, o) => as(uid ? "authenticated" : "anon", uid, async () => (await q(`select ${SUBMIT} as r`, args(o)))[0].r);

// 로그인 없이 낼 수 있다. 점수는 아는 문항·1~5 정수만, 3개 이상
const first = Number(await send(null, { scores: { trends: 4, plan: 5, film: 3, hack: 5, price: 9, ease: 2.5, speed: "4" }, nps: 9, good: "  趋势页很直观  " }));
let row = (await q("select * from survey_responses where id = $1", [first]))[0];
assert.equal(row.user_id, null);
assert.deepEqual(row.scores, { trends: 4, plan: 5, film: 3 }, "모르는 문항·범위 밖·소수·글자는 버린다");
assert.equal(row.good, "趋势页很直观");
assert.equal(row.lang, "zh");
await fails(send(null, { scores: { trends: 4, plan: 5 } }), "too_few");
await fails(send(null, { scores: { trends: 4, plan: 5, hack: 1 } }), "too_few");
await fails(send(null, { nps: 11 }), "bad_nps");
await fails(send(null, { good: "x".repeat(2001) }), "too_long");
await fails(send(null, { game: "x".repeat(81) }), "too_long");
// 모르는 언어·경험 값은 기본값으로
const odd = Number(await send(null, { lang: "en", exp: "always" }));
row = (await q("select lang, experience from survey_responses where id = $1", [odd]))[0];
assert.deepEqual(row, { lang: "zh", experience: "" });

// 표를 직접 읽거나 쓰지 못한다
await fails(as("anon", null, () => q("select * from survey_responses")), "permission denied");
await fails(as("authenticated", null, () => q("insert into survey_responses (scores) values ('{}')")), "permission denied");

// 로그인했으면 계정 번호를 남긴다. 24시간에 3번까지
const a = await user("alice@example.com");
const t = await user("tester@cutscene.test");
const mine = Number(await send(a, { lang: "ko", exp: "regular", scores: { trends: 5, plan: 4, storyboard: 4, film: 2, ease: 5, speed: 3, price: 2 }, nps: 6, bad: "영상이 너무 짧다" }));
assert.equal((await q("select user_id from survey_responses where id = $1", [mine]))[0].user_id, a);
await send(a, { nps: 10 });
await send(a, { nps: 8 });
await fails(send(a, {}), "too_many");
await db.query("update survey_responses set created_at = now() - interval '25 hours' where user_id = $1", [a]);
await send(a, { nps: 7, wish: "希望能选视频长度" });
await send(t, { nps: 0, bad: "测试账号的意见" });

// 로그인 없는 응답은 사이트 전체에서 1시간에 60개까지
const anonNow = Number((await q("select count(*)::int n from survey_responses where user_id is null"))[0].n);
await db.query(`insert into survey_responses (scores, created_at) select '{"trends":3,"plan":3,"film":3}', now() from generate_series(1, ${60 - anonNow})`);
await fails(send(null, {}), "too_many");
await db.query("update survey_responses set created_at = now() - interval '2 hours' where user_id is null");
await send(null, { nps: 10 });
await db.query("delete from survey_responses where user_id is null and id not in ($1, $2) and good = '' and nps is distinct from 10", [first, odd]);

// 관리 페이지: 표가 있어야 하고, 읽기 전용 표도 볼 수 있다
await q("select set_manage_password('correct horse battery')");
await q("select set_manage_viewer_password('professor reads only')");
const login = (pw) => anon("select manage_login($1) r", [pw]);
const admin = (await login("correct horse battery")).token;
const viewer = (await login("professor reads only")).token;
await fails(as("anon", null, () => q("select manage_survey(null)")), "manage_signed_out");
await fails(as("anon", null, () => q("select manage_survey_export('nope')")), "manage_signed_out");

// 지금 남은 응답: 익명 3 (first 9점, odd, 마지막 10점) + alice 4 (6, 10, 8, 7) + 테스트 1 (0)
const s = await anon("select manage_survey($1) r", [viewer]);
assert.equal(s.n, 7, "테스트 계정 응답은 뺀다");
assert.equal(s.hidden, 1);
assert.equal(s.signed, 4);
assert.equal(s.anon, 3);
assert.equal(s.ko, 1);
// NPS: 응답 9, 10, 6, 10, 8, 7 → 추천(9~10) 3, 비추천(0~6) 1 → (3 − 1) / 6 = 33
assert.deepEqual(s.nps, { n: 6, pro: 3, det: 1, score: 33 });
const item = (id) => s.items.find((x) => x.id === id);
assert.deepEqual(s.items.map((x) => x.id), ["trends", "plan", "storyboard", "film", "ease", "speed", "price"]);
assert.equal(item("storyboard").n, 1);
assert.equal(Number(item("storyboard").avg), 4);
assert.equal(item("trends").n, 7);
assert.deepEqual(s.experience, { none: 0, sometimes: 5, regular: 1, blank: 1 });
assert.ok(s.said.every((x) => !x.test), "주관식 목록에도 테스트 응답은 없다");
assert.equal(s.said[0].wish, "希望能选视频长度");
assert.equal(s.said.find((x) => x.bad === "영상이 너무 짧다").who, "U001");
assert.equal(s.said.find((x) => x.good === "趋势页很直观").who, null, "익명은 번호가 없다");

const withTest = await anon("select manage_survey($1, true) r", [admin]);
assert.equal(withTest.n, 8);
assert.equal(withTest.hidden, 0);
assert.equal(withTest.nps.det, 2);

// CSV: 모든 응답, test 칸, 점수 칸, 이메일 없음
const csv = await anon("select manage_survey_export($1) r", [viewer]);
assert.equal(csv.length, 8);
const al = csv.find((x) => x.id === mine);
assert.equal(al.user, "U001");
assert.equal(al.test, 0);
assert.equal(al.storyboard, 4);
assert.equal(al.lang, "ko");
assert.equal(csv.find((x) => x.bad === "测试账号的意见").test, 1);
assert.equal(csv.find((x) => x.id === first).user, "");
assert.ok(!JSON.stringify(csv).includes("@"), "이메일은 넣지 않는다");

// 탈퇴해도 응답은 남는다 (번호로만)
await as("authenticated", a, () => q("select delete_my_account('탈퇴')"));
assert.equal((await anon("select manage_survey_export($1) r", [admin])).filter((x) => x.user === "U001").length, 4);

console.log("018_survey.sql: 모두 통과");
