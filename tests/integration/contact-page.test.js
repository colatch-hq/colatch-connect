// The public contact form (app/contact/route.js): saves to the outbox, checks fields, limits repeats, ignores bots.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { db, closeDb, ensureSchema } from "@/lib/net/db";
import { POST } from "@/app/contact/route";

after(async () => { await closeDb(); });
const send = (f, { ip = crypto.randomUUID(), origin = "https://colatch.test" } = {}) => POST(new Request("https://colatch.test/contact", {
  method: "POST", body: new URLSearchParams(f), headers: { host: "colatch.test", "x-forwarded-for": ip, ...(origin ? { origin } : {}) },
}));
const mk = () => ({ who: "brand", name: "Asha <b>Rao</b>", email: `${crypto.randomUUID()}@t.test`, phone: "98100 00000", message: "We need two chefs in Pune." });
const saved = async (email) => (await db.prepare("SELECT payload, to_kind FROM notifications WHERE template='contact_message' AND payload->>'email' = ?").bind(email).all()).results;

test("a valid message is saved once for the team and sends the visitor to the thank-you page", async () => {
  await ensureSchema();
  const f = mk();
  for (let i = 0; i < 2; i++) { const r = await send(f); assert.equal(r.status, 303); assert.equal(r.headers.get("location"), "/contact/sent"); }
  const rows = await saved(f.email);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].to_kind, "team");
});

test("bad fields come back with the visitor's text kept and escaped", async () => {
  const f = { ...mk(), email: "nope" };
  const r = await send(f), html = await r.text();
  assert.equal(r.status, 400);
  assert.match(html, /check your email/);
  assert.match(html, /We need two chefs in Pune\./);
  assert.doesNotMatch(html, /<b>Rao/);
});

test("bots, other sites and repeat senders are not saved", async () => {
  const a = mk(); assert.equal((await send({ ...a, website: "x" })).status, 303); assert.equal((await saved(a.email)).length, 0);
  const b = mk(); assert.equal((await send(b, { origin: "https://evil.test" })).status, 403); assert.equal((await saved(b.email)).length, 0);
  const ip = crypto.randomUUID();
  for (let i = 0; i < 5; i++) assert.equal((await send(mk(), { ip })).status, 303);
  const c = mk(); assert.equal((await send(c, { ip })).status, 429); assert.equal((await saved(c.email)).length, 0);
});
