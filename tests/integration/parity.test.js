// Feature parity against a real Postgres: GST invoices, contracts, Shopify attribution, Razorpay, API keys.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";

let db, I, K, SH, PAY, API;
before(async () => {
  process.env.SETTINGS_ENCRYPTION_KEY = process.env.SETTINGS_ENCRYPTION_KEY || "test-settings-key-0123456789abcdef0123456789";
  process.env.RAZORPAY_WEBHOOK_SECRET = "whsec-test-123";
  ({ db } = await import("@/lib/net/db"));
  await (await import("@/lib/net/db")).ensureSchema();
  I = await import("@/lib/net/invoices");
  K = await import("@/lib/net/contracts");
  SH = await import("@/lib/net/shopify");
  PAY = await import("@/lib/net/payments");
  API = await import("@/lib/net/apikeys");
  await db.prepare("INSERT INTO campaigns (id, slug, title, brand, status, share_token, client_email) VALUES ('pp-k1','pp-k1','Launch','Brand P','open','tok-pp1','buyer@brandp.in')").run();
  await db.prepare("INSERT INTO creators (id, handle, name, city, followers, status) VALUES ('pp-c1','pp_priya','Priya','Delhi',90000,'new')").run();
  for (const id of ["pp-d1", "pp-d2", "pp-d3"]) {
    await db.prepare("INSERT INTO creator_deals (id, creator_id, campaign_id, brand, deliverable, fee, stage, track_code) VALUES (?,?,?,?,?,?,?,?)").bind(id, "pp-c1", "pp-k1", "Brand P", "1 Reel", 100000, "negotiating", id.toUpperCase().replace(/-/g, "")).run();
  }
});
after(async () => { const { closeDb } = await import("@/lib/net/db"); await closeDb(); });

const buyer = { name: "Brand P Pvt Ltd", gstin: "27AAPFU0939F1ZV", address: "Andheri East, Mumbai 400069" };

test("invoices wait for Colatch's details, then number in order, one live invoice per deal", async () => {
  await assert.rejects(I.issueDealInvoice("pp-d1", buyer, "t@x"), /Admin › Invoicing/);
  await I.saveProfile({ name: "Colatch Media Pvt Ltd", gstin: "", state: "07", address: "Connaught Place, New Delhi 110001", upi: "colatch@icici" });
  await assert.rejects(I.issueDealInvoice("pp-d1", buyer, "t@x"), /GSTIN/, "no GSTIN, no tax invoice");
  const g = "07AAPFU0939F1Z"; let check = null;
  for (const c of "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ") if (I.cleanGstin(g + c)) check = g + c;
  await I.saveProfile({ name: "Colatch Media Pvt Ltd", gstin: check, address: "Connaught Place, New Delhi 110001" });
  const a = await I.issueDealInvoice("pp-d1", buyer, "t@x");
  const b = await I.issueDealInvoice("pp-d2", buyer, "t@x");
  const fy = I.fyLabel();
  assert.equal(a.number, `CLT/${fy}/0001`);
  assert.equal(b.number, `CLT/${fy}/0002`);
  await assert.rejects(I.issueDealInvoice("pp-d1", buyer, "t@x"), /already has invoice/);
  const inv = await db.prepare("SELECT * FROM invoices WHERE id=?").bind(a.id).first();
  assert.equal(Number(inv.igst_paise), 270000, "Delhi to Maharashtra is IGST");
  assert.equal(Number(inv.total_paise), 10000000 + 1500000 + 270000);
  const camp = await db.prepare("SELECT bill_gstin FROM campaigns WHERE id='pp-k1'").first();
  assert.equal(camp.bill_gstin, buyer.gstin, "billing details remembered on the campaign");
  await I.cancelInvoice(a.id, "Wrong address");
  const c = await I.issueDealInvoice("pp-d1", buyer, "t@x");
  assert.equal(c.number, `CLT/${fy}/0003`, "a cancelled number is never reused");
});

test("contracts: three signatures complete it; a terms change blocks signing", async () => {
  const k1 = await K.issueContract("pp-d3", "t@x");
  assert.equal(k1.version, 1);
  let k = await K.contractFor("pp-d3");
  assert.match(k.body, /1 Reel/);
  assert.ok(k.sigs.creator.token && k.sigs.brand.token && !k.sigs.colatch.token);
  await assert.rejects(K.sign(k.id, "creator", { name: "Pr", email: "p@x.in", agree: "yes" }), /full name/);
  await assert.rejects(K.sign(k.id, "creator", { name: "Priya Sharma", email: "p@x.in", agree: "" }), /Tick/);
  await assert.rejects(K.sign(k.id, "creator", { name: "Priya Sharma", email: "p@x.in", agree: "yes" }, "wrong-token"), /not valid/);
  await K.sign(k.id, "creator", { name: "Priya Sharma", email: "p@x.in", agree: "yes", ip: "1.2.3.4" }, k.sigs.creator.token);
  await assert.rejects(K.sign(k.id, "creator", { name: "Priya Sharma", email: "p@x.in", agree: "yes" }, k.sigs.creator.token), /Already signed/);
  await K.sign(k.id, "brand", { name: "Ravi Brand", email: "ravi@brandp.in", agree: "yes" }, k.sigs.brand.token);
  const r = await K.sign(k.id, "colatch", { name: "Team Colatch", email: "t@colatch.com", agree: "yes" });
  assert.equal(r.complete, true);
  k = await K.contractFor("pp-d3");
  assert.equal(k.status, "signed");

  // New version, then the fee changes: signing is refused until a new version is issued.
  const k2 = await K.issueContract("pp-d3", "t@x");
  assert.equal(k2.version, 2);
  await db.prepare("UPDATE creator_deals SET fee=120000 WHERE id='pp-d3'").run();
  const v2 = await K.contractFor("pp-d3");
  assert.equal(await K.contractCurrent(v2), false);
  await assert.rejects(K.sign(v2.id, "creator", { name: "Priya Sharma", email: "p@x.in", agree: "yes" }, v2.sigs.creator.token), /terms changed/);
  const k3 = await K.issueContract("pp-d3", "t@x");
  const old = await db.prepare("SELECT status FROM deal_contracts WHERE id=?").bind(v2.id).first();
  assert.equal(old.status, "void");
  assert.match((await K.contractFor("pp-d3")).body, /₹1,20,000/);
  assert.equal(k3.version, 3);
});

test("Shopify: a signed order with a creator's code counts once; bad signatures count nothing", async () => {
  await SH.saveShopSecret("pp-k1", "shpss_0123456789abcdef", "brandp.myshopify.com");
  const body = JSON.stringify({ id: 555001, total_price: "1499.00", currency: "INR", discount_codes: [{ code: "ppd2" }] });
  const good = await SH.hmacBase64("shpss_0123456789abcdef", body);
  assert.equal((await SH.handleOrder("pp-k1", body, "bad")).status, 401);
  assert.equal((await SH.handleOrder("pp-k1", body, good)).note, "counted");
  assert.equal((await SH.handleOrder("pp-k1", body, good)).note, "already counted");
  const d = await db.prepare("SELECT orders, sales_value FROM creator_deals WHERE id='pp-d2'").first();
  assert.equal(Number(d.orders), 1);
  assert.equal(Number(d.sales_value), 1499);
  const other = JSON.stringify({ id: 555002, total_price: "99", discount_codes: [{ code: "SOMEONEELSE" }] });
  assert.equal((await SH.handleOrder("pp-k1", other, await SH.hmacBase64("shpss_0123456789abcdef", other))).note, "code not on this campaign");
});

test("Razorpay: a verified paid link records the brand payment once, through the deal rules", async () => {
  await db.prepare("INSERT INTO payment_requests (id, deal_id, provider, amount_paise, link_id, url, created_by) VALUES ('pp-r1','pp-d2','razorpay',11770000,'plink_TEST1','https://rzp.io/i/x','t@x')").run();
  const ev = JSON.stringify({ event: "payment_link.paid", payload: { payment_link: { entity: { id: "plink_TEST1", amount_paid: 11770000 } }, payment: { entity: { id: "pay_TEST1", amount: 11770000 } } } });
  assert.equal((await PAY.handleRazorpay(ev, "nope")).status, 401);
  const sig = await PAY.hmacHex("whsec-test-123", ev);
  assert.equal((await PAY.handleRazorpay(ev, sig)).note, "recorded");
  assert.equal((await PAY.handleRazorpay(ev, sig)).note, "already recorded");
  const d = await db.prepare("SELECT pay_status, brand_paid_paise FROM creator_deals WHERE id='pp-d2'").first();
  assert.equal(d.pay_status, "funded");
  assert.equal(Number(d.brand_paid_paise), 11770000);
  const l = await db.prepare("SELECT utr, method, actor_id FROM finance_ledger WHERE deal_id='pp-d2'").first();
  assert.deepEqual([l.utr, l.method, l.actor_id], ["pay_TEST1", "razorpay", "razorpay-webhook"]);
});

test("API keys: shown once, checked by hash, revocable, rate limited", async () => {
  const { id, key } = await API.createKey("Zapier", "t@x");
  const req = (k) => new Request("https://x.test/api/v1/deals", { headers: k ? { authorization: `Bearer ${k}` } : {} });
  assert.equal((await API.authorize(req(null))).status, 401);
  assert.equal((await API.authorize(req(key))).ok, true);
  const row = await db.prepare("SELECT key_hash, prefix FROM api_keys WHERE id=?").bind(id).first();
  assert.notEqual(row.key_hash, key, "the key itself is never stored");
  for (let i = 0; i < API.RATE_PER_MINUTE; i++) await API.authorize(req(key));
  assert.equal((await API.authorize(req(key))).status, 429);
  await API.revokeKey(id);
  assert.equal((await API.authorize(req(key))).status, 401);
});

test("housekeeping removes only old throwaway rows", async () => {
  const { housekeeping } = await import("@/lib/net/jobs");
  await db.prepare("INSERT INTO api_calls (key_id, minute, n) VALUES ('hk', '2020-01-01T00:00', 1), ('hk', ?, 1)").bind(new Date().toISOString().slice(0, 16)).run();
  await db.prepare("INSERT INTO oauth_states (state, creator_id, created_at) VALUES ('hk-old','c', now() - interval '2 hours'), ('hk-new','c', now())").run();
  await db.prepare("INSERT INTO app_errors (source, message, at) VALUES ('hk','old', now() - interval '100 days'), ('hk','new', now())").run();
  const out = await housekeeping();
  assert.match(out, /rate-limit counters/);
  assert.equal(Number((await db.prepare("SELECT COUNT(*) n FROM api_calls WHERE key_id='hk'").first()).n), 1);
  assert.equal(Number((await db.prepare("SELECT COUNT(*) n FROM oauth_states WHERE state LIKE 'hk-%'").first()).n), 1);
  assert.equal(Number((await db.prepare("SELECT COUNT(*) n FROM app_errors WHERE source='hk'").first()).n), 1);
  const ledger = Number((await db.prepare("SELECT COUNT(*) n FROM finance_ledger").first()).n);
  await housekeeping();
  assert.equal(Number((await db.prepare("SELECT COUNT(*) n FROM finance_ledger").first()).n), ledger, "money is never touched");
});

test("discovery plan: loads once, waits without a Claude key, respects the team limit", async () => {
  const P = await import("@/lib/net/discoveryPlan");
  const D = await import("@/lib/net/discovery");
  assert.equal(await P.loadPlan("admin-1"), 80);
  assert.equal(await P.loadPlan("admin-1"), 0, "loading again adds nothing");
  const r = await P.runNext("admin-1");
  assert.equal(r.state, "stopped");
  assert.match(r.message, /Claude key/);
  const s = await P.planStatus();
  assert.deepEqual([s.total, s.queued, s.done], [80, 80, 0], "the brief went back to the queue");
  // Plan runs skip the per-person limit but not the team limit. Start from an empty day.
  await db.prepare("DELETE FROM discovery_runs").run();
  for (let i = 0; i < 6; i++) await db.prepare("INSERT INTO discovery_runs (id, brief, requested_by, state) VALUES (?, 'x', 'admin-1', 'done')").bind(`pl-${i}`).run();
  assert.match(await D.runBlocked("admin-1"), /Your 5 searches/);
  assert.equal(await D.runBlocked("admin-1", db, { plan: true }), null);
  await D.setTeamCap(15);
  for (let i = 6; i < 16; i++) await db.prepare("INSERT INTO discovery_runs (id, brief, requested_by, state) VALUES (?, 'x', 'admin-2', 'done')").bind(`pl-${i}`).run();
  assert.match(await D.runBlocked("admin-1", db, { plan: true }), /team's 15 searches/);
  await D.setTeamCap(40);
  assert.equal(await D.teamCap(), 40);
  assert.equal(await D.runBlocked("admin-1", db, { plan: true }), null, "a higher limit lets the plan carry on");
  await assert.rejects(D.setTeamCap(1000));
});
