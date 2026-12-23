import { test, after } from "node:test";
import assert from "node:assert/strict";
import { env } from "@/lib/net/env";
import { createResetToken, peekResetToken, consumeResetToken, INVITE_DAYS } from "@/lib/net/security";

after(async () => { await (await import("@/lib/net/db")).closeDb(); });
const left = async (id) => Number((await env.DB.prepare("SELECT EXTRACT(EPOCH FROM expires_at - now()) / 3600 AS h FROM password_resets WHERE user_id = ? AND used_at IS NULL").bind(id).first()).h);
const age = (id, h) => env.DB.prepare(`UPDATE password_resets SET expires_at = expires_at - interval '${h} hours' WHERE user_id = ?`).bind(id).run();

test("invite links last 3 days, reset links 2 hours, and both work once", async () => {
  const reset = await createResetToken("team", "life-a", null), invite = await createResetToken("team", "life-b", null, INVITE_DAYS * 24);
  assert.ok(Math.abs((await left("life-a")) - 2) < 0.1);
  assert.ok(Math.abs((await left("life-b")) - 72) < 0.1);
  await age("life-a", 3); await age("life-b", 71);
  assert.equal(await peekResetToken(reset), null, "a reset link is dead after 2 hours");
  assert.equal((await peekResetToken(invite)).user_id, "life-b", "an invite still works after 71 hours");
  assert.equal((await consumeResetToken(invite)).user_id, "life-b");
  assert.equal(await consumeResetToken(invite), null, "never twice");
  const old = await createResetToken("team", "life-c", null, 72), now = await createResetToken("team", "life-c", null, 72);
  assert.equal(await peekResetToken(old), null, "a new invite cancels the old one");
  await age("life-c", 73);
  assert.equal(await peekResetToken(now), null, "dead after 3 days");
  await createResetToken("team", "life-d", null, 9999);
  assert.ok((await left("life-d")) <= 72.1, "never longer than an invite");
});
