import { test } from "node:test";
import assert from "node:assert/strict";
import { splitAsk, parseFollowers } from "@/lib/net/aisearch";

const cases = [
  ["gym guys in Bombay who speak Hindi, 50k to 2 lakh", { talent: "gym guys", city: "Bombay", language: "Hindi", min: 50000, max: 200000 }],
  ["Mumbai ke fitness wale creators 50k se 2 lakh", { talent: "fitness", city: "Mumbai", min: 50000, max: 200000 }],
  ["food bloggers Delhi under 1 lakh followers", { talent: "food bloggers", city: "Delhi", min: null, max: 100000 }],
  ["dancers in new delhi punjabi 2 lakh se zyada", { talent: "dancers", city: "new delhi", language: "punjabi", min: 200000, max: null }],
  ["मुंबई में फिटनेस क्रिएटर हिंदी ५० हज़ार से २ लाख", { city: "मुंबई", language: "हिंदी", min: 50000, max: 200000 }],
  ["micro tech reviewers Bengaluru", { talent: "tech reviewers", city: "Bengaluru", min: 10000, max: 100000 }],
  ["find creators like @priya.dances", { name: "@priya.dances" }],
  ["comedy creators 1 lakh tak", { talent: "comedy", min: null, max: 100000 }],
  ["Mumbai mein gym wale ladke chahiye, pachaas hazaar se do lakh followers, Hindi bolte ho", { talent: "gym", city: "Mumbai", language: "Hindi", gender: "Male", min: 50000, max: 200000 }],
  ["Delhi ki dancer ladkiyan dedh lakh se zyada", { talent: "dancer", city: "Delhi", gender: "Female", min: 150000, max: null }],
  ["दिल्ली की फ़ूड ब्लॉगर ढाई लाख तक", { city: "दिल्ली", min: null, max: 250000 }],
];
for (const [q, exp] of cases) {
  test(`splitAsk: ${q}`, () => {
    const f = splitAsk(q);
    if ("talent" in exp) assert.equal(f.talent, exp.talent);
    if ("city" in exp) assert.equal(f.city, exp.city);
    if ("language" in exp) assert.equal(f.language, exp.language);
    if ("name" in exp) assert.equal(f.name, exp.name);
    if ("gender" in exp) assert.equal(f.gender, exp.gender);
    if ("min" in exp || "max" in exp) {
      const p = parseFollowers(f.followers);
      assert.equal(p.min, exp.min ?? null, `min from "${f.followers}"`);
      assert.equal(p.max, exp.max ?? null, `max from "${f.followers}"`);
    }
  });
}
