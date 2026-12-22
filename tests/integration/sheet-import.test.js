// Sheet import (lib/net/sheetImport.ts) and the WhatsApp message link.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
let db, I; const row = (h) => db.prepare("SELECT * FROM creators WHERE handle=?").bind(h).first();
before(async () => { ({ db } = await import("@/lib/net/db")); I = await import("@/lib/net/sheetImport"); });
after(async () => { const { closeDb } = await import("@/lib/net/db"); await closeDb(); });
test("adds, fills gaps, keeps Instagram's numbers, skips removed, blacklisted, repeated and broken rows", async () => {
  await db.prepare("INSERT INTO creators (id,handle,name,city,phone,followers,last_synced_at) VALUES ('si1','si_live','Live','Surat','111',9000,'2026-12-01'),('si2','si_black','B','Surat','222',1,NULL)").run();
  await db.prepare("UPDATE creators SET status='blacklisted' WHERE id='si2'").run();
  const D = await import("@/lib/net/discovery"); await D.removeAndBlock("instagram", "si_gone", "asked");
  const r = await I.importCreators([{ handle: "@SI_Live", followers: "1.2L", city: "Pune" }, { handle: "https://instagram.com/si_new/?x=1", name: 'O"Neil \\ {x}, "y"', followers: "85K", engagement_rate: "3.2%", rate_reel: "₹25,000" }, { handle: "si_new", city: "Agra" }, { handle: "si_black", name: "Z" }, { handle: "si_gone" }, { handle: "not a handle" }]);
  assert.deepEqual(r, { read: 6, added: 1, updated: 1, bad: 1, repeats: 1, removed: 1, blacklisted: 1 });
  const l = await row("si_live"); assert.deepEqual([l.followers, l.city, l.phone, l.name], [9000, "Pune", "111", "Live"]);
  const n = await row("si_new"); assert.deepEqual([n.name, n.followers, n.city, n.engagement_rate, n.rate_reel, n.tier, n.source], ['O"Neil \\ {x}, "y"', 85000, "Agra", 3.2, 25000, "Micro", "csv"]);
  assert.equal((await row("si_black")).name, "B"); assert.equal(await row("si_gone"), null);
  assert.match(I.importMessage(r), /1 who asked to be removed/);
});
test("5,000 rows go in fast; more is refused in full", async () => {
  const rows = Array.from({ length: 5000 }, (_, i) => ({ handle: `si_bulk_${i}`, name: `B ${i}`, followers: String(i) })); const t = Date.now();
  assert.equal((await I.importCreators(rows)).added, 5000); console.log(`   5,000 rows: ${Date.now() - t} ms`); assert.ok(Date.now() - t < 8000);
  await db.prepare("DELETE FROM creators WHERE handle LIKE 'si\\_bulk\\_%'").run();
  await assert.rejects(() => I.importCreators([...rows, { handle: "x_1" }]), /up to 5,000/);
});
test("WhatsApp link: right number and message, nothing for rejected or deleted people", async () => {
  const { whatsappLink } = await import("@/lib/net/mass"); const m = { phone: "9876543210", name: "Asha", ref: "CR-00001", token: "tok", stage: "draft" };
  const u = new URL(whatsappLink(m, "Pilot", "https://s.test")); assert.equal(u.pathname, "/919876543210"); assert.match(u.searchParams.get("text"), /send your draft[\s\S]*https:\/\/s\.test\/mc\/me\/tok/);
  assert.equal(whatsappLink({ ...m, stage: "rejected" }, "P", ""), null); assert.equal(whatsappLink({ ...m, phone: "deleted-1" }, "P", ""), null);
});
test("migration 16 tidies imported creators only, never people who joined", async () => {
  const { MIGRATIONS } = await import("@/lib/net/schema"); const run = async () => { for (const s of MIGRATIONS.find((m) => m.version === 16).statements) await db.prepare(s).run(); };
  await db.prepare("INSERT INTO creators (id,handle,name,city,source) VALUES ('t1','t_one','𝑯𝒊𝒏𝒂','Kannad','csv'),('t2','t_two','B','Mumbai / Delhi','csv'),('t3','t_three','C','Mumbai / Delhi','signup'),('t4','t_four','D','Mumbai / Delhi','csv')").run();
  await db.prepare("INSERT INTO creator_accounts (id,email,password_hash,salt,creator_id) VALUES ('ta4','t4@x.test','h','s','t4')").run();
  await run(); await run();
  const g = async (h) => { const r = await row(h); return [r.name, r.city, r.language]; };
  assert.deepEqual(await g("t_one"), ["Hina", null, "Kannada"]); assert.deepEqual(await g("t_two"), ["B", "Mumbai, Delhi", null]);
  assert.equal((await g("t_three"))[1], "Mumbai / Delhi"); assert.equal((await g("t_four"))[1], "Mumbai / Delhi");
});
