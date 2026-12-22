import { test } from "node:test"; import assert from "node:assert/strict"; import { tidyCity, tidyName } from "@/lib/net/tidy";
test("cities typed by hand are cleaned; states, languages and gender go where they belong", () => {
  const c = (x) => tidyCity(x);
  assert.equal(c("Bombay / Delhi").city, "Mumbai, Delhi"); assert.equal(c("Hydrabad").city, "Hyderabad"); assert.equal(c("Pune").city, "Pune"); assert.equal(c("").city, null);
  assert.deepEqual(c("Kannad"), { city: null, state: null, language: "Kannada", gender: null }); assert.deepEqual(c("Surat | Gujarat"), { city: "Surat", state: "Gujarat", language: null, gender: null });
  assert.equal(c("Female").gender, "Female"); assert.equal(c("Delhi/Indirapuram, Ghaziabad ( Delhi Ncr)").city, "Delhi, Ghaziabad");
  assert.equal(tidyName("𝑯𝒊𝒏𝒂 𝑲𝒉𝒂𝒏"), "Hina Khan"); assert.equal(tidyName("  A   B "), "A B"); assert.equal(tidyName("प्रिया"), "प्रिया");
});
