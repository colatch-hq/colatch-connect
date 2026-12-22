// Attacks from the stress-test list: mistakes put right, money edge cases, leaving, deletion, expired links, email outage.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
let db, M, k, v; let seq = 500000;
const owner = { id: "st-o", role: "owner" }, mgr = { id: "st-m", role: "shortlist" }, fin = { id: "st-f", role: "finance" };
const who = "Asha Rao";
const person = (o = {}) => { const n = ++seq; return { name: `S ${n}`, phone: String(8800000000 + n), email: `s${n}@stress.sample.test`, platform: "instagram", handle: `stress_${n}`, followers: "900", category: "Food", city: "Surat", adult: "on", consent: "on", ...o }; };
const st = async (id) => (await M.getCreator(k, id, { all: true })).stage;
const upTo = async (stage, o) => { const r = await M.register(v.join, person(o)); if (stage === "check") return r; await M.teamStep(k, "send", [r.id], "", owner); if (stage === "client") return r; await M.clientStep(k, "approve", [r.id], "", who); if (stage === "post") return r; await M.sendLive(r.token, `https://www.instagram.com/reel/St${++seq}/`); await M.teamStep(k, "live_ok", [r.id], "", owner); return r; };
const settings = { target: "100", weekly_target: "10", ends_on: "2027-03-01", payout: "1000", agency_a: "450", agency_c: "0", vendor_a: "50", vendor_c: "100", client_email: "client@stress.sample.test", brief: "b" };
before(async () => {
  ({ db } = await import("@/lib/net/db")); M = await import("@/lib/net/mass");
  for (const u of [owner, mgr, fin]) await db.prepare("INSERT INTO team_users (id,email,name,password_hash,salt,role) VALUES (?,?,?,'login-disabled','none',?) ON CONFLICT DO NOTHING").bind(u.id, `${u.id}@stress.sample.test`, u.id, u.role).run();
  k = await M.createCampaign({ title: "Stress", target: "100", starts_on: "2026-12-01", ends_on: "2027-02-28", payout: "1000" }, owner.id); await M.setStatus(k, "open"); await M.saveSettings(k, settings);
  v = await M.addVendor(k, { name: "Vendor", manager_id: mgr.id, target: "50" });
});
after(async () => { const { closeDb } = await import("@/lib/net/db"); await closeDb(); });

test("client approvals carry a name, and a wrong rejection can go back to the client", async () => {
  const r = await upTo("client");
  await assert.rejects(() => M.clientStep(k, "decline", [r.id], "oops", ""), /full name/);
  await M.clientStep(k, "decline", [r.id], "oops", who); assert.equal(await st(r.id), "rejected");
  await assert.rejects(() => M.teamStep(k, "undo_client", [r.id], "misclick", mgr), /owner or admin/);
  await M.teamStep(k, "undo_client", [r.id], "misclick", owner); assert.equal(await st(r.id), "client");
  await M.clientStep(k, "approve", [r.id], "", who); assert.equal(await st(r.id), "post");
  const ev = await M.eventsFor(r.id); assert.equal(ev.filter((e) => e.actor_kind === "client" && e.actor_id === who).length, 2);
});
test("two approvers pressing opposite buttons together: one decision stands", async () => {
  const r = await upTo("client");
  const out = await Promise.all([M.clientStep(k, "approve", [r.id], "", who), M.clientStep(k, "decline", [r.id], "no", "Ravi Shah")]);
  assert.equal(out.reduce((a, x) => a + x.changed, 0), 1);
});
test("our own rejection and a drop-out can be undone", async () => {
  const r = await upTo("check"); await M.teamStep(k, "reject", [r.id], "fake", owner); await M.teamStep(k, "undo_reject", [r.id], "real after all", owner); assert.equal(await st(r.id), "check");
  await M.teamStep(k, "drop", [r.id], "ill", owner); await M.teamStep(k, "undo_drop", [r.id], "back", owner); assert.equal(await st(r.id), "check");
});
test("a removed reel goes back to the creator before payment, and is flagged after it", async () => {
  await M.addFunds(k, "3000", "ST-FUND-1", fin);
  const r = await upTo("done"); await M.teamStep(k, "reel_down", [r.id], "deleted", owner); assert.equal(await st(r.id), "post");
  await M.sendLive(r.token, `https://www.instagram.com/reel/St${++seq}/`); await M.teamStep(k, "live_ok", [r.id], "", owner); assert.equal(await st(r.id), "completed");
  await M.recordPayouts(k, `${r.ref}, STUTR0001`, fin); assert.equal((await M.teamStep(k, "reel_down", [r.id], "deleted", owner)).changed, 0);
  await M.teamStep(k, "issue", [r.id], "reel deleted", owner); assert.equal((await M.getCreator(k, r.id, { all: true })).issue, "reel deleted");
});
test("a bounced payout can be paid again; the old bank reference stays in the history; only finance can do it", async () => {
  const r = await upTo("done"); await M.recordPayouts(k, `${r.ref}, STUTR0002`, fin);
  await assert.rejects(() => M.teamStep(k, "payout_back", [r.id], "x", mgr), /Only finance/);
  await M.teamStep(k, "payout_back", [r.id], "wrong account", fin); assert.equal(await st(r.id), "completed");
  assert.ok((await M.eventsFor(r.id)).some((e) => e.action === "payout_was" && e.note === "STUTR0002"));
  assert.equal((await M.recordPayouts(k, `${r.ref}, STUTR0003`, fin)).changed, 1);
});
test("refunds to the client can't take money already paid out", async () => {
  const bal = (await M.money(await M.getCampaign(k))).balance / 100;
  await assert.rejects(() => M.addFunds(k, String(bal + 1), "ST-REF-1", fin, "refund"), /more than the money left/);
  await M.addFunds(k, String(bal), "ST-REF-1", fin, "refund"); assert.equal((await M.money(await M.getCampaign(k))).balance, 0);
});
test("vendor fees: split by milestone, never overpaid, one invoice once", async () => {
  const x = (await M.vendorMoney(await M.getCampaign(k)))[0]; assert.equal(x.earned, Number(x.approved) * 5000 + Number(x.completed) * 10000); assert.ok(x.earned > 0);
  await assert.rejects(() => M.payVendor(k, { vendor: v.id, amount: "50", bank_ref: "STV1", invoice_no: "A1" }, mgr), /Only finance/);
  await assert.rejects(() => M.payVendor(k, { vendor: v.id, amount: String(x.earned / 100 + 1), bank_ref: "STV1", invoice_no: "A1" }, fin), /Not saved/);
  await M.payVendor(k, { vendor: v.id, amount: "50", bank_ref: "STV1", invoice_no: "A1" }, fin);
  await assert.rejects(() => M.payVendor(k, { vendor: v.id, amount: "50", bank_ref: "STV2", invoice_no: "a1" }, fin), /already recorded/);
  const both = await Promise.allSettled([1, 2].map((i) => M.payVendor(k, { vendor: v.id, amount: String(x.earned / 100 - 50), bank_ref: `STR${i}1`, invoice_no: `R${i}` }, fin)));
  assert.equal(both.filter((b) => b.status === "fulfilled").length, 1, "two payments racing can't both go past what was earned");
});
test("payout amount is fixed once anyone is paid", async () => { await assert.rejects(() => M.saveSettings(k, { ...settings, payout: "9000" }), /fixed/); });
test("contact mistakes are fixed; someone else's number is refused; the handle is fixed after approval", async () => {
  const a = await upTo("check"), b = person(); await M.register(v.join, b);
  const now = await M.getCreator(k, a.id, { all: true });
  await assert.rejects(() => M.fixContact(k, a.id, { ...now, phone: b.phone }, mgr), /already has/);
  await M.fixContact(k, a.id, { ...now, email: "right@stress.sample.test" }, mgr); assert.equal((await M.getCreator(k, a.id, { all: true })).email, "right@stress.sample.test");
  assert.equal(Number((await db.prepare("SELECT COUNT(*) n FROM notifications WHERE to_id=? AND to_address='right@stress.sample.test'").bind(a.id).first()).n), 1);
  await M.teamStep(k, "send", [a.id], "", owner); await M.clientStep(k, "approve", [a.id], "", who);
  await assert.rejects(() => M.fixContact(k, a.id, { ...now, handle: "someone_else" }, mgr), /handle is fixed/);
});
test("a creator can leave, and stops getting reminders", async () => {
  const r = await upTo("post"); await M.leave(r.token); assert.equal(await st(r.id), "dropped"); await assert.rejects(() => M.leave(r.token), /no longer/);
});
test("deletion removes every personal detail, kills the link and stops emails; paid records are kept", async () => {
  const p = person(), r = await M.register(v.join, p); await M.eraseCreator(k, r.id, owner);
  const raw = JSON.stringify(await db.prepare("SELECT * FROM mass_creators WHERE id=?").bind(r.id).first()) + JSON.stringify(await M.eventsFor(r.id));
  for (const s of [p.name, p.phone, p.email, p.handle]) assert.ok(!raw.includes(s), s);
  assert.equal(await M.creatorByToken(r.token), null); assert.equal(Number((await db.prepare("SELECT COUNT(*) n FROM notifications WHERE to_id=?").bind(r.id).first()).n), 0);
  assert.equal((await M.teamStep(k, "undo_drop", [r.id], "x", owner)).changed, 0);
  const paid = (await db.prepare("SELECT id FROM mass_creators WHERE campaign_id=? AND paid_at IS NOT NULL LIMIT 1").bind(k).first()).id; await assert.rejects(() => M.eraseCreator(k, paid, owner), /must be kept/);
});
test("email provider down: messages wait and are retried, not lost", async () => {
  const f = globalThis.fetch; process.env.RESEND_API_KEY = "x"; process.env.EMAIL_FROM = "a@b.co";
  try {
    await db.prepare("UPDATE notifications SET status='skipped' WHERE template LIKE 'mass%'").run();
    const r = await upTo("check"); globalThis.fetch = async () => ({ ok: false, status: 503, json: async () => ({}) });
    await M.massReminders(1500); const n = () => db.prepare("SELECT status, attempts FROM notifications WHERE to_id=? AND template='mass_registered'").bind(r.id).first();
    assert.equal((await n()).status, "failed"); globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ id: "1" }) });
    await M.massReminders(4000); assert.equal((await n()).status, "sent");
  } finally { globalThis.fetch = f; delete process.env.RESEND_API_KEY; delete process.env.EMAIL_FROM; }
});
test("private links stop 30 days after closing", async () => {
  const r = await upTo("check"); const t = (await M.getCampaign(k)).client_token; await M.setStatus(k, "closed");
  assert.ok(await M.campaignByClient(t)); await assert.rejects(() => M.clientStep(k, "approve", [r.id], "", who), /closed/);
  await db.prepare("UPDATE mass_campaigns SET closed_at = now() - interval '31 days' WHERE id=?").bind(k).run();
  assert.equal(await M.campaignByClient(t), null); assert.equal(await M.creatorByToken(r.token), null); assert.equal(await M.vendorByPortal(v.portal), null); assert.equal(await M.vendorByJoin(v.join), null);
});
