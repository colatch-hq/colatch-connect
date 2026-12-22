// Views, likes and account numbers from Instagram. Meta is faked here.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
const real = globalThis.fetch; let db, META, IG, mode = "ok", asked = []; const J = (b, ok = true) => new Response(JSON.stringify(b), { status: ok ? 200 : 400 });
const media = [{ media_product_type: "REELS", view_count: 1000, like_count: 100, comments_count: 10 }, { media_product_type: "REELS", view_count: 3000, comments_count: 10 }, { media_product_type: "FEED", like_count: 300, comments_count: 10 }];
before(async () => {
  process.env.META_ACCESS_TOKEN = "t"; process.env.META_IG_USER_ID = "1"; process.env.SETTINGS_ENCRYPTION_KEY = "test-secret-test-secret-test-secret-1234"; ({ db } = await import("@/lib/net/db")); const S = await import("@/lib/net/db"); await S.ensureSchema(); META = await import("@/lib/net/meta"); IG = await import("@/lib/net/igconnect");
  globalThis.fetch = async (u) => { u = decodeURIComponent(String(u)); asked.push(u);
    if (u.includes("business_discovery")) { if (mode === "noviews" && u.includes("view_count")) return J({ error: { message: "Tried accessing nonexisting field (view_count)", code: 100 } }, false); return J({ business_discovery: { username: "soc_a", followers_count: 10000, media_count: 50, media: { data: media.map((m) => (mode === "noviews" ? { ...m, view_count: undefined } : m)) } } }); }
    if (u.includes("/me?")) return J({ followers_count: 12000 });
    const m = /metric=(\w+)/.exec(u)?.[1]; if (m === "profile_views") return J({ error: { message: "metric retired" } }, false); return J({ data: [{ total_value: { value: { reach: 5000, views: 20000, accounts_engaged: 300 }[m] } }] }); };
});
after(async () => { globalThis.fetch = real; delete process.env.META_ACCESS_TOKEN; delete process.env.META_IG_USER_ID; const { closeDb } = await import("@/lib/net/db"); await closeDb(); });
test("reel views are averaged over reels only, and hidden likes don't count as zero", async () => {
  const p = await META.lookupProfile(process.env, "soc_a"); assert.equal(p.avg_views, 2000); assert.equal(p.avg_likes, 200); assert.equal(p.avg_comments, 10);
  const { upsertFromInstagram } = await import("@/lib/net/creators"); const env = { DB: db }; await upsertFromInstagram(env, p); await upsertFromInstagram(env, { ...p, avg_views: null });
  assert.equal(Number((await db.prepare("SELECT avg_views FROM creators WHERE handle='soc_a'").first()).avg_views), 2000, "a missing value never wipes a known one");
});
test("without permission for views, everything else still arrives", async () => { mode = "noviews"; const p = await META.lookupProfile(process.env, "soc_a"); assert.equal(p.avg_views, null); assert.equal(p.followers, 10000); mode = "ok"; });
test("a connected creator shares 28-day numbers; a retired one is skipped; disconnecting deletes them", async () => {
  const { sealText } = await import("@/lib/net/aikey"); await db.prepare("INSERT INTO creators (id,handle) VALUES ('soc-c','soc_c')").run();
  const cols = (await db.prepare("SELECT column_name c FROM information_schema.columns WHERE table_name='creator_ig_links'").all()).results.map((r) => r.c); assert.ok(cols.includes("token"));
  await db.prepare("INSERT INTO creator_ig_links (creator_id, ig_user_id, username, token, expires_at) VALUES ('soc-c','99','soc_c',?,now() + interval '50 days')").bind(JSON.stringify(await sealText("tok"))).run();
  await IG.syncCreator("soc-c"); const get = async () => { const r = (await db.prepare("SELECT insights FROM creators WHERE id='soc-c'").first()).insights; return typeof r === "string" ? JSON.parse(r) : r; };
  const i = await get(); assert.deepEqual([i.days, i.reach, i.views, i.accounts_engaged, i.profile_views], [28, 5000, 20000, 300, undefined]);
  await IG.disconnect("soc-c"); assert.equal(await get(), null);
});
