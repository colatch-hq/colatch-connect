// Insurer approval of drafts, policy reminders, extra answers and the conversion report.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
let db, M, k, v; const owner = { id: "in-o", role: "owner" }; let seq = 0;
const person = (o = {}) => { const n = ++seq; return { name: `Ins ${n}`, phone: String(9600000000 + n), email: `i${n}@ins.test`, platform: "instagram", handle: `ins_${n}`, followers: "5000", category: "Food", city: "Surat", adult: "on", consent: "on", ...o }; };
const st = async (id) => (await M.getCreator(k, id, { all: true })).stage;
const mails = async (id, t) => Number((await db.prepare("SELECT COUNT(*) n FROM notifications WHERE to_id = ? AND template = ?").bind(id, t).first()).n);
const upTo = async (s) => { const r = await M.register(v.join, person()); if (s === "check") return r; await M.teamStep(k, "send", [r.id], "", owner); await M.clientStep(k, "approve", [r.id], "", "Asha Rao"); if (s === "policy") return r;
  await M.policiesIssued(k, `${r.ref}, POL-${r.ref}`, owner); await M.sendDraft(r.token, "https://drive.google.com/a"); await M.teamStep(k, "draft_ok", [r.id], "", owner); return r; };
before(async () => { ({ db } = await import("@/lib/net/db")); M = await import("@/lib/net/mass");
  await db.prepare("INSERT INTO team_users (id, email, name, password_hash, salt, role) VALUES ('in-o','in-o@x.test','o','login-disabled','none','owner') ON CONFLICT DO NOTHING").run();
  k = await M.createCampaign({ title: "Ins", target: "100", starts_on: "2026-12-01", ends_on: "2027-02-28", payout: "100", needs_policy: "on", needs_insurer: "on", client_email: "" }, "in-o"); await M.setStatus(k, "open"); v = await M.addVendor(k, { name: "V", target: "50" }); });
after(async () => { await (await import("@/lib/net/db")).closeDb(); });
test("asking for insurer approval always includes a draft, and extra answers are kept", async () => {
  const c = await M.getCampaign(k); assert.equal(Number(c.needs_draft), 1); assert.equal(Number(c.needs_insurer), 1);
  const r = await M.register(v.join, person({ contact_by: "Phone call", audience_place: "Gujarat" })), b = await M.register(v.join, person({ contact_by: "<script>" }));
  const m = await M.getCreator(k, r.id, { all: true }); assert.deepEqual([m.contact_by, m.audience_place], ["Phone call", "Gujarat"]); assert.equal((await M.getCreator(k, b.id, { all: true })).contact_by, null);
});
test("policy reminders wait for the clearance, then go out once", async () => {
  await M.recordClearance(k, "Test clearance only", "in-o"); await db.prepare("UPDATE mass_campaigns SET clearance_at = NULL WHERE id = ?").bind(k).run();
  const r = await M.register(v.join, person()); await M.teamStep(k, "send", [r.id], "", owner); await M.clientStep(k, "approve", [r.id], "", "Asha Rao"); await db.prepare("UPDATE mass_creators SET moved_at = now() - interval '3 days' WHERE id = ?").bind(r.id).run();
  await M.massReminders(10); assert.equal(await mails(r.id, "mass_reminder"), 0);
  await M.recordClearance(k, "Test clearance only", "in-o"); await M.massReminders(10); await M.massReminders(10); assert.equal(await mails(r.id, "mass_reminder"), 1);
  const { render } = await import("@/lib/net/notify"); const t = render("mass_reminder", { stage: "policy", name: "A", title: "T", ref: "CR-1", token: "x" }).text; assert.doesNotMatch(t, /buy|purchase|insurance|₹/i);
});
test("our yes is not enough: the insurer decides, can ask for changes, and only then the creator may post", async () => {
  const r = await upTo("insurer"); assert.equal(await st(r.id), "insurer"); assert.equal(await mails(r.id, "mass_draft_ok"), 0);
  await assert.rejects(() => M.sendLive(r.token, "https://www.instagram.com/reel/InsA1/"), /not waiting/); await assert.rejects(() => M.teamStep(k, "insurer_ok", [r.id], "", owner), /reason/);
  await M.teamStep(k, "insurer_changes", [r.id], "Remove the benefit claim", owner); assert.equal(await st(r.id), "draft"); assert.equal(await mails(r.id, "mass_changes"), 1);
  await M.sendDraft(r.token, "https://drive.google.com/b"); await M.teamStep(k, "draft_ok", [r.id], "", owner); assert.equal(await st(r.id), "insurer");
  await M.teamStep(k, "insurer_ok", [r.id], "Compliance desk, 22 Dec", owner); assert.equal(await st(r.id), "post"); assert.equal(await mails(r.id, "mass_draft_ok"), 1);
  await M.sendLive(r.token, "https://www.instagram.com/reel/InsA1/"); assert.equal((await M.teamStep(k, "live_ok", [r.id], "", owner)).completed, 1);
  const q = await upTo("insurer"); await M.teamStep(k, "insurer_ok", [q.id], "Compliance desk, 22 Dec", owner);
  const f = await M.funnel(k, { all: true }); assert.equal(f.completed, 1); assert.equal(f.drafts, 2); assert.equal(f.firstTime, 1); assert.equal(f.approved, 3); assert.ok(f.registered >= 5 && f.d_client != null);
  assert.equal((await M.funnel(k, { all: false, managerId: "nobody" })).registered, 0);
});
test("campaigns without an insurer work as before", async () => {
  const c = await M.createCampaign({ title: "NoIns", target: "10", starts_on: "2026-12-01", ends_on: "2027-02-28", needs_draft: "on" }, "in-o"); await M.setStatus(c, "open"); const w = await M.addVendor(c, { name: "W" });
  const r = await M.register(w.join, person()); await M.teamStep(c, "send", [r.id], "", owner); await M.clientStep(c, "approve", [r.id], "", "Asha Rao"); await M.sendDraft(r.token, "https://drive.google.com/a"); await M.teamStep(c, "draft_ok", [r.id], "", owner);
  assert.equal((await M.getCreator(c, r.id, { all: true })).stage, "post"); assert.equal(await mails(r.id, "mass_draft_ok"), 1);
});
test("deleting a person removes the new answers", async () => {
  const r = await M.register(v.join, person({ audience_place: "Pune secret" })); await M.eraseCreator(k, r.id, owner); assert.ok(!JSON.stringify(await db.prepare("SELECT * FROM mass_creators WHERE id = ?").bind(r.id).first()).includes("Pune secret"));
});
test("the registrations still needed count people already on their way", async () => {
  const c = await M.createCampaign({ title: "Need", target: "100", starts_on: "2026-12-01", ends_on: "2027-02-28" }, "in-o"); await M.setStatus(c, "open"); const w = await M.addVendor(c, { name: "N" });
  await db.prepare(`INSERT INTO mass_creators (id, campaign_id, vendor_id, ref, token, name, phone, email, platform, handle, followers, consent_version, review, client, live_at, completed_at) SELECT 'need'||g, ?::text, ?::text, 'N-'||g, 'needtok-'||g, 'n', (9500000000+g)::text, 'n'||g||'@n.test', 'instagram', 'need_'||g, 1, 'v', CASE WHEN g <= 40 THEN 'ok' ELSE 'rejected' END, CASE WHEN g <= 20 THEN 'approved' END, CASE WHEN g <= 20 THEN now() END, CASE WHEN g <= 20 THEN now() END FROM generate_series(1, 60) g`).bind(c, w.id).run();
  const f = await M.funnel(c, { all: true }); assert.deepEqual([f.completed, f.rejected, f.registered], [20, 20, 60]); assert.equal(f.needMore, 140); // half succeed: 20 done, 10 of the 20 waiting, 70 left at one in two
  await db.prepare("UPDATE mass_campaigns SET target = 25 WHERE id = ?").bind(c).run(); assert.equal((await M.funnel(c, { all: true })).needMore, 0);
});
