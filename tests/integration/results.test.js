// Post statistics, growth, warnings and mass campaign results. Meta and YouTube are faked here.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
const real = globalThis.fetch; let db, MX, R, M, META, k, ids = {}, ig = {}, calls = 0, down = null;
const J = (b, ok = true) => new Response(JSON.stringify(b), { status: ok ? 200 : 400 });
const day = 864e5, now = Date.now();
const reel = (i, o = {}) => ({ id: String(i), media_product_type: "REELS", view_count: 1000 + i, like_count: 100, comments_count: 10, caption: `Post number ${i} from my kitchen`, permalink: `https://www.instagram.com/reel/CODE${i}/`, timestamp: new Date(now - i * 2 * day).toISOString(), ...o });
const prof = (recent, o = {}) => ({ handle: "a", followers: 10000, following: 100, recent, ...o });
const keys = (m) => m.notes.map((x) => x.k);
before(async () => {
  Object.assign(process.env, { META_ACCESS_TOKEN: "t", META_IG_USER_ID: "1", YOUTUBE_API_KEY: "yt-test-key-123" });
  ({ db } = await import("@/lib/net/db")); await (await import("@/lib/net/db")).ensureSchema();
  MX = await import("@/lib/net/metrics"); R = await import("@/lib/net/massResults"); M = await import("@/lib/net/mass"); META = await import("@/lib/net/meta");
  await db.prepare("INSERT INTO team_users (id, email, name, password_hash, salt, role) VALUES ('rs-o','rs-o@x.test','o','login-disabled','none','owner'),('rs-m','rs-m@x.test','m','login-disabled','none','shortlist') ON CONFLICT DO NOTHING").run();
  k = await M.createCampaign({ title: "Res", target: "100", starts_on: "2026-12-01", ends_on: "2027-02-28", payout: "1000" }, "rs-o"); await M.setStatus(k, "open");
  const v = await M.addVendor(k, { name: "V", manager_id: "rs-m", target: "50" });
  const add = async (key, platform, url, live = "now()") => { const id = `rs-${key}`; ids[key] = id;
    await db.prepare(`INSERT INTO mass_creators (id, campaign_id, vendor_id, ref, name, phone, email, platform, handle, followers, token, live_url, consent_version, live_at, live_ok_at) SELECT ?, ?, id, ?, ?, ?, ?, ?, ?, 5000, ?, ?, 'v', ${live}, now() FROM mass_vendors WHERE campaign_id = ? LIMIT 1`).bind(id, k, `RS-${key}`, key, `97${String(Object.keys(ids).length).padStart(8, "0")}`, `${key}@rs.test`, platform, `rs_${key}`, `tok-${key}`, url, k).run(); };
  await add("good", "instagram", "https://www.instagram.com/reel/AAAAA1/"); await add("noad", "instagram", "https://www.instagram.com/reel/BBBBB2/"); await add("stolen", "instagram", "https://www.instagram.com/reel/AAAAA/");
  await add("yt", "youtube", "https://www.youtube.com/watch?v=abcdefghijk"); await add("ytbad", "youtube", "https://www.youtube.com/watch?v=abcdefghijz"); await add("fb", "facebook", "https://www.facebook.com/x/posts/1");
  ig = { rs_good: [{ permalink: "https://www.instagram.com/reel/AAAAA1/", view_count: 5000, like_count: 200, comments_count: 20, caption: "Yum #ad" }], rs_noad: [{ permalink: "https://www.instagram.com/reel/BBBBB2/", view_count: 1000, comments_count: 4, caption: "Yum" }], rs_stolen: [{ permalink: "https://www.instagram.com/reel/AAAAA1/", view_count: 9e6, caption: "x" }] };
  globalThis.fetch = async (u) => { u = decodeURIComponent(String(u)); calls++;
    if (down) return down();
    if (u.includes("business_discovery")) return J({ business_discovery: { media: { data: ig[/username\(([^)]+)/.exec(u)[1]] || [] } } });
    if (u.includes("/channels")) return J({ items: [{ id: u.includes("@rs_yt&") ? "UCmine" : "UCother" }] });
    if (u.includes("/videos")) return J({ items: [{ snippet: { channelId: "UCmine", title: "t", description: "#sponsored" }, statistics: { viewCount: "3000", likeCount: "50", commentCount: "5" } }] });
    throw new Error("unexpected " + u); };
});
after(async () => { globalThis.fetch = real; for (const x of ["META_ACCESS_TOKEN", "META_IG_USER_ID", "YOUTUBE_API_KEY"]) delete process.env[x]; await (await import("@/lib/net/db")).closeDb(); });

test("one viral reel does not move the typical figure, and hidden likes are not zero", () => {
  const m = MX.postStats(prof([...Array(11)].map((_, i) => reel(i, i === 0 ? { view_count: 900000, like_count: undefined } : {}))));
  assert.equal(m.median_views, 1006); assert.equal(m.best_views, 900000); assert.equal(m.median_likes, 100); assert.equal(m.median_er, 1.1); assert.equal(m.per_week, 3.5); assert.equal(m.reel_share, 100); assert.deepEqual(keys(m), []);
});
test("warnings need ten posts and a clear pattern", () => {
  const low = (n) => [...Array(n)].map((_, i) => reel(i, { like_count: 5, comments_count: 0 }));
  assert.deepEqual(keys(MX.postStats(prof(low(9)))), []); assert.deepEqual(keys(MX.postStats(prof(low(12)))), ["low_er"]);
  assert.deepEqual(keys(MX.postStats(prof([...Array(12)].map((_, i) => reel(i, { caption: "Same caption on every single post" }))))), ["repeat"]);
  assert.deepEqual(keys(MX.postStats(prof([...Array(12)].map((_, i) => reel(i, { view_count: 50 }))))), ["low_views"]);
  assert.deepEqual(keys(MX.postStats(prof([reel(40)]))), ["quiet"]); assert.deepEqual(keys(MX.postStats(prof([]))), []); assert.equal(MX.postStats(prof([])).median_views, null);
  for (const n of MX.postStats(prof(low(12))).notes) assert.doesNotMatch(n.text, /fake|bot|fraud|bought/i);
});
test("past brands come only from posts marked as ads", () => {
  const m = MX.postStats(prof([reel(1, { caption: "With @brand.one. and @a #ad" }), reel(2, { caption: "Hi @friend" }), reel(3, { caption: "@brand.one again #sponsored" })]));
  assert.equal(m.ads, 2); assert.deepEqual(m.past.map((x) => x.brand), ["@brand.one"]);
});
test("growth waits for two weeks of readings, and one day keeps one reading", async () => {
  await db.prepare("INSERT INTO creators (id, handle) VALUES ('rs-c','rs_c')").run(); const p = prof([reel(1)]);
  await MX.saveMetrics("rs-c", p); await MX.saveMetrics("rs-c", { ...p, followers: 11000 }); assert.equal(await MX.growth("rs-c"), null);
  await db.prepare("INSERT INTO creator_snapshots VALUES ('rs-c', (now() AT TIME ZONE 'Asia/Kolkata')::date - 13, 10500, 1)").run(); assert.equal(await MX.growth("rs-c"), null);
  await db.prepare("INSERT INTO creator_snapshots VALUES ('rs-c', (now() AT TIME ZONE 'Asia/Kolkata')::date - 20, 10000, 1)").run();
  const g = await MX.growth("rs-c"); assert.deepEqual([g.days, g.change, g.pct, g.points], [20, 1000, 10, [10000, 10500, 11000]]);
  const h = await MX.dataHealth(); assert.ok(h.n >= 1 && h.rows.every((x) => x.have <= h.n));
});
test("only posts found on the creator's own account count", async () => {
  const r = await R.measureDue(k); assert.deepEqual([r.ok, r.failed, r.left], [3, 2, 0]);
  const t = await R.results(k); assert.equal(t.posted, 6); assert.equal(t.measured, 3); assert.equal(t.views, 9000); assert.equal(t.likes, 250); assert.equal(t.comments, 29); assert.equal(t.median, 3000); assert.equal(t.labelled, 2); assert.equal(t.unlabelled, 1);
  assert.deepEqual(t.top.map((x) => x.name), ["good", "yt", "noad"]); assert.deepEqual(t.trouble.map((x) => x.name).sort(), ["noad", "stolen", "ytbad"]);
  assert.equal((await R.results(k, "nobody")).views, 0); assert.equal((await R.results(k, "rs-m")).views, 9000);
});
test("a post is not read twice in a day; a later failure keeps the last numbers", async () => {
  const c = calls; const r = await R.measureDue(k); assert.equal(r.ok + r.failed, 0); assert.equal(calls, c);
  await db.prepare("UPDATE mass_creators SET measured_at = now() - interval '21 hours' WHERE id = ?").bind(ids.good).run(); ig.rs_good = [];
  assert.equal((await R.measureDue(k)).failed, 1); const t = await R.results(k); assert.equal(t.views, 9000); assert.ok(t.trouble.some((x) => x.name === "good"));
  assert.equal(Number((await db.prepare("SELECT COUNT(*) n FROM mass_post_metrics WHERE creator_id = ?").bind(ids.good).first()).n), 1);
});
test("asking for a new live link clears the old post's numbers", async () => {
  await db.prepare("UPDATE mass_creators SET review='ok', client='approved', policy='issued', live_ok_at = NULL WHERE id = ?").bind(ids.good).run();
  assert.equal((await M.teamStep(k, "live_bad", [ids.good], "Wrong link", { id: "rs-o", role: "owner" })).changed, 1);
  const m = await db.prepare("SELECT live_url, views, found_at FROM mass_creators WHERE id = ?").bind(ids.good).first(); assert.deepEqual([m.live_url, m.views, m.found_at], [null, null, null]); assert.equal((await R.results(k)).views, 4000);
});
test("an outage, a slow-down or an expired key never marks a post as unreadable", async () => {
  for (const [f, say] of [[() => J({ error: { message: "Application request limit reached", code: 4 } }, false), /slow down/], [() => J({ error: { message: "Error validating access token", code: 190 } }, false), /renewing/], [() => { throw new Error("timeout"); }, /did not answer/]]) {
    await db.prepare("UPDATE mass_creators SET measured_at = NULL WHERE id = ?").bind(ids.noad).run(); down = f;
    const r = await R.measureDue(k); assert.equal(r.ok + r.failed, 0); assert.match(r.off, say); assert.equal(r.left, 1);
    const m = await db.prepare("SELECT measured_at, measure_note, views FROM mass_creators WHERE id = ?").bind(ids.noad).first(); assert.deepEqual([m.measured_at, m.measure_note, Number(m.views)], [null, null, 1000]);
  }
  down = null; assert.equal((await R.measureDue(k)).ok, 1);
});
test("two people pressing the button together never read a post twice", async () => {
  await db.prepare("UPDATE mass_creators SET measured_at = NULL WHERE id IN (?, ?)").bind(ids.noad, ids.yt).run();
  const r = await Promise.all([R.measureDue(k), R.measureDue(k)]); assert.equal(r[0].ok + r[1].ok, 2);
});
test("people who dropped out and posts not yet checked don't count; deletion removes the readings too", async () => {
  const before = (await R.results(k)).views;
  await db.prepare("UPDATE mass_creators SET live_ok_at = NULL WHERE id = ?").bind(ids.noad).run(); assert.equal((await R.results(k)).views, before - 1000);
  await db.prepare("UPDATE mass_creators SET dropped_at = now() WHERE id = ?").bind(ids.yt).run(); assert.equal((await R.results(k)).views, before - 4000);
  await M.eraseCreator(k, ids.yt, { id: "rs-o", role: "owner" }); assert.equal(Number((await db.prepare("SELECT COUNT(*) n FROM mass_post_metrics WHERE creator_id = ?").bind(ids.yt).first()).n), 0);
});
