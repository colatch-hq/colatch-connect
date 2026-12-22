// Instagram photos for creators already in the database (lib/net/igphotos.ts). Meta and storage are faked here.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
let db, P, realFetch, calls, mode;
const res = (body, ok = true, headers = {}) => ({ ok, status: ok ? 200 : 400, headers: new Map(Object.entries(headers)), json: async () => body, arrayBuffer: async () => new ArrayBuffer(8) });
before(async () => {
  ({ db } = await import("@/lib/net/db")); P = await import("@/lib/net/igphotos");
  for (const [h, f] of [["ph_big", 900000], ["ph_mid", 5000], ["ph_private", 100]]) await db.prepare("INSERT INTO creators (id, handle, name, city, followers, source) VALUES (?,?,?,?,?,'csv')").bind("id-" + h, h, "Team name", "Surat", f).run();
  realFetch = globalThis.fetch; calls = []; mode = "ok";
  globalThis.fetch = async (u) => {
    u = decodeURIComponent(String(u));
    const h = /username\(([^)]+)\)/.exec(u)?.[1];
    if (h) {
      calls.push(h);
      if (mode === "limit") return res({ error: { message: "Application request limit reached", code: 4 } }, false);
      if (h === "ph_private") return res({ error: { message: "Invalid user id", code: 110 } }, false);
      return res({ business_discovery: { username: h, name: "IG Name", profile_picture_url: `https://scontent.cdninstagram.com/${h}.jpg`, followers_count: 1234, follows_count: 1, media_count: 2 } });
    }
    if (u.includes("cdninstagram")) return res({}, true, { "content-type": "image/jpeg" });
    if (u.includes("blob.vercel-storage.com")) return res({ url: "https://x.public.blob.vercel-storage.com/creators/p.jpg" });
    throw new Error("unexpected " + u);
  };
});
after(async () => { globalThis.fetch = realFetch; for (const k of ["META_ACCESS_TOKEN", "META_IG_USER_ID", "BLOB_READ_WRITE_TOKEN"]) delete process.env[k]; const { closeDb } = await import("@/lib/net/db"); await closeDb(); });
const row = (h) => db.prepare("SELECT * FROM creators WHERE handle=?").bind(h).first();

test("does nothing, and says so, until Instagram is connected", async () => {
  const r = await P.syncPhotos(20000, "ph_"); assert.match(r.stopped, /not connected/); assert.equal(calls.length, 0);
});
test("a rate limit stops the run and loses nobody", async () => {
  process.env.META_ACCESS_TOKEN = "t"; process.env.META_IG_USER_ID = "1"; process.env.BLOB_READ_WRITE_TOKEN = "b"; mode = "limit";
  const r = await P.syncPhotos(20000, "ph_"); assert.match(r.stopped, /slow down/); assert.equal(r.left, 3);
});
test("photos are copied, numbers refreshed, the team's name and city kept; private accounts noted; nothing looked up twice", async () => {
  mode = "ok"; calls = [];
  const r = await P.syncPhotos(20000, "ph_"); assert.deepEqual([r.done, r.missing, r.left, r.stopped], [2, 1, 0, null]);
  assert.deepEqual([...calls].sort(), ["ph_big", "ph_mid", "ph_private"]); // four run at once, so the order they start in can vary
  const b = await row("ph_big");
  assert.equal(b.profile_pic, "https://x.public.blob.vercel-storage.com/creators/p.jpg"); assert.equal(b.followers, 1234); assert.equal(b.name, "Team name"); assert.equal(b.city, "Surat");
  const p = await row("ph_private"); assert.equal(p.profile_pic, null); assert.match(p.ig_note, /Private/); assert.equal(p.followers, 100);
  await P.syncPhotos(20000, "ph_"); assert.equal(calls.length, 3);
});
test("a removal request deletes an imported creator who never joined", async () => {
  const D = await import("@/lib/net/discovery"); await D.removeAndBlock("instagram", "ph_mid", "asked"); assert.equal(await row("ph_mid"), null);
});
