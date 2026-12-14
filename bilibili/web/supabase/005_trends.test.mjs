// 005_trends.sql(매일 바뀌는 트렌드)을 로컬 PGlite 에서 확인한다. 네트워크·실제 DB 를 쓰지 않는다.
//   npm i --no-save @electric-sql/pglite && node supabase/005_trends.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const db = new PGlite();
await db.exec("create role anon; create role authenticated; create role service_role; grant usage on schema public to anon, authenticated, service_role;");
const sql = readFileSync(new URL("./005_trends.sql", import.meta.url), "utf8");
await db.exec(sql);
await db.exec(sql); // 다시 돌려도 안전

const as = async (role, text, params) => {
  await db.exec(`set role ${role}`);
  try {
    return (await db.query(text, params)).rows;
  } finally {
    await db.exec("reset role");
  }
};
const put = (day, data, role = "service_role") => as(role, "select put_trends($1::date, $2::jsonb)", [day, JSON.stringify(data)]);
const latest = async (role) => (await as(role, "select data from trend_snapshots order by day desc limit 1"))[0]?.data;
const fails = (p, text) => assert.rejects(p, (e) => e.message.includes(text), text);
const snap = (name) => ({ games: [{ id: name }], keywords: [] });

await put("2026-12-13", snap("old"));
await put("2026-12-14", snap("first"));
await put("2026-12-14", snap("second")); // 같은 날은 바꿔 쓴다
await put("2026-12-12", snap("late")); // 늦게 온 지난 날짜는 맨 위로 오지 않는다
for (const role of ["anon", "authenticated"]) assert.equal((await latest(role)).games[0].id, "second");
assert.equal((await db.query("select count(*)::int as n from trend_snapshots")).rows[0].n, 3);

// 화면이 깨질 모양은 받지 않는다
for (const bad of [{}, { games: [] }, { games: "x" }, { games: null }, []]) await fails(put("2026-12-11", bad), "violates check constraint");
await fails(put("2999-01-01", snap("x")), "bad_day");
await fails(put(null, snap("x")), "bad_day");

// 방문자는 읽기만 한다
for (const role of ["anon", "authenticated"]) {
  await fails(put("2026-12-14", snap("x"), role), "permission denied");
  for (const q of ["delete from trend_snapshots", "update trend_snapshots set data = data", `insert into trend_snapshots (day, data) values ('2026-12-01', '{"games":[1]}')`])
    await fails(as(role, q), "permission denied");
}
console.log("005_trends ok");
