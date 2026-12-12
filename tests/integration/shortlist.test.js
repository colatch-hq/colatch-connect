// Team bulk shortlisting into a campaign (lib/net/shortlist.ts).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";

let db, S;
before(async () => {
  ({ db } = await import("@/lib/net/db"));
  S = await import("@/lib/net/shortlist");
  const { ensureSchema } = await import("@/lib/net/db");
  await ensureSchema();
  await db.prepare("INSERT INTO campaigns (id, slug, title, brand, talent_types, city, status, share_token) VALUES ('sl-k1','sl-k1','Lohri','Brand X','Dancer','Delhi','open','tok-sl1')").run();
  await db.prepare("INSERT INTO campaigns (id, slug, title, status, share_token) VALUES ('sl-k2','sl-k2','Old','closed','tok-sl2')").run();
  for (const [id, h, st] of [["sl-c1", "sl_dancer1", "new"], ["sl-c2", "sl_dancer2", "new"], ["sl-c3", "sl_banned", "blacklisted"], ["sl-c4", "sl_applied", "new"], ["sl-c5", "sl_rejected", "new"]]) {
    await db.prepare("INSERT INTO creators (id, handle, name, skills, city, followers, status) VALUES (?,?,?,?,?,?,?)").bind(id, h, h, "Dancer", "Delhi", 80000, st).run();
  }
  await db.prepare("INSERT INTO campaign_applications (id, campaign_id, creator_id, handle, status) VALUES ('sl-a4','sl-k1','sl-c4','sl_applied','new')").run();
  await db.prepare("INSERT INTO campaign_applications (id, campaign_id, creator_id, handle, status) VALUES ('sl-a5','sl-k1','sl-c5','sl_rejected','rejected')").run();
});
after(async () => { const { closeDb } = await import("@/lib/net/db"); await closeDb(); });

test("ticked creators go onto the shortlist; applicants move up; rejections and blacklist are left alone", async () => {
  const r = await S.addToShortlist("sl-k1", ["sl-c1", "sl-c2", "sl-c3", "sl-c4", "sl-c5", "sl-c1"], "t-1");
  assert.deepEqual({ added: r.added, moved: r.moved, already: r.already, skipped: r.skipped }, { added: 2, moved: 1, already: 1, skipped: 1 });
  const rows = (await db.prepare("SELECT handle, status, match_score, team_note FROM campaign_applications WHERE campaign_id='sl-k1' ORDER BY handle").all()).results;
  const by = Object.fromEntries(rows.map((x) => [x.handle, x]));
  assert.equal(by.sl_dancer1.status, "shortlisted");
  assert.ok(by.sl_dancer1.match_score > 0, "scored like an applicant");
  assert.equal(by.sl_dancer1.team_note, null, "client-facing note left for the team to write");
  assert.equal(by.sl_applied.status, "shortlisted");
  assert.equal(by.sl_rejected.status, "rejected");
  assert.equal(by.sl_banned, undefined);
  assert.match(S.shortlistMessage(r), /2 added, 1 applicant moved to the shortlist, 1 already on it, 1 skipped/);
});

test("running it again adds nothing twice", async () => {
  const r = await S.addToShortlist("sl-k1", ["sl-c1", "sl-c2"], "t-1");
  assert.equal(r.added, 0);
  assert.equal(r.already, 2);
  const n = await db.prepare("SELECT COUNT(*) n FROM campaign_applications WHERE campaign_id='sl-k1'").first();
  assert.equal(Number(n.n), 4);
});

test("closed campaigns and empty picks are refused", async () => {
  await assert.rejects(() => S.addToShortlist("sl-k2", ["sl-c1"], "t-1"), /closed/);
  await assert.rejects(() => S.addToShortlist("sl-k1", [], "t-1"), /Tick at least one/);
  await assert.rejects(() => S.addToShortlist("nope", ["sl-c1"], "t-1"), /Pick a campaign/);
});

test("only open and pending campaigns are offered", async () => {
  const t = await S.shortlistTargets();
  assert.ok(t.some((x) => x.id === "sl-k1"));
  assert.ok(!t.some((x) => x.id === "sl-k2"));
});
