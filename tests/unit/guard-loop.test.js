import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// A page that sends people without permission back to itself loops forever ("too many redirects").
test("no team page sends a refused visitor back to itself", () => {
  const root = "app/(net)/team", pages = readdirSync(root, { recursive: true }).map(String).filter((f) => /page\.jsx$/.test(f));
  assert.ok(pages.length > 20);
  for (const f of pages) {
    const src = readFileSync(join(root, f), "utf8"), i = src.indexOf("export default async function");
    if (i < 0) continue;
    const m = src.slice(i).match(/requireTeam\(\s*"(?!view)[a-z]+"\s*,\s*([^)]+)\)/);
    assert.equal(m, null, `${f}: the page guard goes back to ${m?.[1]}`);
  }
});
