// The creator network opt-in (lib/net/network.ts): only with their own tick, only after our check, and leaving really removes them.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
let db, M, N, k, join; const owner = { id: "nt-owner", role: "owner" }; let seq = 0;
const person = (o = {}) => { const n = ++seq; return { name: `Net ${n}`, phone: String(8200000000 + n), email: `n${n}@net.sample.test`, platform: "instagram", handle: `net_test_${n}`, followers: "12500", category: "Food", city: "Bombay", adult: "on", consent: "on", ...o }; };
const prof = (h) => db.prepare("SELECT * FROM creators WHERE handle=?").bind(h).first(), mc = (id) => db.prepare("SELECT * FROM mass_creators WHERE id=?").bind(id).first();
const ok = (...ids) => M.teamStep(k, "send", ids, null, owner);
before(async () => {
  ({ db } = await import("@/lib/net/db")); M = await import("@/lib/net/mass"); N = await import("@/lib/net/network");
  await db.prepare("INSERT INTO team_users (id,email,name,password_hash,salt,role) VALUES ('nt-owner','o@net.sample.test','O','login-disabled','none','owner') ON CONFLICT DO NOTHING").run();
  k = await M.createCampaign({ title: "Net", target: "10", starts_on: "2026-12-01", ends_on: "2027-02-28", payout: "1000" }, owner.id); await M.setStatus(k, "open"); join = (await M.addVendor(k, { name: "V", target: "10" })).join;
});
after(async () => { const { closeDb } = await import("@/lib/net/db"); await closeDb(); });

test("no tick, no profile; with a tick the profile appears only after our check", async () => {
  const a = await M.register(join, person()), p = person({ network: "on" }), b = await M.register(join, p);
  assert.equal(await prof(p.handle), null); await ok(a.id, b.id);
  assert.equal(await prof("net_test_1"), null); assert.equal((await mc(a.id)).network_at, null);
  const c = await prof(p.handle); assert.deepEqual([c.name, c.city, c.niche, c.followers, c.source, c.verified, c.phone], [p.name, "Mumbai", "Food", 12500, "campaign", 0, p.phone]); assert.ok(c.network_at); assert.equal((await mc(b.id)).creator_id, c.id);
  assert.equal(await N.linkNetwork(), 0, "safe to repeat"); const r = await N.campaignRecord(c.id); assert.equal(r.length, 1); assert.equal(r[0].title, "Net");
  await N.setNetwork(await mc(b.id), false); assert.equal(await prof(p.handle), null, "leaving deletes a profile made only for the network"); assert.equal((await mc(b.id)).name, p.name, "the campaign keeps its record");
  await N.setNetwork(await mc(b.id), true); assert.ok(await prof(p.handle), "and they can come back"); 
});
test("an existing profile only has gaps filled, and stays when they leave", async () => {
  await db.prepare("INSERT INTO creators (id,handle,name,phone,source) VALUES ('nt-old','net_old','Real name','1112223334','csv')").run();
  const r = await M.register(join, person({ handle: "net_old", network: "on" })); await ok(r.id);
  const c = await prof("net_old"); assert.deepEqual([c.id, c.name, c.phone, c.city], ["nt-old", "Real name", "1112223334", "Mumbai"]); assert.ok(c.network_at);
  await N.setNetwork(await mc(r.id), false); const d = await prof("net_old"); assert.equal(d.name, "Real name"); assert.equal(d.network_at, null);
});
test("rejected, removed and blacklisted people get no profile", async () => {
  const D = await import("@/lib/net/discovery"); await D.removeAndBlock("instagram", "net_gone", "asked"); await db.prepare("INSERT INTO creators (id,handle,status) VALUES ('nt-bl','net_bad','blacklisted')").run();
  const g = await M.register(join, person({ handle: "net_gone", network: "on" })), b = await M.register(join, person({ handle: "net_bad", network: "on" })), x = await M.register(join, person({ handle: "net_rej", network: "on" }));
  await ok(g.id, b.id); await M.teamStep(k, "reject", [x.id], "no", owner); await N.linkNetwork();
  assert.equal(await prof("net_gone"), null); assert.equal((await prof("net_bad")).network_at, null); assert.equal(await prof("net_rej"), null);
});
test("a corrected handle moves the profile; deleting details removes it; a removal request does too", async () => {
  const p = person({ handle: "net_wrong", network: "on" }), r = await M.register(join, p); await ok(r.id); assert.ok(await prof("net_wrong"));
  await M.fixContact(k, r.id, { phone: p.phone, email: p.email, handle: "net_right" }, owner); assert.equal(await prof("net_wrong"), null); assert.ok(await prof("net_right"));
  await M.eraseCreator(k, r.id, owner); assert.equal(await prof("net_right"), null); assert.equal((await mc(r.id)).network_at, null);
  const q = await M.register(join, person({ handle: "net_rm", network: "on" })); await ok(q.id); const D = await import("@/lib/net/discovery"); await D.removeAndBlock("instagram", "net_rm", "asked");
  assert.equal(await prof("net_rm"), null); assert.equal((await mc(q.id)).creator_id, null); await N.linkNetwork(); assert.equal(await prof("net_rm"), null);
});
test("two campaigns, one profile: leaving one keeps the other's choice", async () => {
  const k2 = await M.createCampaign({ title: "Net2", target: "5", starts_on: "2026-12-01", ends_on: "2027-02-28", payout: "1000" }, owner.id); await M.setStatus(k2, "open"); const j2 = (await M.addVendor(k2, { name: "W", target: "5" })).join;
  const p = person({ handle: "net_two", network: "on" }), a = await M.register(join, p), b = await M.register(j2, p); await ok(a.id); await M.teamStep(k2, "send", [b.id], null, owner);
  const c = await prof("net_two"); assert.equal((await N.campaignRecord(c.id)).length, 2);
  await N.setNetwork(await mc(a.id), false); assert.ok((await prof("net_two")).network_at); await N.setNetwork(await mc(b.id), false); assert.equal(await prof("net_two"), null);
});
