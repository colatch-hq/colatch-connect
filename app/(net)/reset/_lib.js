// Shared sign-in helpers for the team login, creator login, join, reset and settings pages.
import { headers } from "next/headers";
import { env } from "@/lib/net/env";
import { hashPassword, verifyPassword, needsRehash, passwordProblem } from "@/lib/net/auth";
import { loginBlocked, recordLogin, THROTTLE, THROTTLE_WIDE } from "@/lib/net/security";
import { revokeSessions } from "@/lib/net/creatorAuth";

export const TOO_MANY = `Too many wrong tries. Wait ${THROTTLE.windowMinutes} minutes, or reset your password.`;

/** First hop of x-forwarded-for (set by Vercel), so throttling is per visitor, not per proxy. */
export function clientIp() {
  const h = headers();
  return (h.get("x-forwarded-for") || "").split(",")[0].trim() || h.get("x-real-ip") || "unknown";
}

const TABLE = { team: "team_users", creator: "creator_accounts", brand: "brand_accounts" };

let dummy = null;
async function dummyHash() {
  if (!dummy) dummy = await hashPassword(crypto.randomUUID());
  return dummy;
}

/**
 * Checks a password with throttling. Returns "ok" | "bad" | "blocked".
 * When the account does not exist we still run a full password hash, so the response time does not
 * tell anyone which emails have accounts. Old-format hashes are upgraded after a good login.
 */
export async function checkLogin(kind, email, password, row) {
  const r = await checkLoginAny(email, password, row ? [{ kind, row }] : [], kind);
  return r.res;
}

/** Longest password we will hash. Longer input is refused before any work, so it can't be used to burn CPU. */
export const MAX_PASSWORD_BYTES = 256;

/**
 * Checks one email + password against every account that uses that email (team, brand, creator), with throttling
 * done BEFORE any hashing: per email+IP (8 failures / 15 min), per email from any IP (20) and per IP across all
 * emails (40). Unknown emails still cost one full hash, so timing doesn't show which emails exist.
 * Returns { res: "ok" | "bad" | "blocked", hit } where hit is the first candidate whose password matched.
 */
export async function checkLoginAny(email, password, candidates, fallbackKind = "team") {
  const ip = clientIp();
  const kind = candidates[0]?.kind || fallbackKind;
  const key = `${kind}:${email}|${ip}`, emailKey = `email:${email}`, ipKey = `ip:${ip}`;
  const [a, b, c] = await Promise.all([loginBlocked(key), loginBlocked(emailKey, THROTTLE_WIDE.perEmail), loginBlocked(ipKey, THROTTLE_WIDE.perIp)]);
  if (a || b || c) return { res: "blocked", hit: null };
  const pw = String(password ?? "");
  let hit = null;
  if (pw && new TextEncoder().encode(pw).length <= MAX_PASSWORD_BYTES) {
    if (!candidates.length) { const d = await dummyHash(); await verifyPassword(pw, d.hash, d.salt); }
    for (const cand of candidates) {
      if (await verifyPassword(pw, cand.row.password_hash, cand.row.salt) && !cand.row.disabled_at) { hit = cand; break; }
    }
  }
  const ok = !!hit;
  await recordLogin(key, ok);
  if (ok) await recordLogin(emailKey, true);
  else await Promise.all([recordLogin(emailKey, false), recordLogin(ipKey, false)]);
  if (hit && needsRehash(hit.row.password_hash)) {
    const { hash, salt } = await hashPassword(pw);
    await env.DB.prepare(`UPDATE ${TABLE[hit.kind]} SET password_hash=?, salt=? WHERE id=?`).bind(hash, salt, hit.row.id).run();
  }
  return { res: ok ? "ok" : "bad", hit };
}

/** Counts a non-login request (reset emails, setup attempts) against a throttle key. True when over the limit. */
export async function overLimit(key) {
  if (await loginBlocked(key)) return true;
  await recordLogin(key, false);
  return false;
}

/** Sets a new password and signs the person out everywhere. Returns an error message or null. */
export async function setPassword(kind, id, pw) {
  const problem = passwordProblem(pw);
  if (problem) return problem;
  const { hash, salt } = await hashPassword(pw);
  const r = await env.DB.prepare(`UPDATE ${TABLE[kind]} SET password_hash=?, salt=? WHERE id=?`).bind(hash, salt, id).run();
  if (!r.meta?.changes) return "That account no longer exists.";
  await revokeSessions(kind, id);
  return null;
}

/** Constant-time comparison of two secrets of any length (compares their SHA-256 digests). */
export async function sameSecret(a, b) {
  const d = async (s) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(s))));
  const [x, y] = await Promise.all([d(a), d(b)]);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0 && String(a).length > 0 && String(b).length > 0;
}

/** Base URL for links that go out by email: SITE_URL when set, never the request's Host header. */
export function mailBase() {
  const u = process.env.SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "https://colatch-app.vercel.app");
  return u.replace(/\/$/, "");
}

/** Base URL of the current request, for links shown on screen to a signed-in team member. */
export function requestBase() {
  const h = headers();
  const host = h.get("x-forwarded-host") || h.get("host");
  if (!host) return mailBase();
  const proto = h.get("x-forwarded-proto") || (/^(localhost|127\.0\.0\.1)(:|$)/.test(host) ? "http" : "https");
  return `${proto}://${host}`;
}
