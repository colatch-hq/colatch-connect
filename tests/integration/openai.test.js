// ChatGPT (OpenAI Responses API) as the AI behind Connect, with OpenAI faked at the fetch layer.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
const real = globalThis.fetch; let db, A, D, sent = [], reply; const KEY = "sk-proj-" + "t".repeat(60);
const J = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "x-request-id": "req_o" } });
const msg = (text, annotations = []) => ({ type: "message", content: [{ type: "output_text", text, annotations }] });
const ok = (...output) => ({ status: "completed", output: [{ type: "reasoning" }, ...output], usage: { input_tokens: 10, output_tokens: 5 } });
before(async () => {
  process.env.SETTINGS_ENCRYPTION_KEY = "test-secret-test-secret-test-secret-1234"; for (const k of ["META_ACCESS_TOKEN", "META_IG_USER_ID", "YOUTUBE_API_KEY", "OPENAI_API_KEY", "ANTHROPIC_API_KEY"]) delete process.env[k];
  const n = await import("@/lib/net/db"); db = n.db; await n.ensureSchema(); A = await import("@/lib/net/aikey"); D = await import("@/lib/net/discovery");
  await db.prepare("DELETE FROM discovery_runs").run(); await db.prepare("DELETE FROM ai_usage").run();
  globalThis.fetch = async (u, i) => { assert.equal(String(u), "https://api.openai.com/v1/responses"); assert.equal(i.headers.authorization, `Bearer ${KEY}`); const b = JSON.parse(i.body); sent.push(b); return reply(b); };
  await A.saveKey(KEY, "gpt-6.1-terra", "t");
});
after(async () => { globalThis.fetch = real; await A.removeKey(); const { closeDb } = await import("@/lib/net/db"); await closeDb(); });

test("a full Discover run on ChatGPT: cited creators are queued, blocked sites and uncited names are not", async () => {
  sent = []; const t = "Asha (@asha_cooks_t) cooks in Pune. Ravi (@ravi_leak_t) is in Delhi. Zed (@zed_t) too.";
  const cite = (s, url) => ({ type: "url_citation", start_index: 0, end_index: t.indexOf(s) + s.length, url, title: "Food list" });
  reply = (b) => J(b.tools ? ok({ type: "web_search_call", status: "completed", action: { type: "search", query: "q" } }, { type: "web_search_call", status: "completed", action: { type: "open_page" } }, msg(t, [cite("Pune.", "https://food.example.in/list?utm_source=openai"), cite("Delhi.", "https://www.instagram.com/ravi_leak_t/")]))
    : ok(msg(JSON.stringify({ candidates: [["asha_cooks_t", ["E1"]], ["ravi_leak_t", ["E2"]], ["zed_t", []]].map(([handle, evidence_ids]) => ({ platform: "instagram", handle, name: handle, city: null, niche: "Food", language: null, claimed_followers: null, evidence_ids })) }))));
  const r = await D.runDiscovery("food creators in Pune", "t-open"); assert.deepEqual([r.found, r.added, r.searches], [1, 1, 1]);
  const c = await db.prepare("SELECT * FROM creator_candidates WHERE handle='asha_cooks_t'").first(); assert.match(JSON.stringify(c.evidence), /food\.example\.in\/list(?!\?)/);
  const [a, b] = sent; assert.equal(a.model, "gpt-6.1-terra"); assert.equal(a.store, false); assert.equal(a.max_tool_calls, 5); assert.ok(a.tools[0].filters.blocked_domains.includes("instagram.com")); assert.equal(a.tools[0].user_location.country, "IN");
  assert.equal(b.text.format.strict, true); assert.match(b.input, /\[E1\]/); assert.ok(!b.input.includes("instagram.com"));
});
test("errors read plainly: no credit is not retried, busy is, a refusal and a cut-off answer are caught", async () => {
  const call = (o = {}) => A.callClaude({ feature: "t", system: "s", user: "u", noCap: true, ...o });
  sent = []; reply = () => J({ error: { code: "insufficient_quota", message: "You exceeded your current quota" } }, 429); await assert.rejects(call, /OpenAI account.*no credit/); assert.equal(sent.length, 1);
  sent = []; reply = () => J({ error: { code: "invalid_api_key" } }, 401); await assert.rejects(call, /refused \(401\)/);
  sent = []; reply = () => (sent.length === 1 ? J({}, 503) : J(ok(msg("hi")))); assert.equal(await call({ timeoutMs: 5000 }), "hi");
  sent = []; reply = (b) => (b.reasoning ? J({ error: { message: "unsupported" } }, 400) : J(ok(msg("{}")))); assert.equal(await call({ schema: { type: "object" } }), "{}"); assert.equal(sent.length, 2);
  sent = []; reply = () => J({ error: { message: "bad" } }, 400); await assert.rejects(call, /ChatGPT rejected/); assert.equal(sent.length, 2, "never loops");
  reply = () => J({ status: "completed", output: [{ type: "message", content: [{ type: "refusal", refusal: "no" }] }] }); await assert.rejects(call, /declined/);
  reply = () => J({ status: "incomplete", incomplete_details: { reason: "max_output_tokens" }, output: [] }); await assert.rejects(() => call({ schema: { type: "object" } }), /ran out of room/);
});
test("the key picks the provider, and a mismatched model is refused", async () => {
  sent = []; assert.match(await A.testKey(KEY, "claude-haiku-5-5"), /needs a Claude key/); assert.equal(sent.length, 0);
  reply = () => J(ok(msg("ok"))); assert.equal(await A.testKey(KEY, "gpt-6-luna"), null); assert.equal(sent[0].model, "gpt-6-luna");
  assert.equal(A.modelFor("sk-ant-x", "gpt-6-luna"), "claude-haiku-5-5"); assert.equal(A.modelFor(KEY, "claude-haiku-5-5"), "gpt-6.1-terra");
  assert.ok(D.blockedUrl("https://m.youtube.com/x") && !D.blockedUrl("https://notinstagram.com"));
});
