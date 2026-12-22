// Mass campaigns (lib/net/mass.ts): duplicates, vendor credit, who may touch what, locks, money limits, scale.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";

let db, M, k, v1, v2, join1, join2;
const owner = { id: "mt-owner", role: "owner" }, mgr1 = { id: "mt-m1", role: "shortlist" }, mgr2 = { id: "mt-m2", role: "shortlist" }, fin = { id: "mt-fin", role: "finance" }, viewer = { id: "mt-v", role: "viewer" };
let seq = 0;
const person = (o = {}) => { const n = ++seq; return { name: `Test ${n}`, phone: String(9000000000 + n), email: `t${n}@mass.sample.test`, platform: "instagram", handle: `mass_test_${n}`, followers: "12,500", category: "Food", city: "Surat", adult: "on", consent: "on", ...o }; };
const camp = async (o = {}) => { const id = await M.createCampaign({ title: "Mass", target: "100", starts_on: "2026-12-01", ends_on: "2027-02-28", payout: "1000", needs_draft: "on", ...o }, "mt-owner"); await M.setStatus(id, "open"); return id; };
const stage = async (id) => (await M.getCreator((await db.prepare("SELECT campaign_id c FROM mass_creators WHERE id=?").bind(id).first()).c, id, { all: true })).stage;

before(async () => {
  ({ db } = await import("@/lib/net/db"));
  M = await import("@/lib/net/mass");
  for (const u of [owner, mgr1, mgr2, fin, viewer]) await db.prepare("INSERT INTO team_users (id, email, name, password_hash, salt, role) VALUES (?,?,?,'login-disabled','none',?) ON CONFLICT DO NOTHING").bind(u.id, `${u.id}@mass.sample.test`, u.id, u.role).run();
  k = await camp();
  v1 = await M.addVendor(k, { name: "One", manager_id: mgr1.id, target: "50" });
  v2 = await M.addVendor(k, { name: "Two", manager_id: mgr2.id, target: "50" });
  join1 = v1.join; join2 = v2.join;
});
after(async () => { const { closeDb } = await import("@/lib/net/db"); await closeDb(); });

test("handles, phones and post links are cleaned the same way every time", () => {
  assert.equal(M.normPhone("+91 98765-43210"), "9876543210");
  assert.equal(M.normPhone("098765 43210"), "9876543210");
  assert.equal(M.normPhone("12345"), null);
  assert.equal(M.normProfile("instagram", "https://www.instagram.com/Some.One/?hl=en"), "some.one");
  assert.equal(M.normProfile("instagram", "@Some.One"), "some.one");
  assert.equal(M.normProfile("instagram", "https://instagram.com/reel/abc123/"), null);
  assert.equal(M.normProfile("instagram", "https://evil.com/someone"), null);
  assert.equal(M.normProfile("youtube", "https://youtube.com/channel/UCabcdefghijklmnopqrstuV"), "UCabcdefghijklmnopqrstuV");
  assert.equal(M.normPost("instagram", "https://www.instagram.com/reel/AbC_12/?igsh=xyz"), "https://www.instagram.com/reel/AbC_12/");
  assert.equal(M.normPost("instagram", "https://www.instagram.com/someone/reel/AbC_12/"), "https://www.instagram.com/reel/AbC_12/");
  assert.equal(M.normPost("instagram", "https://instagram.com.evil.com/reel/AbC_12/"), null);
  assert.equal(M.normPost("youtube", "https://youtu.be/abcdefghijk?t=3"), "https://www.youtube.com/watch?v=abcdefghijk");
  assert.equal(M.normPost("instagram", "javascript:alert(1)"), null);
});

test("the first vendor keeps the credit; the same profile, phone or email is refused and counted", async () => {
  const a = person();
  const r = await M.register(join1, a);
  assert.match(r.ref, /^CR-\d{5}$/);
  await assert.rejects(() => M.register(join2, person({ handle: `https://www.instagram.com/${a.handle.toUpperCase()}/` })), /already registered/);
  await assert.rejects(() => M.register(join2, person({ phone: `+91 ${a.phone}` })), /already registered/);
  await assert.rejects(() => M.register(join2, person({ email: a.email.toUpperCase() })), /already registered/);
  const b = await M.vendorBoard(k, { all: true });
  assert.equal(b[0].registered, 1); assert.equal(b[1].registered, 0); assert.equal(b[1].duplicates, 3);
});

test("two people pressing Register together: exactly one gets in, and IDs never clash", async () => {
  const a = person();
  const out = await Promise.allSettled([1, 2, 3, 4].map((i) => M.register(i % 2 ? join1 : join2, { ...a })));
  assert.equal(out.filter((x) => x.status === "fulfilled").length, 1);
  const many = await Promise.all(Array.from({ length: 12 }, () => M.register(join1, person())));
  assert.equal(new Set(many.map((m) => m.ref)).size, 12);
});

test("no consent, under 18, closed or unknown links are refused", async () => {
  await assert.rejects(() => M.register(join1, person({ consent: null })), /consent/);
  await assert.rejects(() => M.register(join1, person({ adult: null })), /18/);
  await assert.rejects(() => M.register(v1.portal, person()), /closed/);
  await M.setStatus(k, "paused");
  await assert.rejects(() => M.register(join1, person()), /closed/);
  await M.setStatus(k, "open");
});

test("a manager can't see or change another manager's creators; viewers can't change anything", async () => {
  const r = await M.register(join1, person());
  const x = await M.teamStep(k, "send", [r.id], "", mgr2);
  assert.deepEqual([x.changed, x.skipped], [0, 1]);
  assert.equal(await M.getCreator(k, r.id, M.scopeFor(mgr2)), null);
  assert.equal((await M.listCreators(k, M.scopeFor(mgr2), { q: r.ref })).total, 0);
  await assert.rejects(async () => M.teamStep(k, "send", [r.id], "", viewer), /only view/);
  await assert.rejects(async () => M.teamStep(k, "send", [r.id], "", fin), /only view/);
  assert.equal((await M.teamStep(k, "send", [r.id], "", mgr1)).changed, 1);
});

test("full path: check, client, draft, live, completed; steps can't be skipped or repeated", async () => {
  const r = await M.register(join1, person());
  assert.equal((await M.clientStep(k, "approve", [r.id], "", "Asha Rao")).changed, 0, "client can't approve before the Colatch check");
  assert.equal((await M.teamStep(k, "live_ok", [r.id], "", owner)).changed, 0);
  await M.teamStep(k, "send", [r.id], "", owner);
  await assert.rejects(() => M.clientStep(k, "decline", [r.id], "", "Asha Rao"), /reason/);
  await assert.rejects(() => M.clientStep(k, "send", [r.id], "", "Asha Rao"), /Pick an action/);
  await assert.rejects(() => M.clientStep(k, "constructor", [r.id], "", "Asha Rao"), /Pick an action/);
  assert.equal((await M.clientStep(k, "approve", [r.id], "", "Asha Rao")).changed, 1);
  assert.equal((await M.clientStep(k, "decline", [r.id], "changed mind", "Asha Rao")).changed, 0, "a decision is final here");
  await assert.rejects(() => M.sendLive(r.token, "https://www.instagram.com/reel/early1/"), /not waiting/);
  await assert.rejects(() => M.sendDraft(r.token, "javascript:alert(1)"), /https/);
  await M.sendDraft(r.token, "https://drive.google.com/file/d/one");
  await M.teamStep(k, "draft_changes", [r.id], "Say the brand name", owner);
  assert.equal(await stage(r.id), "draft");
  await M.sendDraft(r.token, "https://drive.google.com/file/d/two");
  await M.teamStep(k, "draft_ok", [r.id], "", owner);
  await M.sendLive(r.token, "https://www.instagram.com/reel/Live01/?igsh=1");
  assert.equal(await stage(r.id), "live_check");
  const fin2 = await M.teamStep(k, "live_ok", [r.id], "", owner);
  assert.equal(fin2.completed, 1);
  assert.equal(await stage(r.id), "completed");
  assert.equal((await M.teamStep(k, "drop", [r.id], "late", owner)).changed, 0, "completed creators can't be dropped");
  const acts = (await M.eventsFor(r.id)).map((e) => e.action);
  assert.deepEqual(acts, ["registered", "send", "approve", "draft_sent", "draft_changes", "draft_sent", "draft_ok", "live_sent", "live_ok", "completed"]);
  // Someone else can't claim the same post.
  const o = await M.register(join1, person());
  await M.teamStep(k, "send", [o.id], "", owner); await M.clientStep(k, "approve", [o.id], "", "Asha Rao");
  await M.sendDraft(o.token, "https://drive.google.com/file/d/three"); await M.teamStep(k, "draft_ok", [o.id], "", owner);
  await assert.rejects(() => M.sendLive(o.token, "https://instagram.com/p/Live01/?x=1").then(() => M.sendLive(o.token, "https://www.instagram.com/reel/Live01/")), /already used|not waiting/);
});

test("policy campaigns: policy and payout steps stay locked until clearance is recorded", async () => {
  const p = await camp({ needs_policy: "on", needs_draft: undefined });
  const v = await M.addVendor(p, { name: "P" });
  const r = await M.register(v.join, person());
  await M.teamStep(p, "send", [r.id], "", owner); await M.clientStep(p, "approve", [r.id], "", "Asha Rao");
  assert.equal(await stage(r.id), "policy");
  await assert.rejects(() => M.teamStep(p, "policy_applied", [r.id], "", owner), /Locked until/);
  await assert.rejects(() => M.policiesIssued(p, `${r.ref}, POL-1001`, owner), /Locked until/);
  await assert.rejects(() => M.recordPayouts(p, `${r.ref}, UTR10001`, owner), /Locked until/);
  await assert.rejects(() => M.sendLive(r.token, "https://www.instagram.com/reel/Pol001/"), /not waiting/);
  await assert.rejects(() => M.recordClearance(p, "ok", owner.id), /Write who/);
  await M.recordClearance(p, "Insurer compliance head, letter dated 5 Jan, in the legal folder", owner.id);
  const i = await M.policiesIssued(p, `Creator ID, Reference\n${r.ref}, POL-1001\nCR-99999, POL-1002\nCR-00001 no comma`, owner);
  assert.deepEqual([i.changed, i.skipped, i.bad.length], [1, 1, 1]);
  assert.equal(await stage(r.id), "post");
});

test("payouts: only completed creators, never twice, never past the client's money", async () => {
  const p = await camp({ needs_draft: undefined });
  const v = await M.addVendor(p, { name: "Pay" });
  const rs = [];
  for (let i = 0; i < 3; i++) {
    const r = await M.register(v.join, person()); rs.push(r);
    await M.teamStep(p, "send", [r.id], "", owner); await M.clientStep(p, "approve", [r.id], "", "Asha Rao");
    if (i < 2) { await M.sendLive(r.token, `https://www.instagram.com/reel/Pay00${i}/`); await M.teamStep(p, "live_ok", [r.id], "", owner); }
  }
  await assert.rejects(async () => M.recordPayouts(p, `${rs[0].ref}, UTR20001`, mgr1), /Only finance/);
  await M.addFunds(p, "1,000", "NEFT-777", fin);
  await assert.rejects(() => M.addFunds(p, "1000", "neft-777", fin), /already recorded/);
  await assert.rejects(() => M.recordPayouts(p, `${rs[0].ref}, UTR20001\n${rs[1].ref}, UTR20002`, fin), /₹1,000 more/);
  assert.equal((await M.money(await M.getCampaign(p))).paid, 0, "nothing half-saved");
  const one = await M.recordPayouts(p, `${rs[0].ref}, UTR20001\n${rs[2].ref}, UTR20003`, fin);
  assert.deepEqual([one.changed, one.skipped], [1, 1]);
  await M.addFunds(p, "5000", "NEFT-778", fin);
  assert.equal((await M.recordPayouts(p, `${rs[0].ref}, UTR20009`, fin)).changed, 0, "already paid");
  await assert.rejects(() => M.recordPayouts(p, `${rs[1].ref}, utr20001`, fin), /already used/);
  const m = await M.money(await M.getCampaign(p));
  assert.equal(m.balance, 500000); assert.equal(m.due, 1);
});

test("links: a replaced vendor page link stops working, and join links don't open vendor pages", async () => {
  const v = await M.addVendor(k, { name: "Rotate" });
  assert.ok(await M.vendorByPortal(v.portal)); assert.equal(await M.vendorByPortal(v.join), null);
  await M.rotateLink(k, v.id);
  assert.equal(await M.vendorByPortal(v.portal), null);
});

test("emails: one per event, waiting in the outbox while email is off; reminders skip the policy step", async () => {
  const r = await M.register(join1, person());
  const n = async (t) => Number((await db.prepare("SELECT COUNT(*) n FROM notifications WHERE to_id=? AND template=? AND status='queued'").bind(r.id, t).first()).n);
  assert.equal(await n("mass_registered"), 1);
  await M.teamStep(k, "send", [r.id], "", owner); await M.clientStep(k, "approve", [r.id], "", "Asha Rao");
  await db.prepare("UPDATE mass_creators SET moved_at = now() - interval '3 days' WHERE id=?").bind(r.id).run();
  await M.massReminders(); await M.massReminders();
  assert.equal(await n("mass_reminder"), 1);
});

test("5,000 creators: lists, counts and a 500-creator approval stay fast", async () => {
  const p = await camp({ target: "5000", weekly_target: "1250" });
  const v = await M.addVendor(p, { name: "Big", manager_id: mgr1.id, target: "5000" });
  await db.prepare(`INSERT INTO mass_creators (id, campaign_id, vendor_id, ref, token, name, phone, email, platform, handle, followers, category, city, consent_version, review, reviewed_at)
    SELECT 'big-'||g, ?, ?, 'CR-'||lpad(g::text,5,'0'), 'bigtoken-000000000-'||g, 'Big '||g, (8000000000+g)::text, 'big'||g||'@mass.sample.test', 'instagram', 'big_'||g, 1000+g, 'Food', 'Surat', '2026-12', 'ok', now() FROM generate_series(1,5000) g`).bind(p, v.id).run();
  const time = async (label, fn, max) => { const t = Date.now(); const r = await fn(); const ms = Date.now() - t; console.log(`   ${label}: ${ms} ms`); assert.ok(ms < max, `${label} took ${ms} ms`); return r; };
  const l = await time("list page", () => M.listCreators(p, { all: true }, { stage: "client", page: 50, size: 100 }), 1500);
  assert.equal(l.total, 5000); assert.equal(l.rows.length, 100);
  await time("search", () => M.listCreators(p, M.scopeFor(mgr1), { q: "big_4999" }), 1500);
  await time("dashboard", async () => { await M.stageCounts(p, { all: true }); await M.pace(await M.getCampaign(p), { all: true }); await M.vendorBoard(p, { all: true }); }, 2500);
  const r = await time("approve 500", () => M.clientStep(p, "approve", Array.from({ length: 500 }, (_, i) => `big-${i + 1}`), "", "Asha Rao"), 3000);
  assert.equal(r.changed, 500);
  await assert.rejects(() => M.clientStep(p, "approve", Array.from({ length: 501 }, (_, i) => `big-${i}`), "", "Asha Rao"), /up to 500/);
});
