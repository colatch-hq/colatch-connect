// Feature-parity helpers: GST invoices, contracts, post links, disclosure, Shopify codes, UPI links, Instagram audience.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanGstin, computeInvoice, amountInWords, fyLabel, invoiceNumber, cleanBuyer } from "@/lib/net/invoices";
import { contractBody, contractTerms } from "@/lib/net/contracts";
import { parsePostUrl, disclosureOf } from "@/lib/net/posttrack";
import { codesOf, hmacBase64, safeEqual } from "@/lib/net/shopify";
import { upiLink, hmacHex } from "@/lib/net/payments";
import { toAudience } from "@/lib/net/igconnect";

test("GSTIN: format, state code and check digit", () => {
  assert.equal(cleanGstin("27aapfu0939f1zv"), "27AAPFU0939F1ZV");
  assert.equal(cleanGstin("27AAPFU0939F1ZW"), null, "wrong check digit");
  assert.equal(cleanGstin("99AAPFU0939F1ZV"), null, "no such state");
  assert.equal(cleanGstin("27AAPFU0939F1Z"), null, "too short");
});

test("invoice tax: CGST+SGST inside Colatch's state, IGST across states; creator fee is not taxed", () => {
  const q = { creatorFee: 100000, pct: 15, colatch: 15000, gstOnCreator: 0 };
  const intra = computeInvoice(q, "07", "07", "998361", "Priya");
  assert.equal(intra.taxable, 1500000);
  assert.equal(intra.cgst, 135000);
  assert.equal(intra.sgst, 135000);
  assert.equal(intra.igst, 0);
  assert.equal(intra.total, 1500000 + 270000 + 10000000);
  const inter = computeInvoice(q, "07", "27", "998361", "Priya");
  assert.equal(inter.igst, 270000);
  assert.equal(inter.cgst + inter.sgst, 0);
  const reg = computeInvoice({ ...q, gstOnCreator: 18000 }, "07", "27", "998361", "Priya");
  assert.equal(reg.lines.length, 3);
  assert.equal(reg.taxable, 1500000, "creator's GST is passed through, not taxed again");
});

test("amount in words, Indian style", () => {
  assert.equal(amountInWords(13270000), "Rupees One Lakh Thirty Two Thousand Seven Hundred Only");
  assert.equal(amountInWords(12345678950), "Rupees Twelve Crore Thirty Four Lakh Fifty Six Thousand Seven Hundred Eighty Nine and Paise Fifty Only");
  assert.equal(amountInWords(100), "Rupees One Only");
});

test("financial year and invoice numbers", () => {
  assert.equal(fyLabel(new Date("2026-12-12T10:00:00Z")), "26-27");
  assert.equal(fyLabel(new Date("2027-03-31T17:00:00Z")), "26-27", "still 31 March in India");
  assert.equal(fyLabel(new Date("2027-03-31T19:00:00Z")), "27-28", "1 April in India");
  assert.equal(invoiceNumber("26-27", 7), "CLT/26-27/0007");
  assert.ok(invoiceNumber("26-27", 9999).length <= 16, "GST allows 16 characters");
});

test("buyer details: state comes from the GSTIN, junk is refused", () => {
  assert.equal(cleanBuyer({ name: "Brand Pvt Ltd", gstin: "27AAPFU0939F1ZV", address: "Andheri, Mumbai" }).state, "27");
  assert.throws(() => cleanBuyer({ name: "Brand", gstin: "27AAPFU0939F1ZX", address: "Mumbai 1" }), /not valid/);
  assert.throws(() => cleanBuyer({ name: "Brand", address: "Mumbai 1" }), /state/);
});

test("contract text is the same for the same terms and says the key terms", () => {
  const t = contractTerms({ brand: "Lohri Co", deliverable: "1 Reel + 2 Stories", fee: 45000, revisions_included: 2, go_live_date: "2027-01-13", usage_channels: "Paid ads (Meta)", usage_months: 3 }, {});
  const a = contractBody(t, { creator: "Priya", handle: "@priya", brand: "Lohri Co" }, 1);
  assert.equal(a, contractBody(t, { creator: "Priya", handle: "@priya", brand: "Lohri Co" }, 1));
  assert.match(a, /1 Reel \+ 2 Stories/);
  assert.match(a, /₹45,000/);
  assert.match(a, /13 January 2027/);
  assert.match(a, /Paid ads \(Meta\) for 3 months/);
  assert.match(a, /ASCI/);
});

test("post links: Instagram and YouTube in their usual shapes", () => {
  assert.deepEqual(parsePostUrl("https://www.instagram.com/reel/C9xYz12AbcD/?igsh=abc"), { platform: "instagram", code: "C9xYz12AbcD" });
  assert.deepEqual(parsePostUrl("https://instagram.com/priya/p/ABCDE12345/"), { platform: "instagram", code: "ABCDE12345" });
  assert.deepEqual(parsePostUrl("https://youtu.be/dQw4w9WgXcQ?t=3"), { platform: "youtube", id: "dQw4w9WgXcQ" });
  assert.deepEqual(parsePostUrl("https://www.youtube.com/shorts/dQw4w9WgXcQ"), { platform: "youtube", id: "dQw4w9WgXcQ" });
  assert.equal(parsePostUrl("https://example.com/x"), null);
  assert.equal(parsePostUrl("not a link"), null);
});

test("ASCI disclosure check on captions", () => {
  assert.equal(disclosureOf("Loving this serum #ad #skincare"), "ok");
  assert.equal(disclosureOf("In partnership with @brand"), "ok");
  assert.equal(disclosureOf("Loving this serum #skincare #adorable"), "missing");
  assert.equal(disclosureOf(null), "unknown");
});

test("Shopify: discount codes and utm_content become track codes; signatures compare safely", async () => {
  assert.deepEqual(codesOf({ discount_codes: [{ code: "priya-15" }], landing_site: "/products/x?utm_content=PRI7K" }), ["PRIYA15", "PRI7K"]);
  assert.deepEqual(codesOf({}), []);
  const sig = await hmacBase64("secret-123", '{"id":1}');
  assert.ok(safeEqual(sig, await hmacBase64("secret-123", '{"id":1}')));
  assert.ok(!safeEqual(sig, await hmacBase64("secret-124", '{"id":1}')));
  assert.equal((await hmacHex("k", "b")).length, 64);
});

test("UPI link has the exact amount and refuses a bad UPI ID", () => {
  const u = upiLink("colatch@icici", "Colatch Media", 13270000, "Brand deal 1234");
  assert.match(u, /^upi:\/\/pay\?pa=colatch%40icici&pn=Colatch%20Media&am=132700\.00&cu=INR&tn=Brand%20deal%201234$/);
  assert.equal(upiLink("not-a-vpa", "X", 100, "n"), null);
  assert.equal(upiLink("a@b", "X", 0, "n"), null);
});

test("Instagram follower demographics become percentages in the app's bands", () => {
  const a = toAudience({
    age: [["18-24", 500], ["25-34", 300], ["45-54", 100], ["65+", 100]],
    gender: [["F", 600], ["M", 380], ["U", 20]],
    city: [["Mumbai, Maharashtra", 300], ["Pune, Maharashtra", 100], ["Delhi, Delhi", 200]],
  });
  assert.equal(a.age["18-24"], 50);
  assert.equal(a.age["45+"], 20);
  assert.deepEqual(a.gender, { women: 60, men: 38, other: 2 });
  assert.equal(a.cities[0].name, "Mumbai");
  assert.equal(a.top_city, "Mumbai");
  assert.equal(toAudience({}), null);
});

test("time budget: stops starting work when time is up, runs a few at a time", async () => {
  const { withBudget } = await import("@/lib/net/posttrack");
  let running = 0, peak = 0;
  const slow = async () => { running++; peak = Math.max(peak, running); await new Promise((r) => setTimeout(r, 40)); running--; return true; };
  const r = await withBudget(Array.from({ length: 50 }, (_, i) => i), slow, 100, 4);
  assert.ok(peak <= 4, "never more than 4 at once");
  assert.ok(r.ok >= 4 && r.ok < 50, `stopped early (${r.ok} done)`);
  assert.equal(r.ok + r.failed + r.left, 50);
  const bad = await withBudget([1, 2], async () => { throw new Error("x"); }, 1000);
  assert.equal(bad.failed, 2, "a throwing item counts as failed, the rest carry on");
});

test("discovery plan: 80 distinct briefs, each a valid search", async () => {
  const { PLAN_BRIEFS } = await import("@/lib/net/discoveryPlan");
  assert.equal(PLAN_BRIEFS.length, 80);
  assert.equal(new Set(PLAN_BRIEFS).size, 80, "no duplicates");
  for (const b of PLAN_BRIEFS) assert.ok(b.length >= 20 && b.length <= 300, b);
  assert.ok(PLAN_BRIEFS.every((b) => !/instagram\.com|scrape/i.test(b)));
});

test("list import: CSV parsing and row checks", async () => {
  const { parseCsv, cleanRow } = await import("@/lib/net/discoveryImport");
  assert.deepEqual(parseCsv('a,b\n"x, y","he said ""hi"""\r\n'), [["a", "b"], ["x, y", 'he said "hi"']]);
  const ok = cleanRow({ platform: "Instagram", handle: "@Priya.Fit", source_url: "https://example.com/list", name: "Priya" });
  assert.equal(ok.ok, true);
  assert.equal(ok.row.handle, "priya.fit");
  assert.equal(cleanRow({ platform: "instagram", handle: "priya", source_url: "https://www.instagram.com/priya" }).why, "source", "an Instagram page is not a source");
  assert.equal(cleanRow({ platform: "tiktok", handle: "x", source_url: "https://e.com" }).why, "platform");
  assert.equal(cleanRow({ platform: "youtube", handle: "https://www.youtube.com/@TechBurner", source_url: "https://e.com" }).row.handle, "techburner");
});
