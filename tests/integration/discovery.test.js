// Discovery agent against a real Postgres, with Claude, YouTube and Meta faked at the fetch layer.
import { test, after, before } from "node:test";
import assert from "node:assert/strict";

const realFetch = globalThis.fetch;
let calls = [];
let researchReply, extractReply;

function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
}

/** Fake Anthropic + YouTube + Meta. */
function installFetch() {
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    calls.push(u);
    if (u.includes("api.anthropic.com/v1/messages")) {
      const b = JSON.parse(init.body);
      if (b.tools) return json(researchReply(b));
      return json(extractReply(b));
    }
    if (u.includes("googleapis.com/youtube/v3/channels")) {
      if (u.includes(encodeURIComponent("@fitwithrahul"))) {
        return json({ items: [{ id: "UC123", snippet: { title: "Fit With Rahul", country: "IN", description: "Fitness in Hindi" }, statistics: { subscriberCount: "152000", videoCount: "300" } }] });
      }
      return json({ items: [] });
    }
    if (u.includes("graph.facebook.com")) {
      if (decodeURIComponent(u).includes("business_discovery.username(mumbaifitpriya)")) {
        return json({ business_discovery: { username: "mumbaifitpriya", name: "Priya", biography: "Mumbai fitness", followers_count: 85000, follows_count: 300, media_count: 410, media: { data: [] } } });
      }
      return json({ error: { message: "Invalid user id" } }, 400);
    }
    throw new Error("unexpected fetch " + u);
  };
}

const SEARCH_CONTENT = [
  { type: "server_tool_use", id: "s1", name: "web_search", input: { query: "fitness creators Mumbai Hindi" } },
  { type: "web_search_tool_result", tool_use_id: "s1", content: [
    { type: "web_search_result", url: "https://news.example.in/mumbai-fitness-creators", title: "Mumbai fitness creators to watch", page_age: "March 2026" },
    { type: "web_search_result", url: "https://fitwithrahul.example.com/about", title: "About Rahul", page_age: null },
  ] },
  { type: "text", text: "Priya (@mumbaifitpriya) is a Mumbai fitness creator.", citations: [{ type: "web_search_result_location", url: "https://news.example.in/mumbai-fitness-creators", title: "Mumbai fitness creators to watch", cited_text: "Priya, known as @mumbaifitpriya on Instagram, trains clients in Andheri" }] },
  { type: "text", text: " Rahul runs the YouTube channel @fitwithrahul in Hindi.", citations: [{ type: "web_search_result_location", url: "https://fitwithrahul.example.com/about", title: "About Rahul", cited_text: "Subscribe to @fitwithrahul for Hindi workouts" }] },
];

const EXTRACTED = {
  candidates: [
    { platform: "instagram", handle: "@mumbaifitpriya", name: "Priya", city: "Mumbai", niche: "Fitness", language: "Hindi", claimed_followers: "90k", evidence_ids: ["E1"] },
    { platform: "youtube", handle: "@fitwithrahul", name: "Rahul", city: null, niche: "Fitness", language: "Hindi", claimed_followers: null, evidence_ids: ["E2"] },
    { platform: "instagram", handle: "made_up_person", name: "Ghost", city: "Pune", niche: "Fitness", language: null, claimed_followers: null, evidence_ids: ["E9"] },
    { platform: "instagram", handle: "bad handle!!", name: "Bad", city: null, niche: null, language: null, claimed_followers: null, evidence_ids: ["E1"] },
  ],
};

let db, D, admin;
before(async () => {
  ({ db } = await import("@/lib/net/db"));
  D = await import("@/lib/net/discovery");
  const { saveKey } = await import("@/lib/net/aikey");
  process.env.SETTINGS_ENCRYPTION_KEY = "test-secret-test-secret-test-secret-1234";
  process.env.YOUTUBE_API_KEY = "yt-test-key-123456";
  process.env.META_ACCESS_TOKEN = "meta-test";
  process.env.META_IG_USER_ID = "17841400000000000";
  const { ensureSchema } = await import("@/lib/net/db");
  await ensureSchema();
  await saveKey("sk-ant-test-0000000000000000000000000000000000000000", "claude-haiku-5-5", "t-admin");
  researchReply = () => ({ content: SEARCH_CONTENT, stop_reason: "end_turn", usage: { input_tokens: 100, output_tokens: 50 } });
  extractReply = () => ({ content: [{ type: "text", text: JSON.stringify(EXTRACTED) }], stop_reason: "end_turn", usage: {} });
  installFetch();
});
after(async () => { globalThis.fetch = realFetch; const { closeDb } = await import("@/lib/net/db"); await closeDb(); });

test("evidence comes only from what the search tool returned, with cited quotes", () => {
  const { evidence, searches, notes } = D.collectEvidence(SEARCH_CONTENT);
  assert.equal(searches, 1);
  assert.equal(evidence.length, 2);
  assert.equal(evidence[0].id, "E1");
  assert.match(evidence[0].quotes[0], /@mumbaifitpriya/);
  assert.match(notes, /\[E1\]/);
});

test("invented evidence ids and malformed handles are dropped", () => {
  const { evidence } = D.collectEvidence(SEARCH_CONTENT);
  const v = D.validateCandidates(EXTRACTED, evidence);
  assert.deepEqual(v.map((c) => `${c.platform}:${c.handle}`), ["instagram:mumbaifitpriya", "youtube:fitwithrahul"]);
  assert.equal(v[0].handle_in_sources, true);
});

test("a search error from the tool is reported, not hidden", () => {
  const r = D.collectEvidence([{ type: "web_search_tool_result", content: { type: "web_search_tool_result_error", error_code: "max_uses_exceeded" } }]);
  assert.deepEqual(r.errors, ["max_uses_exceeded"]);
  assert.equal(r.evidence.length, 0);
});

test("a run queues confirmed candidates and never writes to creators", async () => {
  calls = [];
  const before = Number((await db.prepare("SELECT COUNT(*) n FROM creators").first()).n);
  const r = await D.runDiscovery("fitness creators in Mumbai who speak Hindi", "t-admin");
  assert.equal(r.found, 2);
  assert.equal(r.added, 2);
  const rows = (await db.prepare("SELECT * FROM creator_candidates WHERE run_id = ? ORDER BY platform").bind(r.runId).all()).results;
  const ig = rows.find((x) => x.platform === "instagram"), yt = rows.find((x) => x.platform === "youtube");
  assert.equal(ig.confirm_status, "confirmed");
  assert.equal(ig.confirmed.followers, 85000);
  assert.equal(ig.claimed_followers, "90k");
  assert.equal(yt.confirm_status, "confirmed");
  assert.equal(yt.confirmed.subscribers, 152000);
  assert.equal(Number((await db.prepare("SELECT COUNT(*) n FROM creators").first()).n), before, "nothing added without approval");
  const research = calls.filter((u) => u.includes("anthropic"));
  assert.equal(research.length, 2, "one research call and one extraction call");
});

test("web search blocks the social platforms and is capped at 5 searches", async () => {
  let tools;
  const prev = researchReply;
  researchReply = (b) => { tools = b.tools; return { content: [], stop_reason: "end_turn", usage: {} }; };
  const r = await D.runDiscovery("travel vloggers from Kerala", "t-admin2");
  researchReply = prev;
  assert.equal(tools[0].max_uses, 5);
  for (const d of ["instagram.com", "youtube.com", "facebook.com", "tiktok.com"]) assert.ok(tools[0].blocked_domains.includes(d));
  assert.equal(r.added, 0);
  assert.match(r.note, /no usable sources/);
});

test("the same creators are not queued twice", async () => {
  const r = await D.runDiscovery("fitness creators in Mumbai again", "t-admin3");
  assert.equal(r.added, 0);
  assert.equal(r.skipped.already_queued, 2);
});

test("approving adds an unverified creator with confirmed numbers and evidence; web claims never become followers", async () => {
  const ig = await db.prepare("SELECT id FROM creator_candidates WHERE platform='instagram' AND handle='mumbaifitpriya'").first();
  const cid = await D.approveCandidate(ig.id, "t-admin", { city: "Mumbai", niche: "Fitness" });
  const c = await db.prepare("SELECT * FROM creators WHERE id = ?").bind(cid).first();
  assert.equal(c.handle, "mumbaifitpriya");
  assert.equal(c.followers, 85000, "from the Instagram API, not the 90k web claim");
  assert.equal(c.verified, 0);
  assert.equal(c.source, "discovery");
  assert.equal(c.metrics_source, "instagram_business_discovery");
  assert.match(c.notes, /not verified/);
  assert.ok(Array.isArray(c.evidence) && c.evidence[0].url.startsWith("https://news.example.in"));
  await assert.rejects(() => D.approveCandidate(ig.id, "t-admin"), /already reviewed/);

  const yt = await db.prepare("SELECT id FROM creator_candidates WHERE platform='youtube' AND handle='fitwithrahul'").first();
  const yid = await D.approveCandidate(yt.id, "t-admin");
  const y = await db.prepare("SELECT * FROM creators WHERE id = ?").bind(yid).first();
  assert.equal(y.handle, "yt:fitwithrahul");
  assert.equal(y.youtube_channel_id, "UC123");
  assert.equal(Number(y.youtube_subscribers), 152000);
  assert.equal(y.followers, null, "YouTube subscribers are never stored as Instagram followers");
  assert.equal(D.profileUrl(y.handle), "https://www.youtube.com/@fitwithrahul");
});

test("unconfirmed candidates get no follower number at all", async () => {
  await db.prepare("INSERT INTO creator_candidates (id, platform, handle, name, claimed_followers, evidence, confirm_status) VALUES ('cand-x','instagram','nohandleapi','X','2 lakh','[]','not_checked')").run();
  const id = await D.approveCandidate("cand-x", "t-admin");
  const c = await db.prepare("SELECT followers, tier, notes FROM creators WHERE id = ?").bind(id).first();
  assert.equal(c.followers, null);
  assert.equal(c.tier, null);
  assert.match(c.notes, /claimed 2 lakh followers \(not confirmed\)/);
});

test("a removal request deletes a discovered creator and blocks rediscovery, by handle and by YouTube channel id", async () => {
  const msg = await D.removeAndBlock("youtube", "@fitwithrahul", "creator request");
  assert.match(msg, /deleted/);
  assert.equal(await db.prepare("SELECT 1 FROM creators WHERE handle='yt:fitwithrahul'").first(), null);
  const prevExtract = extractReply;
  extractReply = () => ({ content: [{ type: "text", text: JSON.stringify({ candidates: [EXTRACTED.candidates[1]] }) }], stop_reason: "end_turn", usage: {} });
  const r = await D.runDiscovery("hindi fitness youtube", "t-admin4");
  extractReply = prevExtract;
  assert.equal(r.added, 0);
  assert.equal(r.skipped.removed, 1);
});

test("two runs started at the same moment: only one gets through", async () => {
  let release;
  const gate = new Promise((res) => { release = res; });
  const prev = researchReply;
  researchReply = () => ({ content: [], stop_reason: "end_turn", usage: {} });
  // Slow the first research call so both admissions overlap.
  const orig = globalThis.fetch;
  globalThis.fetch = async (u, i) => { if (String(u).includes("anthropic")) await gate; return orig(u, i); };
  const a = D.runDiscovery("beauty creators Delhi", "t-race1").then(() => "ok", (e) => e.message);
  const b = D.runDiscovery("beauty creators Delhi 2", "t-race2").then(() => "ok", (e) => e.message);
  await new Promise((r) => setTimeout(r, 300));
  release();
  const out = await Promise.all([a, b]);
  globalThis.fetch = orig;
  researchReply = prev;
  assert.equal(out.filter((x) => x === "ok").length, 1);
  assert.ok(out.some((x) => /Another search is running/.test(x)));
});

test("daily limits and the off switch stop runs before any Claude call", async () => {
  await D.setDiscoveryOff(true);
  await assert.rejects(() => D.runDiscovery("anything at all", "t-admin"), /switched off/);
  await D.setDiscoveryOff(false);
  for (let i = 0; i < 5; i++) await db.prepare("INSERT INTO discovery_runs (id, brief, requested_by, state) VALUES (?, 'x', 't-cap', 'done')").bind(`cap${i}`).run();
  calls = [];
  await assert.rejects(() => D.runDiscovery("food bloggers Kolkata", "t-cap"), /Your 5 searches/);
  assert.equal(calls.length, 0);
});

test("YouTube numbers are cleared after 30 days", async () => {
  await db.prepare("INSERT INTO creators (id, handle, youtube_subscribers, youtube_observed_at, metrics_source, bio, source) VALUES ('old-yt','yt:oldchannel', 5000, now() - interval '31 days', 'youtube_data_api', 'desc', 'discovery')").run();
  await D.purgeDiscovery();
  const c = await db.prepare("SELECT youtube_subscribers, bio FROM creators WHERE id='old-yt'").first();
  assert.equal(c.youtube_subscribers, null);
  assert.equal(c.bio, null);
});

test("discovered creators don't count in the public network number", async () => {
  const r = await db.prepare("SELECT COUNT(*) n FROM creators WHERE status <> 'blacklisted' AND (source <> 'discovery' OR owner_verified = 1)").first();
  const all = await db.prepare("SELECT COUNT(*) n FROM creators WHERE source = 'discovery'").first();
  assert.ok(Number(all.n) > 0);
  assert.equal(Number(r.n), Number((await db.prepare("SELECT COUNT(*) n FROM creators WHERE status <> 'blacklisted' AND source <> 'discovery'").first()).n));
});
