// Release 1: free-text creator search (lib/net/aisearch.ts) and the encrypted Claude key (lib/net/aikey.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseCount, parseFollowers, localInterpret, validateFilters, extractJson, whereFor, rankRows } from "@/lib/net/aisearch";
import { sealText, openText, keyProblem } from "@/lib/net/aikey";

test("counts understand k, lakh, crore and M", () => {
  assert.equal(parseCount("50k"), 50000);
  assert.equal(parseCount("1.2L"), 120000);
  assert.equal(parseCount("2 lakh"), 200000);
  assert.equal(parseCount("1 crore"), 10000000);
  assert.equal(parseCount("1.5M"), 1500000);
  assert.equal(parseCount("10,000"), 10000);
  assert.equal(parseCount("lots"), null);
});

test("follower ranges, limits and tiers", () => {
  assert.deepEqual(parseFollowers("50k to 2 lakh"), { min: 50000, max: 200000 });
  assert.deepEqual(parseFollowers("2L-50k"), { min: 50000, max: 200000 });
  assert.deepEqual(parseFollowers("under 1L"), { min: null, max: 100000 });
  assert.deepEqual(parseFollowers("above 1M"), { min: 1000000, max: null });
  assert.deepEqual(parseFollowers("1M+"), { min: 1000000, max: null });
  assert.deepEqual(parseFollowers("micro"), { min: 10000, max: 100000 });
  assert.deepEqual(parseFollowers("100k"), { min: 100000, max: null });
  assert.deepEqual(parseFollowers(""), { min: null, max: null });
});

test("keyword mode understands gym guys in Bombay who speak Hindi", () => {
  const f = localInterpret({ talent: "gym guys", city: "Bombay", language: "हिंदी", followers: "50k to 2L" });
  assert.ok(f.niches.includes("Fitness") && f.niches.includes("Gym"));
  assert.ok(f.relatedNiches.includes("Lifestyle"));
  assert.deepEqual(f.cities, ["Mumbai"]);
  assert.ok(f.relatedCities.includes("Thane"));
  assert.deepEqual(f.languages, ["Hindi"]);
  assert.equal(f.followersMin, 50000);
  assert.equal(f.followersMax, 200000);
});

test("unknown talents are kept as typed, not dropped", () => {
  const f = localInterpret({ talent: "kathak, stand-up poets" });
  assert.ok(f.niches.includes("Kathak"));
  assert.ok(f.niches.some((n) => /stand-up poets/i.test(n)));
});

test("Claude's JSON is validated strictly", () => {
  assert.equal(validateFilters(null), null);
  assert.equal(validateFilters([1, 2]), null);
  const v = validateFilters({ niches: ["Fitness", "x".repeat(80), "DROP TABLE;--", 7], cities: ["Bangalore"], followersMin: 300000, followersMax: 50000, evil: "yes" });
  assert.deepEqual(v.niches, ["Fitness"]);
  assert.deepEqual(v.cities, ["Bengaluru"]);
  assert.equal(v.followersMin, 50000);
  assert.equal(v.followersMax, 300000);
  assert.equal("evil" in v, false);
  assert.deepEqual(validateFilters({ followersMin: -5, followersMax: "1M" }).followersMin, null);
});

test("JSON is found inside a chatty reply", () => {
  assert.deepEqual(extractJson('Sure! {"niches":["Dance"]} hope that helps'), { niches: ["Dance"] });
  assert.equal(extractJson("no json"), null);
});

test("SQL is parameterised and LIKE wildcards in input are escaped", () => {
  const f = localInterpret({ talent: "100%_real", city: "Pune" });
  const { where, args } = whereFor(f);
  assert.ok(where.every((w) => !w.includes("100%")), "input never reaches the SQL text");
  assert.ok(args.some((a) => a === "%100\\%\\_real%"), "wildcards escaped");
  assert.ok(where.some((w) => w.includes("city LIKE ?")));
});

test("suggestion override widens one dimension only", () => {
  const f = localInterpret({ talent: "dance", city: "Delhi" });
  const a = whereFor(f), b = whereFor(f, { cities: [...f.cities, "Noida"] });
  assert.equal(a.where.length, b.where.length);
  assert.equal(b.args.length, a.args.length + 2);
});

test("ranking puts talent matches before bio-only matches", () => {
  const f = localInterpret({ talent: "dance" });
  const rows = [
    { id: "b", skills: "", niche: "Food", bio: "I love dance", followers: 900000 },
    { id: "a", skills: "Dance", niche: "Dance", bio: "", followers: 1000 },
  ];
  const r = rankRows(rows, f);
  assert.equal(r[0].id, "a");
  assert.match(r[0]._why, /talent/);
});

test("the Claude key is sealed with AES-GCM and only opens with the same secret", async () => {
  const box = await sealText("sk-ant-test-123", "secret-one");
  assert.ok(!box.ct.includes("sk-ant"));
  assert.equal(await openText(box, "secret-one"), "sk-ant-test-123");
  await assert.rejects(() => openText(box, "secret-two"));
  const again = await sealText("sk-ant-test-123", "secret-one");
  assert.notEqual(again.iv, box.iv, "fresh nonce every time");
});

test("key format checks", () => {
  assert.match(keyProblem(""), /Paste/);
  assert.match(keyProblem("abc"), /OpenAI/);
  assert.match(keyProblem("sk-proj-abc"), /cut off/);
  assert.equal(keyProblem("sk-proj-" + "a".repeat(60)), null);
  assert.match(keyProblem("sk-ant- with space"), /spaces/);
  assert.equal(keyProblem("sk-ant-" + "a".repeat(60)), null);
});
