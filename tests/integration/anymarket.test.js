// Campaigns for any market: own step and approver names, who qualifies, own questions, and search with missing details.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
let db, M, F, A; const owner = { id: "am-o", role: "owner" }; let seq = 0;
const person = (o = {}) => { const n = ++seq; return { name: `Any ${n}`, phone: String(9400000000 + n), email: `a${n}@any.test`, platform: "instagram", handle: `any_${n}`, followers: "12000", category: "Fashion & beauty", city: "Surat", language: "Gujarati, Hindi", adult: "on", consent: "on", ...o }; };
const camp = async (o = {}) => { const k = await M.createCampaign({ title: "Any", target: "10", starts_on: "2026-12-01", ends_on: "2027-02-28", needs_draft: "on", ...o }, "am-o"); await M.setStatus(k, "open"); return { k, v: await M.addVendor(k, { name: "V" }) }; };
before(async () => { ({ db } = await import("@/lib/net/db")); M = await import("@/lib/net/mass"); F = await import("@/lib/net/fit"); A = await import("@/lib/net/aisearch");
  await db.prepare("INSERT INTO team_users (id, email, name, password_hash, salt, role) VALUES ('am-o','am-o@x.test','o','login-disabled','none','owner') ON CONFLICT DO NOTHING").run(); });
after(async () => { await (await import("@/lib/net/db")).closeDb(); });

test("a skincare campaign uses its own words and needs no legal lock", async () => {
  const { k, v } = await camp({ step: "Product delivered", approver: "Legal team" }); const c = await M.getCampaign(k);
  assert.equal(M.lockedWhy(c), null); assert.equal(M.stageLabel("policy", c), "Product delivered: pending"); assert.equal(M.stageLabel("insurer", c), "With Legal team");
  for (const s of ["policy_applied", "policy_failed", "insurer_ok", "insurer_changes"]) assert.doesNotMatch(M.actionLabel(s, c), /insur|polic/i);
  const r = await M.register(v.join, person()); await M.teamStep(k, "send", [r.id], "", owner); await M.clientStep(k, "approve", [r.id], "", "Asha Rao"); assert.equal((await M.policiesIssued(k, `${r.ref}, AWB1`, owner)).changed, 1); assert.equal((await M.getCreator(k, r.id, { all: true })).stage, "draft");
});
test("insurance, loans and investments always stay locked until cleared", async () => {
  for (const o of [{ step: "Insurance policy" }, { step: "App installed", title: "Personal loan app" }, { step: "Account opened", brief: "Start a mutual fund SIP" }, { needs_policy: "on" }]) assert.match(M.lockedWhy(await M.getCampaign((await camp(o)).k)), /Locked/);
  assert.equal(M.lockedWhy(await M.getCampaign((await camp({ step: "Store visited" })).k)), null); assert.match(M.lockedWhy(await M.getCampaign((await camp({ step: "Store visited", step_gate: "on" })).k)), /Locked/);
});
test("own questions: checked, private ones refused", () => {
  const q = F.readQuestions({ q0_label: "Skin type", q0_type: "choice", q0_options: "Oily, Dry", q0_good: "oily", q0_required: "on", q1_label: "Reels last month", q1_type: "number", q1_good: "5+", q2_label: "", q3_label: "Do you use online banking?", q3_type: "yesno", q3_good: "Yes" });
  assert.equal(q.length, 3); assert.deepEqual(q[0].options, ["Oily", "Dry"]);
  for (const bad of ["Aadhaar number", "Your PAN", "Bank account number", "Any health condition?", "Your religion", "UPI ID"]) assert.throws(() => F.readQuestions({ q0_label: bad }), /can't be asked/);
  assert.throws(() => F.readQuestions({ q0_label: "x", q0_type: "choice", q0_options: "one" }), /two answers/); assert.throws(() => F.readQuestions({ q0_label: "x", q0_type: "choice", q0_options: "a,b", q0_good: "c" }), /one of its choices/);
  assert.throws(() => F.readAnswers(q, {}), /Skin type/); assert.throws(() => F.readAnswers(q, { [`a_${q[0].id}`]: "Oily", [`a_${q[1].id}`]: "many" }), /number/); assert.throws(() => F.readAnswers(q, { [`a_${q[0].id}`]: "Purple" }), /Skin type/);
});
test("fit gives a reason, and unknown is never a no", () => {
  const r = { min: 5000, places: ["Gujarat", "Mumbai"], languages: ["Gujarati"], topics: ["Food"] }, m = { followers: 9000, city: "Surat", state: "Gujarat", language: "Hindi, Gujarati", category: "Food", platform: "instagram" };
  assert.deepEqual(F.fitOf(r, [], m), { fit: "yes", misses: "" });
  assert.match(F.fitOf(r, [], { ...m, followers: 4000 }).misses, /under 5,000/); assert.deepEqual(F.fitOf(r, [], { ...m, state: null }), { fit: "check", misses: "state not given" });
  assert.equal(F.fitOf(r, [], { ...m, state: "Kerala", city: "Kochi" }).fit, "no"); assert.equal(F.fitOf(r, [], { ...m, language: null }).fit, "check"); assert.equal(F.fitOf({ places: ["Bombay"] }, [], { ...m, city: "mumbai", state: "" }).fit, "yes");
  const q = [{ id: "n", label: "Reels", type: "number", good: "5-10" }, { id: "y", label: "Car", type: "yesno", good: "Yes" }]; assert.equal(F.fitOf({}, q, { answers: { n: "7", y: "Yes" } }).fit, "yes"); assert.equal(F.fitOf({}, q, { answers: { n: "11", y: "Yes" } }).fit, "no"); assert.equal(F.fitOf({}, q, { answers: { n: "7" } }).fit, "check");
  assert.equal(F.fitOf({}, [], m).fit, "yes");
});
test("sign-ups are sorted, sorted again when the rules change, filtered, and erased with the person", async () => {
  const { k, v } = await camp(); await M.saveWho(k, { r_min: "10,000", r_topics: ["Fashion & beauty"], q0_label: "Do you own a car?", q0_type: "yesno", q0_good: "Yes", q0_required: "on" });
  const q = F.parse((await M.getCampaign(k)).questions, [])[0], a = `a_${q.id}`;
  await assert.rejects(() => M.register(v.join, person()), /own a car/);
  const y = await M.register(v.join, person({ [a]: "Yes" })), n = await M.register(v.join, person({ [a]: "No" })), s = await M.register(v.join, person({ [a]: "Yes", followers: "900" }));
  const fit = async (id) => (await M.getCreator(k, id, { all: true })).fit; assert.deepEqual([await fit(y.id), await fit(n.id), await fit(s.id)], ["yes", "no", "no"]);
  assert.equal((await M.listCreators(k, { all: true }, { fit: "yes" })).total, 1);
  assert.equal(await M.saveWho(k, { r_min: "500", q0_id: q.id, q0_label: "Do you own a car?", q0_type: "yesno" }), 3); assert.deepEqual([await fit(n.id), await fit(s.id)], ["yes", "yes"], "answers survive an edit of the question");
  await assert.rejects(() => M.saveWho(k, { r_min: "9", r_max: "1" }), /bigger/);
  await M.eraseCreator(k, y.id, owner); const raw = await db.prepare("SELECT answers, fit, misses FROM mass_creators WHERE id = ?").bind(y.id).first(); assert.deepEqual([raw.answers, raw.fit, raw.misses], [null, null, null]);
});
test("5,000 people are sorted again quickly", async () => {
  const { k, v } = await camp(); await db.prepare(`INSERT INTO mass_creators (id, campaign_id, vendor_id, ref, token, name, phone, email, platform, handle, followers, city, consent_version) SELECT 'am'||g, ?::text, ?::text, 'A-'||g, 'amtok-'||g, 'n', (9300000000+g)::text, 'am'||g||'@a.test', 'instagram', 'am_'||g, g, 'Pune', 'v' FROM generate_series(1, 5000) g`).bind(k, v.id).run();
  const t = Date.now(); assert.equal(await M.saveWho(k, { r_min: "2501" }), 5000); assert.ok(Date.now() - t < 5000); assert.equal((await M.listCreators(k, { all: true }, { fit: "no" })).total, 2500);
});
test("search offers people whose details are missing, says which, and never the wrong ones", async () => {
  await db.prepare(`INSERT INTO creators (id, handle, niche, city, language, gender, followers) VALUES ('mb1','mb_1','Skincare','Ahmedabad',NULL,NULL,20000),('mb2','mb_2','Skincare',NULL,NULL,'Female',30000),('mb3','mb_3','Skincare','Kochi',NULL,'Female',30000),('mb4','mb_4','Skincare','Ahmedabad','Gujarati','Male',30000),('mb5','mb_5','Cars','Ahmedabad',NULL,'Female',30000)`).run();
  const f = { names: [], niches: ["Skincare"], relatedNiches: [], cities: ["Ahmedabad"], relatedCities: [], languages: ["Gujarati"], followersMin: 10000, followersMax: 100000 };
  const r = await A.maybes(f, { where: ["status <> 'blacklisted'", "gender = ?", "handle LIKE ?"], args: ["Female", "mb_%"] }, []);
  assert.deepEqual(r.map((x) => x.handle), ["mb_1", "mb_2"]); assert.deepEqual(r[0]._gaps, ["language", "gender"]); assert.deepEqual(r[1]._gaps, ["city", "language"]);
  assert.equal((await A.maybes({ ...f, niches: [] }, { where: [], args: [] }, [])).length, 0);
});
