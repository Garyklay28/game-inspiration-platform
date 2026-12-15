// 008_site_texts.sql(관리 페이지의 글 고치기)을 로컬 PGlite 에서 확인한다. 네트워크·실제 DB 를 쓰지 않는다.
//   npm i --no-save @electric-sql/pglite && node supabase/008_site_texts.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

const file = (n) => readFileSync(new URL(n, import.meta.url), "utf8");
const db = new PGlite({ extensions: { pgcrypto } });
await db.exec(`
  create role anon; create role authenticated; create role service_role;
  create schema extensions; grant usage on schema extensions to anon, authenticated, service_role;
  grant usage on schema public to anon, authenticated, service_role;
`);
await db.exec(file("./008_site_texts.sql"));
await db.exec(file("./008_site_texts.sql")); // 다시 돌려도 안전

const q = async (sql, params) => (await db.query(sql, params)).rows;
const as = async (role, fn) => {
  await db.exec(`set role ${role};`);
  try {
    return await fn();
  } finally {
    await db.exec("reset role;");
  }
};
const fails = async (fn, code) => {
  await assert.rejects(fn, (e) => (assert.match(e.message, new RegExp(code)), true));
};
const login = async (pw) => (await as("anon", () => q("select public.manage_login($1) r", [pw])))[0].r;
const call = (sql, params) => as("anon", () => q(sql, params));

// 1. 비밀번호를 정하기 전에는 아무도 못 들어가고, 손님은 비밀번호를 정할 수 없다
assert.deepEqual(await login("whatever-password"), { error: "manage_not_set" });
await fails(() => as("anon", () => q("select public.set_manage_password('aaaaaaaaaaaa')")), "permission denied");
await fails(() => q("select public.set_manage_password('short')"), "password_too_short");
await q("select public.set_manage_password('correct horse battery')");
assert.match((await q("select hash from public.manage_secret"))[0].hash, /^\$2a\$10\$/); // 글자 그대로 두지 않는다

// 2. 표를 직접 읽거나 쓰지 못한다
for (const t of ["manage_secret", "manage_sessions", "text_drafts", "text_releases"])
  await fails(() => as("anon", () => q(`select * from public.${t}`)), "permission denied");
await fails(() => as("authenticated", () => q("insert into public.text_drafts values ('bili.x', 'a', 'b')")), "permission denied");

// 3. 틀린 비밀번호, 맞는 비밀번호
assert.deepEqual(await login("wrong password!"), { error: "wrong_password" });
const tok = (await login("correct horse battery")).token;
assert.match(tok, /^[0-9a-f]{64}$/);
assert.equal((await q("select token_hash from public.manage_sessions"))[0].token_hash.length, 64);
assert.notEqual((await q("select token_hash from public.manage_sessions"))[0].token_hash, tok); // 표도 해시만

// 4. 표 없이, 가짜 표로는 아무것도 못 한다
for (const bad of [null, "", "0".repeat(64)]) {
  await fails(() => call("select public.manage_texts($1)", [bad]), "manage_signed_out");
  await fails(() => call("select public.save_text_draft($1, 'bili.home.hero', 'a', 'b')", [bad]), "manage_signed_out");
  await fails(() => call("select public.publish_texts($1)", [bad]), "manage_signed_out");
}

// 5. 초안 → 발표 → 사이트에 보이는 글
const texts = async () => (await call("select public.manage_texts($1) r", [tok]))[0].r;
assert.deepEqual(await texts(), { drafts: {}, live: {}, releases: [] });
await fails(() => call("select public.publish_texts($1)", [tok]), "no_change");
await call("select public.save_text_draft($1, 'bili.home.hero', $2, $3)", [tok, "  第一行\n第二行 ", "첫 줄\n둘째 줄"]);
await call("select public.save_text_draft($1, 'main.hero.copy', 'A', 'B')", [tok]);
await fails(() => call("select public.save_text_draft($1, 'main.x', ' ', 'B')", [tok]), "text_empty");
await fails(() => call("select public.save_text_draft($1, 'main.x', $2, 'B')", [tok, "가".repeat(1001)]), "text_too_long");
await fails(() => call("select public.save_text_draft($1, 'evil.key', 'A', 'B')", [tok]), "check constraint");
let t = await texts();
assert.deepEqual(t.drafts["bili.home.hero"], { zh: "第一行\n第二行", ko: "첫 줄\n둘째 줄" }); // 앞뒤 공백만 뗀다
assert.deepEqual(t.live, {}); // 발표 전에는 사이트에 안 보인다
assert.deepEqual((await call("select public.live_texts() r"))[0].r, {});

const r1 = (await call("select public.publish_texts($1, ' 第一次 ') r", [tok]))[0].r;
t = await texts();
assert.deepEqual(t.live, t.drafts);
assert.equal(t.releases[0].id, r1);
assert.equal(t.releases[0].note, "第一次");
assert.equal(t.releases[0].count, 2);
assert.deepEqual((await call("select public.live_texts() r"))[0].r["main.hero.copy"], { zh: "A", ko: "B" });
await fails(() => call("select public.publish_texts($1)", [tok]), "no_change"); // 같은 글을 또 발표하지 않는다

// 6. 원래 글로 돌리기, 발표하지 않은 고침 버리기
await call("select public.reset_text_draft($1, 'main.hero.copy')", [tok]);
await call("select public.save_text_draft($1, 'bili.home.hero', 'X', 'Y')", [tok]);
t = await texts();
assert.equal(t.drafts["main.hero.copy"], undefined);
assert.equal(t.live["main.hero.copy"].zh, "A"); // 발표 전이므로 사이트는 그대로
await call("select public.discard_text_drafts($1)", [tok]);
assert.deepEqual((await texts()).drafts, t.live);

// 7. 두 번째 발표 → 첫 번째로 되돌리기 (기록은 지우지 않는다)
await call("select public.reset_text_draft($1, 'main.hero.copy')", [tok]);
const r2 = (await call("select public.publish_texts($1) r", [tok]))[0].r;
assert.equal((await call("select public.live_texts() r"))[0].r["main.hero.copy"], undefined);
const r3 = (await call("select public.restore_text_release($1, $2) r", [tok, r1]))[0].r;
t = await texts();
assert.deepEqual(t.releases.map((r) => r.id), [r3, r2, r1]);
assert.equal(t.releases[0].restored_from, r1);
assert.equal(t.live["main.hero.copy"].zh, "A");
assert.deepEqual(t.drafts, t.live);
await fails(() => call("select public.restore_text_release($1, $2)", [tok, r3]), "no_change");
await fails(() => call("select public.restore_text_release($1, 999)", [tok]), "not_found");

// 8. 로그아웃하면 그 표는 끝. 비밀번호를 다시 정하면 모든 표가 끝난다
const tok2 = (await login("correct horse battery")).token;
await call("select public.manage_logout($1)", [tok]);
await fails(() => call("select public.manage_texts($1)", [tok]), "manage_signed_out");
assert.ok((await call("select public.manage_texts($1) r", [tok2]))[0].r.live);
await q("select public.set_manage_password('another long password')");
await fails(() => call("select public.manage_texts($1)", [tok2]), "manage_signed_out");

// 9. 만료된 표는 못 쓴다
const tok3 = (await login("another long password")).token;
await q("update public.manage_sessions set expires_at = now() - interval '1 second'");
await fails(() => call("select public.manage_texts($1)", [tok3]), "manage_signed_out");

// 10. 15분 동안 10번 틀리면 맞는 비밀번호로도 잠시 못 들어간다
for (let i = 0; i < 10; i++) assert.equal((await login("nope nope nope")).error, "wrong_password");
assert.deepEqual(await login("another long password"), { error: "manage_locked" });
await q("update public.manage_fails set at = now() - interval '16 minutes'");
assert.ok((await login("another long password")).token);

// 11. 관리 페이지의 "main." 원래 글이 메인 사이트(web/js/i18n.js)와 같은지 (메인 사이트 글을 고치면 texts.ts 도 맞춘다)
{
  const { TEXTS, known } = await import("../src/lib/texts.ts");
  const vm = await import("node:vm");
  const win = {};
  vm.runInNewContext(readFileSync(new URL("../../../web/js/i18n.js", import.meta.url), "utf8"), { window: win });
  const I = win.CUTSCENE_I18N;
  const mine = Object.keys(TEXTS).filter((k) => k.startsWith("main.")).map((k) => k.slice(5));
  assert.deepEqual(mine.sort(), Object.keys(I.zh).sort());
  for (const k of mine)
    for (const l of ["zh", "ko"]) assert.equal(TEXTS["main." + k][l], I[l][k].replace(/<br>/g, "\n"), `main.${k} ${l}`);
  for (const [k, e] of Object.entries(TEXTS)) {
    assert.match(k, /^(main|bili)\.[a-z0-9_.]+$/); // DB 의 키 규칙과 같게
    assert.ok(e.zh && e.ko && e.label.zh && e.label.ko, k);
  }
  // DB 에서 온 값은 코드에 있는 키만, 빈 글은 버린다
  assert.deepEqual(known({ "main.soon": { zh: "a", ko: "b" }, "main.gone": { zh: "a", ko: "b" }, "main.faq.q1": { zh: "", ko: "b" }, x: null }),
    { "main.soon": { zh: "a", ko: "b" } });
}

console.log("008_site_texts.sql + texts.ts: 모두 통과");
