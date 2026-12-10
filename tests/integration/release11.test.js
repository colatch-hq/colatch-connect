// Release 1.1 hardening against a real Postgres (DATABASE_URL):
// racing migrations, SQL ranking before the limit, rules-first search, AI daily caps, wide login throttles.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import { SCHEMA_VERSION, runMigrations } from "@/lib/net/db";

const base = process.env.DATABASE_URL;
const name = `r11_${Date.now()}`;
const url = base.replace(/\/[^/?]+(\?|$)/, `/${name}$1`);
const admin = new pg.Pool({ connectionString: base });

after(async () => {
  const { closeDb } = await import("@/lib/net/db");
  await closeDb();
  await admin.query(`DROP DATABASE IF EXISTS ${name}`).catch(() => {});
  await admin.end();
});

test("ten instances migrating a fresh database at once apply every migration exactly once", async () => {
  await admin.query(`CREATE DATABASE ${name}`);
  const pools = Array.from({ length: 10 }, () => new pg.Pool({ connectionString: url, max: 1 }));
  try {
    await Promise.all(pools.map(async (p) => { const c = await p.connect(); try { await runMigrations(c); } finally { c.release(); } }));
    const r = await pools[0].query("SELECT value FROM app_settings WHERE key='schema_version'");
    assert.equal(Number(r.rows[0].value), SCHEMA_VERSION);
    const cols = await pools[0].query("SELECT column_name FROM information_schema.columns WHERE table_name='ai_usage' AND column_name IN ('actor','request_id')");
    assert.equal(cols.rows.length, 2, "migration 8 applied");
  } finally { await Promise.all(pools.map((p) => p.end())); }
});

test("the best match is found even when 450 other creators match first by followers", async () => {
  process.env.DATABASE_URL = url;
  const { db, ensureSchema } = await import("@/lib/net/db");
  const { localInterpret, whereFor, scoreSql } = await import("@/lib/net/aisearch");
  await ensureSchema();
  // 450 big creators who only mention fitness in their bio, one small creator whose talent IS fitness.
  for (let i = 0; i < 450; i++) {
    await db.prepare("INSERT INTO creators (id, handle, name, followers, bio, status) VALUES (?, ?, ?, ?, ?, 'active')")
      .bind(`bio${i}`, `bio_${i}`, `Bio ${i}`, 1_000_000 - i, "sometimes posts fitness stuff").run();
  }
  await db.prepare("INSERT INTO creators (id, handle, name, followers, skills, status) VALUES ('star', 'gym_star', 'Gym Star', 20000, 'Fitness, Gym', 'active')").run();
  const f = localInterpret({ talent: "gym guys" });
  const w = whereFor(f), sc = scoreSql(f);
  const rows = (await db.prepare(`SELECT id FROM creators WHERE ${w.where.join(" AND ")} ORDER BY (${sc.expr}) DESC, followers DESC NULLS LAST, id ASC LIMIT 200`).bind(...w.args, ...sc.args).all()).results;
  assert.equal(rows[0].id, "star");
});

test("wildcards typed into a name are matched literally", async () => {
  const { db } = await import("@/lib/net/db");
  const { whereFor, emptyFilters } = await import("@/lib/net/aisearch");
  const f = { ...emptyFilters(), names: ["%"] };
  const w = whereFor(f);
  const r = await db.prepare(`SELECT COUNT(*) n FROM creators WHERE ${w.where.join(" AND ")}`).bind(...w.args).first();
  assert.equal(Number(r.n), 0, "'%' must not match every creator");
});

test("searches the rules understand never call Claude; an empty pool never calls Claude", async () => {
  const { interpret } = await import("@/lib/net/aisearch");
  const { db } = await import("@/lib/net/db");
  const before = Number((await db.prepare("SELECT COUNT(*) n FROM ai_usage").first()).n);
  const a = await interpret({ talent: "gym guys", city: "Bombay", followers: "50k to 2 lakh", language: "हिंदी" });
  assert.equal(a.mode, "rules");
  assert.deepEqual(a.filters.cities, ["Mumbai"]);
  assert.deepEqual(a.filters.languages, ["Hindi"]);
  assert.equal(a.filters.followersMin, 50000);
  assert.equal(a.filters.followersMax, 200000);
  const b = await interpret({ talent: "luxury watch reviewers" }, { pool: 0 });
  assert.equal(b.mode, "keyword");
  const after = Number((await db.prepare("SELECT COUNT(*) n FROM ai_usage").first()).n);
  assert.equal(after, before, "no Claude call was attempted");
});

test("the daily caps stop Claude calls before any request is sent", async () => {
  const { db } = await import("@/lib/net/db");
  const { overCap, caps, callClaude } = await import("@/lib/net/aikey");
  const { perUser } = caps();
  for (let i = 0; i < perUser; i++) await db.prepare("INSERT INTO ai_usage (feature, model, ok, ms, actor) VALUES ('creator_search','m',1,1,'u-cap')").run();
  assert.match(await overCap("u-cap"), /daily Claude limit/);
  assert.equal(await overCap("someone-else"), null);
  const realFetch = globalThis.fetch;
  let sent = 0;
  globalThis.fetch = async () => { sent++; throw new Error("should not be called"); };
  try {
    await assert.rejects(() => callClaude({ feature: "creator_search", system: "s", user: "u", key: "sk-ant-x", actor: "u-cap" }), /daily Claude limit/);
    assert.equal(sent, 0);
  } finally { globalThis.fetch = realFetch; }
});

test("Claude busy (529) is retried once inside the deadline; a bad key (401) is not retried", async () => {
  const { callClaude } = await import("@/lib/net/aikey");
  const realFetch = globalThis.fetch;
  const reply = (status, body, hdr = {}) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...hdr } });
  let n = 0;
  globalThis.fetch = async () => (++n === 1 ? reply(529, { error: { type: "overloaded_error" } }, { "retry-after": "0" }) : reply(200, { content: [{ type: "text", text: "{}" }], stop_reason: "end_turn", usage: { input_tokens: 1, output_tokens: 1 } }, { "request-id": "req_1" }));
  try {
    assert.equal(await callClaude({ feature: "t", system: "s", user: "u", key: "sk-ant-x", noCap: true, timeoutMs: 5000 }), "{}");
    assert.equal(n, 2);
    n = 0;
    globalThis.fetch = async () => { n++; return reply(401, { error: { type: "authentication_error" } }); };
    await assert.rejects(() => callClaude({ feature: "t", system: "s", user: "u", key: "sk-ant-x", noCap: true }), /401/);
    assert.equal(n, 1);
    n = 0;
    globalThis.fetch = async () => { n++; return reply(429, { error: { type: "rate_limit_error", error_code: "enforced_spend_limit_reached" } }); };
    await assert.rejects(() => callClaude({ feature: "t", system: "s", user: "u", key: "sk-ant-x", noCap: true }), /spend limit/);
    assert.equal(n, 1, "spend-limit 429 is never retried");
  } finally { globalThis.fetch = realFetch; }
});

test("structured output refused with a 400 falls back to one plain call", async () => {
  const { callClaude } = await import("@/lib/net/aikey");
  const realFetch = globalThis.fetch;
  const bodies = [];
  globalThis.fetch = async (_u, init) => {
    const b = JSON.parse(init.body); bodies.push(b);
    if (b.output_config) return new Response(JSON.stringify({ error: { type: "invalid_request_error", message: "output_config: Extra inputs are not permitted" } }), { status: 400 });
    return new Response(JSON.stringify({ content: [{ type: "text", text: '{"a":1}' }], stop_reason: "end_turn", usage: {} }), { status: 200 });
  };
  try {
    const out = await callClaude({ feature: "t", system: "s", user: "u", key: "sk-ant-x", model: "claude-haiku-5-5", noCap: true, schema: { type: "object" } });
    assert.equal(out, '{"a":1}');
    assert.equal(bodies.length, 2);
    assert.ok(bodies[0].output_config && bodies[0].thinking, "first try asks for structured output without thinking");
    assert.ok(!bodies[1].output_config, "second try is plain");
  } finally { globalThis.fetch = realFetch; }
});

test("one IP failing across many emails is blocked before any password is hashed", async () => {
  const { checkLoginAny } = await import("@/app/(net)/reset/_lib");
  const { THROTTLE_WIDE } = await import("@/lib/net/security");
  const { db } = await import("@/lib/net/db");
  // The test header stub has no IP, so every attempt shares ip:unknown.
  for (let i = 0; i < THROTTLE_WIDE.perIp; i++) await db.prepare("INSERT INTO login_attempts (key, ok) VALUES ('ip:unknown', 0)").run();
  const r = await checkLoginAny(`nobody${Date.now()}@t.test`, "whatever", []);
  assert.equal(r.res, "blocked");
  const long = await (async () => { await db.prepare("DELETE FROM login_attempts WHERE key='ip:unknown'").run(); return checkLoginAny("x@t.test", "a".repeat(300), []); })();
  assert.equal(long.res, "bad", "an over-long password is refused without hashing");
});
