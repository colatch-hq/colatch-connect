// Mass campaigns: one campaign, thousands of creators, sourced by vendors.
//
// The path of one creator:
//   registers on a vendor's link -> Colatch checks the profile -> client approves -> policy issued (only if the
//   campaign needs one) -> draft approved (if needed) -> live post checked -> completed -> paid
//
// Rules kept here, not in the pages:
//  - every bulk step is one UPDATE whose WHERE clause holds the rule, so a creator in the wrong stage is skipped
//  - a manager only touches creators of the vendors assigned to them (see scopeFor)
//  - campaigns linked to a policy stay locked at the policy and payment steps until written clearance is recorded
//  - payouts can never exceed the money received from the client
//  - Colatch never collects PAN, Aadhaar, bank details, health details or policy documents here
import { env } from './env';
import { can } from './security';
import { newToken } from './tokens';
import { httpUrl } from './creators';
import { emailConfig, attempt, type Template } from './notify';

export class MassError extends Error {}
const fail = (m: string): never => { throw new MassError(m); };

export const CONSENT_VERSION = '2026-12';
export const PLATFORMS = [['instagram', 'Instagram'], ['youtube', 'YouTube'], ['facebook', 'Facebook']] as const;
export const CATEGORIES = ['Lifestyle', 'Fashion & beauty', 'Food', 'Travel', 'Fitness', 'Tech', 'Finance', 'Education', 'Parenting', 'Comedy', 'Dance & music', 'Gaming', 'Other'];

/** Where a creator is, worked out from the facts so it can never disagree with them. `m` is mass_creators, `k` mass_campaigns. */
export const STAGE_SQL = `CASE
  WHEN m.review = 'rejected' OR m.client = 'rejected' THEN 'rejected'
  WHEN m.dropped_at IS NOT NULL THEN 'dropped'
  WHEN m.paid_at IS NOT NULL THEN 'paid'
  WHEN m.completed_at IS NOT NULL THEN 'completed'
  WHEN m.review = 'new' THEN 'check'
  WHEN m.client IS NULL THEN 'client'
  WHEN k.needs_policy = 1 AND m.policy <> 'issued' THEN 'policy'
  WHEN k.needs_draft = 1 AND m.draft = 'submitted' THEN 'draft_check'
  WHEN k.needs_draft = 1 AND m.draft <> 'approved' THEN 'draft'
  WHEN m.live_url IS NULL THEN 'post'
  ELSE 'live_check' END`;

export const STAGES = ['check', 'client', 'policy', 'draft', 'draft_check', 'post', 'live_check', 'completed', 'paid', 'rejected', 'dropped'] as const;
export type Stage = (typeof STAGES)[number];
export const STAGE_LABEL: Record<Stage, string> = {
  check: 'Colatch check', client: 'With client', policy: 'Policy pending', draft: 'Draft to come', draft_check: 'Draft to review',
  post: 'To post', live_check: 'Live link to check', completed: 'Completed', paid: 'Paid', rejected: 'Not selected', dropped: 'Dropped out',
};
/** What the creator reads on their own page. */
export const CREATOR_STATUS: Record<Stage, string> = {
  check: 'We are checking your profile.', client: 'Your profile is with the client for approval.',
  policy: 'You are approved. The Colatch team will guide you on the next step.', draft: 'You are approved. Send your draft.',
  draft_check: 'We are reviewing your draft.', post: 'Your draft is approved. Post it and send the live link.',
  live_check: 'We are checking your live post.', completed: 'All done. Your payment is being processed.',
  paid: 'All done and paid. Thank you!', rejected: 'You were not selected this time. Thank you for registering.', dropped: 'You are no longer part of this campaign.',
};

// ------------------------------------------------------------------ who may see what
export type Scope = { all: boolean; managerId?: string };
/** Owners, admins and finance see every vendor. Shortlisters (campaign managers) see only vendors assigned to them. */
export function scopeFor(me: { id: string; role: string }): Scope {
  return can(me.role, 'team') || can(me.role, 'finance') ? { all: true } : { all: false, managerId: me.id };
}
function scopeSql(s: Scope): [string, any[]] {
  return s.all ? ['', []] : [' AND m.vendor_id IN (SELECT id FROM mass_vendors WHERE manager_id = ?)', [s.managerId || '-']];
}

// ------------------------------------------------------------------ cleaning input
export const normPhone = (v: unknown): string | null => {
  const d = String(v ?? '').replace(/\D/g, '').replace(/^0+/, '');
  const ten = d.length === 12 && d.startsWith('91') ? d.slice(2) : d;
  return /^[6-9]\d{9}$/.test(ten) ? ten : null;
};
export const normEmail = (v: unknown): string | null => {
  const s = String(v ?? '').trim().toLowerCase();
  return s.length <= 200 && /^[^@\s,;<>"]{1,64}@[^@\s,;<>"]{1,190}\.[a-z]{2,24}$/.test(s) ? s : null;
};
const HOSTS: Record<string, RegExp> = { instagram: /(^|\.)instagram\.com$/, youtube: /(^|\.)youtube\.com$/, facebook: /(^|\.)(facebook|fb)\.com$/ };
/** "@Name", "name" or a full profile link -> "name". Links to a post, or to another platform, are refused. */
export function normProfile(platform: string, v: unknown): string | null {
  let s = String(v ?? '').trim();
  if (!HOSTS[platform]) return null;
  if (/^(https?:\/\/)?[\w.-]+\.(com|be)(\/|$)/i.test(s)) {
    try {
      const u = new URL(/^https?:/i.test(s) ? s : `https://${s}`);
      if (!HOSTS[platform].test(u.hostname.toLowerCase())) return null;
      const seg = u.pathname.split('/').filter(Boolean);
      // A YouTube channel ID is case-sensitive, so it is kept exactly as given.
      if (platform === 'youtube' && seg[0] === 'channel') return /^UC[\w-]{22}$/.test(seg[1] || '') ? seg[1] : null;
      s = platform === 'youtube' && ['c', 'user'].includes(seg[0]) ? (seg[1] || '') : (seg[0] || '');
      if (['p', 'reel', 'reels', 'tv', 'stories', 'watch', 'shorts', 'explore', 'profile.php', 'share'].includes(s.toLowerCase())) return null;
    } catch { return null; }
  }
  s = s.replace(/^@+/, '').toLowerCase();
  return /^[a-z0-9._-]{2,60}$/.test(s) ? s : null;
}
export const profileLink = (platform: string, handle: string) =>
  platform === 'youtube' ? `https://www.youtube.com/${/^UC[\w-]{22}$/.test(handle) ? 'channel/' : '@'}${handle}` : platform === 'facebook' ? `https://www.facebook.com/${handle}` : `https://www.instagram.com/${handle}/`;
/** Tracking bits removed, so the same post can't be sent twice as two links. Only real post links on the creator's platform. */
export function normPost(platform: string, v: unknown): string | null {
  const ok = httpUrl(v);
  if (!ok) return null;
  const u = new URL(ok);
  const h = u.hostname.toLowerCase();
  if (platform === 'youtube') {
    const id = h === 'youtu.be' ? u.pathname.split('/')[1] : HOSTS.youtube.test(h) ? (u.searchParams.get('v') || (/^\/(shorts|live)\/([\w-]+)/.exec(u.pathname)?.[2])) : null;
    return id && /^[\w-]{6,20}$/.test(id) ? `https://www.youtube.com/watch?v=${id}` : null;
  }
  if (platform === 'instagram') {
    const m = HOSTS.instagram.test(h) ? /\/(p|reel|reels|tv)\/([\w-]+)/.exec(u.pathname) : null;
    return m ? `https://www.instagram.com/${m[1] === 'reels' ? 'reel' : m[1]}/${m[2]}/` : null;
  }
  if (!(HOSTS.facebook.test(h) || h === 'fb.watch') || u.pathname.length < 3) return null;
  const v2 = u.searchParams.get('v') || u.searchParams.get('story_fbid');
  return `https://${h}${u.pathname}${v2 ? `?${u.searchParams.has('v') ? 'v' : 'story_fbid'}=${encodeURIComponent(v2)}` : ''}`;
}
const text = (v: unknown, n: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n) || null;
const whole = (v: unknown) => { const n = Number(String(v ?? '').replace(/[,\s]/g, '')); return Number.isInteger(n) && n >= 0 && n <= 2_000_000_000 ? n : null; };

// ------------------------------------------------------------------ campaigns and vendors
export async function createCampaign(f: Record<string, any>, by: string): Promise<string> {
  const title = text(f.title, 120) || fail('Give the campaign a name.');
  const target = whole(f.target);
  if (!target || target > 100_000) fail('Target must be between 1 and 1,00,000 creators.');
  const day = /^\d{4}-\d{2}-\d{2}$/;
  if (!day.test(f.starts_on || '') || !day.test(f.ends_on || '') || f.ends_on <= f.starts_on) fail('Pick a start date and a later end date.');
  const payout = whole(f.payout || 0);
  if (payout == null) fail('Payout per creator must be a whole rupee amount.');
  const id = crypto.randomUUID();
  await env.DB.prepare(
    `INSERT INTO mass_campaigns (id, title, client, brief, target, weekly_target, starts_on, ends_on, needs_policy, needs_draft, payout_paise, client_token, created_by)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`
  ).bind(id, title, text(f.client, 120), String(f.brief ?? '').trim().slice(0, 4000) || null, target, whole(f.weekly_target || 0) || 0, f.starts_on, f.ends_on,
    f.needs_policy ? 1 : 0, f.needs_draft ? 1 : 0, payout! * 100, newToken(), by).run();
  return id;
}
export const getCampaign = (id: string) =>
  env.DB.prepare('SELECT *, starts_on::text AS starts_on, ends_on::text AS ends_on FROM mass_campaigns WHERE id = ?').bind(id).first();
export const listCampaigns = async () => (await env.DB.prepare(
  `SELECT k.*, k.starts_on::text AS starts_on, k.ends_on::text AS ends_on, COUNT(m.id) registered, COUNT(m.completed_at) completed
   FROM mass_campaigns k LEFT JOIN mass_creators m ON m.campaign_id = k.id GROUP BY k.id ORDER BY k.created_at DESC`).all()).results;

export async function setStatus(id: string, status: string) {
  if (!['open', 'paused', 'closed'].includes(status)) fail('Unknown status.');
  await env.DB.prepare('UPDATE mass_campaigns SET status = ? WHERE id = ?').bind(status, id).run();
}
export async function recordClearance(id: string, ref: unknown, by: string) {
  const r = text(ref, 300);
  if (!r || r.length < 8) fail('Write who cleared it, the date and where the letter or email is kept.');
  const u = await env.DB.prepare('UPDATE mass_campaigns SET clearance_ref = ?, clearance_by = ?, clearance_at = now() WHERE id = ? AND needs_policy = 1').bind(r, by, id).run();
  if (!u.meta.changes) fail('This campaign has no policy step, so it needs no clearance.');
}
/** Null when policy and payment steps may go ahead, otherwise why not. */
export const lockedWhy = (k: any): string | null =>
  Number(k.needs_policy) === 1 && !k.clearance_at ? 'Locked until the written insurer and legal clearance is recorded in Setup.' : null;

export async function addVendor(campaignId: string, f: Record<string, any>) {
  const name = text(f.name, 120) || fail('Give the vendor a name.');
  const email = f.email ? normEmail(f.email) || fail('That vendor email does not look right.') : null;
  const manager = text(f.manager_id, 80);
  if (manager && !(await env.DB.prepare('SELECT 1 AS x FROM team_users WHERE id = ? AND disabled_at IS NULL').bind(manager).first())) fail('Pick a manager from the list.');
  return env.DB.tx(async (t: any) => {
    if (!(await t.prepare('SELECT id FROM mass_campaigns WHERE id = ? FOR UPDATE').bind(campaignId).first())) fail('That campaign no longer exists.');
    const n = await t.prepare('SELECT COUNT(*) n FROM mass_vendors WHERE campaign_id = ?').bind(campaignId).first();
    const v = { id: crypto.randomUUID(), code: `V${String(Number(n.n) + 1).padStart(2, '0')}`, join: newToken(), portal: newToken() };
    await t.prepare('INSERT INTO mass_vendors (id, campaign_id, code, name, email, manager_id, target, join_token, portal_token) VALUES (?,?,?,?,?,?,?,?,?)')
      .bind(v.id, campaignId, v.code, name, email, manager, whole(f.target || 0) || 0, v.join, v.portal).run();
    return v;
  });
}
export async function updateVendor(campaignId: string, vendorId: string, f: Record<string, any>) {
  const manager = text(f.manager_id, 80);
  if (manager && !(await env.DB.prepare('SELECT 1 AS x FROM team_users WHERE id = ? AND disabled_at IS NULL').bind(manager).first())) fail('Pick a manager from the list.');
  const target = whole(f.target || 0);
  if (target == null) fail('Vendor target must be a whole number.');
  const r = await env.DB.prepare('UPDATE mass_vendors SET manager_id = ?, target = ?, active = ? WHERE id = ? AND campaign_id = ?')
    .bind(manager, target, f.active ? 1 : 0, vendorId, campaignId).run();
  if (!r.meta.changes) fail('That vendor is not in this campaign.');
}
/** Kills a leaked vendor or client link and makes a fresh one. The registration link stays as it is, since it is public. */
export async function rotateLink(campaignId: string, vendorId: string | null) {
  const token = newToken();
  if (vendorId) await env.DB.prepare('UPDATE mass_vendors SET portal_token = ? WHERE id = ? AND campaign_id = ?').bind(token, vendorId, campaignId).run();
  else await env.DB.prepare('UPDATE mass_campaigns SET client_token = ? WHERE id = ?').bind(token, campaignId).run();
}

const goodToken = (t: unknown) => /^[\w-]{20,40}$/.test(String(t ?? ''));
export const vendorByJoin = async (t: unknown) => (goodToken(t) ? env.DB.prepare(
  `SELECT v.id, v.code, v.name, v.active, k.id campaign_id, k.title, k.brief, k.status, k.needs_policy, k.needs_draft
   FROM mass_vendors v JOIN mass_campaigns k ON k.id = v.campaign_id WHERE v.join_token = ?`).bind(t).first() : null);
export const vendorByPortal = async (t: unknown) => (goodToken(t) ? env.DB.prepare(
  `SELECT v.*, k.title, k.status FROM mass_vendors v JOIN mass_campaigns k ON k.id = v.campaign_id WHERE v.portal_token = ? AND v.active = 1`).bind(t).first() : null);
export const campaignByClient = async (t: unknown) => (goodToken(t) ? env.DB.prepare(
  "SELECT *, starts_on::text AS starts_on, ends_on::text AS ends_on FROM mass_campaigns WHERE client_token = ? AND status <> 'setup'").bind(t).first() : null);
export const creatorByToken = async (t: unknown) => (goodToken(t) ? env.DB.prepare(
  `SELECT m.*, k.title, k.brief, k.needs_policy, k.needs_draft, k.status campaign_status, ${STAGE_SQL} stage
   FROM mass_creators m JOIN mass_campaigns k ON k.id = m.campaign_id WHERE m.token = ?`).bind(t).first() : null);

// ------------------------------------------------------------------ registration
/** Registers one creator on a vendor's link. Returns their private status token. Duplicates are refused and counted. */
export async function register(joinToken: string, f: Record<string, any>): Promise<{ token: string; ref: string; id: string }> {
  const v = await vendorByJoin(joinToken);
  if (!v || !Number(v.active) || v.status !== 'open') return fail('Registration is closed on this link.');
  const name = text(f.name, 120) || fail('Add your name.');
  const phone = normPhone(f.phone) || fail('Add a 10-digit Indian mobile number.');
  const email = normEmail(f.email) || fail('Add a valid email address.');
  const platform = PLATFORMS.some(([p]) => p === f.platform) ? String(f.platform) : fail('Pick your platform.');
  const handle = normProfile(platform, f.handle) || fail('Add your profile handle or profile link, not a link to one post.');
  const followers = whole(f.followers);
  if (followers == null || String(f.followers ?? '').trim() === '') fail('Add your follower count as a number, like 12500.');
  const category = CATEGORIES.includes(f.category) ? f.category : fail('Pick your main topic.');
  const city = text(f.city, 80) || fail('Add your city.');
  if (!f.adult) fail('You need to be 18 or older to take part.');
  if (!f.consent) fail('Tick the consent box so we can contact you about this campaign.');
  const token = newToken(), id = crypto.randomUUID();
  const ref: string | null = await env.DB.tx(async (t: any) => {
    // The counter row is the lock, so two people pressing Register together are handled one after the other.
    const k = await t.prepare("UPDATE mass_campaigns SET next_ref = next_ref + 1 WHERE id = ? AND status = 'open' RETURNING next_ref").bind(v.campaign_id).first();
    if (!k) return fail('Registration is closed on this link.');
    const dup = await t.prepare(
      `SELECT id, CASE WHEN platform = ? AND handle = ? THEN 'profile' WHEN phone = ? THEN 'mobile' ELSE 'email' END field
       FROM mass_creators WHERE campaign_id = ? AND ((platform = ? AND handle = ?) OR phone = ? OR email = ?) ORDER BY created_at LIMIT 1`
    ).bind(platform, handle, phone, v.campaign_id, platform, handle, phone, email).first();
    if (dup) {
      await t.prepare('INSERT INTO mass_duplicates (campaign_id, vendor_id, creator_id, field) VALUES (?,?,?,?)').bind(v.campaign_id, v.id, dup.id, dup.field).run();
      return null;
    }
    const r = `CR-${String(Number(k.next_ref) - 1).padStart(5, '0')}`;
    await t.prepare(
      `INSERT INTO mass_creators (id, campaign_id, vendor_id, ref, token, name, phone, email, platform, handle, followers, category, city, state, language, consent_version)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
    ).bind(id, v.campaign_id, v.id, r, token, name, phone, email, platform, handle, followers, category, city, text(f.state, 80), text(f.language, 80), CONSENT_VERSION).run();
    await t.prepare("INSERT INTO mass_events (campaign_id, creator_id, actor_kind, action) VALUES (?,?,'creator','registered')").bind(v.campaign_id, id).run();
    return r;
  });
  if (!ref) return fail('This profile, mobile number or email is already registered for this campaign.');
  await queue([id], 'mass_registered', 'registered');
  return { token, ref, id };
}

// ------------------------------------------------------------------ bulk steps
type Actor = { kind: 'team' | 'client' | 'creator'; id: string };
type Step = { set: string; where: string; needs?: 'reason'; locked?: boolean; mail?: Template; label: string; needsRef?: boolean };
const LIVE = "m.dropped_at IS NULL AND m.completed_at IS NULL AND m.review <> 'rejected' AND m.client IS DISTINCT FROM 'rejected'";
export const TEAM_STEPS: Record<string, Step> = {
  send: { label: 'Profile OK, send to client', set: "review = 'ok', reviewed_at = now()", where: "m.review = 'new' AND m.dropped_at IS NULL" },
  reject: { label: 'Reject profile', set: "review = 'rejected', reviewed_at = now(), reject_reason = ?", where: "m.review = 'new' AND m.dropped_at IS NULL", needs: 'reason', mail: 'mass_rejected' },
  policy_applied: { label: 'Policy applied for', set: "policy = 'applied', policy_at = now()", where: `${LIVE} AND m.client = 'approved' AND k.needs_policy = 1 AND m.policy IN ('none','failed')`, locked: true },
  policy_failed: { label: 'Policy not issued', set: "policy = 'failed', policy_at = now()", where: `${LIVE} AND m.client = 'approved' AND k.needs_policy = 1 AND m.policy IN ('none','applied')`, locked: true },
  draft_ok: { label: 'Approve draft', set: "draft = 'approved', draft_note = NULL", where: `${LIVE} AND m.draft = 'submitted'`, mail: 'mass_draft_ok' },
  draft_changes: { label: 'Ask for changes', set: "draft = 'changes', draft_note = ?", where: `${LIVE} AND m.draft = 'submitted'`, needs: 'reason', mail: 'mass_changes' },
  live_ok: { label: 'Live post is correct', set: 'live_ok_at = now()', where: `${LIVE} AND m.live_url IS NOT NULL AND m.live_ok_at IS NULL` },
  live_bad: { label: 'Live link is wrong', set: 'live_url = NULL, live_at = NULL, draft_note = ?', where: `${LIVE} AND m.live_url IS NOT NULL AND m.live_ok_at IS NULL`, needs: 'reason', mail: 'mass_live_bad' },
  drop: { label: 'Dropped out', set: 'dropped_at = now(), drop_reason = ?', where: LIVE, needs: 'reason' },
};
const CLIENT_STEPS: Record<string, Step> = {
  approve: { label: 'Approve', set: "client = 'approved', client_at = now()", where: "m.review = 'ok' AND m.client IS NULL AND m.dropped_at IS NULL", mail: 'mass_approved' },
  decline: { label: 'Reject', set: "client = 'rejected', client_at = now(), reject_reason = ?", where: "m.review = 'ok' AND m.client IS NULL AND m.dropped_at IS NULL", needs: 'reason', mail: 'mass_rejected' },
};
export const MAX_BULK = 500;

const COMPLETE = `UPDATE mass_creators m SET completed_at = now() FROM mass_campaigns k WHERE k.id = m.campaign_id AND m.campaign_id = ? AND m.id = ANY(?)
  AND m.completed_at IS NULL AND m.dropped_at IS NULL AND m.review = 'ok' AND m.client = 'approved' AND m.live_ok_at IS NOT NULL
  AND (k.needs_policy = 0 OR m.policy = 'issued') AND (k.needs_draft = 0 OR m.draft = 'approved') RETURNING m.id`;

async function run(steps: Record<string, Step>, campaignId: string, name: string, ids: string[], reason: unknown, actor: Actor, scope: Scope) {
  const step = Object.prototype.hasOwnProperty.call(steps, name) ? steps[name] : fail('Pick an action.');
  const list = [...new Set((ids || []).map(String).filter(Boolean))];
  if (!list.length) fail('Tick at least one creator.');
  if (list.length > MAX_BULK) fail(`Do up to ${MAX_BULK} at a time.`);
  const why = text(reason, 300);
  if (step.needs && !why) fail('Write a short reason first.');
  const k = (await getCampaign(campaignId)) || fail('That campaign no longer exists.');
  if (k.status === 'closed') fail('This campaign is closed.');
  if (step.locked && lockedWhy(k)) fail(lockedWhy(k)!);
  const [sc, sv] = scopeSql(scope);
  const out = await env.DB.tx(async (t: any) => {
    const done = (await t.prepare(
      `UPDATE mass_creators m SET ${step.set}, moved_at = now() FROM mass_campaigns k WHERE k.id = m.campaign_id AND m.campaign_id = ? AND m.id = ANY(?) AND ${step.where}${sc} RETURNING m.id`
    ).bind(...(step.needs ? [why] : []), campaignId, arr(list), ...sv).all()).results.map((r: any) => r.id);
    if (!done.length) return { done, completed: 0 };
    await log(t, campaignId, done, actor, name, why);
    const fin = (await t.prepare(COMPLETE).bind(campaignId, arr(done)).all()).results.map((r: any) => r.id);
    if (fin.length) await log(t, campaignId, fin, { kind: actor.kind, id: actor.id }, 'completed', null);
    return { done, completed: fin.length };
  });
  if (step.mail && out.done.length) await queue(out.done, step.mail, `${name}:${Date.now()}`);
  return { changed: out.done.length, skipped: list.length - out.done.length, completed: out.completed };
}
/** Postgres array literal: works with both the real driver and the test one. */
const arr = (a: string[]) => `{${a.map((x) => `"${x.replace(/["\\]/g, '')}"`).join(',')}}`;
const log = (t: any, campaignId: string, ids: string[], a: Actor, action: string, note: string | null) => t.prepare(
  'INSERT INTO mass_events (campaign_id, creator_id, actor_kind, actor_id, action, note) SELECT ?, x, ?, ?, ?, ? FROM unnest(?::text[]) x'
).bind(campaignId, a.kind, a.id, action, note, arr(ids)).run();

export const teamStep = (campaignId: string, step: string, ids: string[], reason: unknown, me: { id: string; role: string }) =>
  can(me.role, 'shortlist') ? run(TEAM_STEPS, campaignId, step, ids, reason, { kind: 'team', id: me.id }, scopeFor(me)) : fail('Your role can only view this.');
export const clientStep = (campaignId: string, step: string, ids: string[], reason: unknown) =>
  run(CLIENT_STEPS, campaignId, step, ids, reason, { kind: 'client', id: campaignId }, { all: true });

// ------------------------------------------------------------------ what the creator sends
export async function sendDraft(token: string, url: unknown) {
  const m = (await creatorByToken(token)) || fail('That link does not work any more.');
  if (m.stage !== 'draft') fail('We are not waiting for a draft from you right now.');
  const u = httpUrl(url) || fail('Paste a full link that starts with https://');
  const r = await env.DB.prepare("UPDATE mass_creators SET draft = 'submitted', draft_url = ?, draft_at = now(), moved_at = now() WHERE id = ? AND draft IN ('none','changes')").bind(u, m.id).run();
  if (r.meta.changes) await log(env.DB, m.campaign_id, [m.id], { kind: 'creator', id: m.id }, 'draft_sent', null);
}
export async function sendLive(token: string, url: unknown) {
  const m = (await creatorByToken(token)) || fail('That link does not work any more.');
  if (m.stage !== 'post') fail('We are not waiting for a live link from you right now.');
  const u = normPost(m.platform, url) || fail(`Paste the link to your ${m.platform === 'youtube' ? 'YouTube video' : m.platform === 'facebook' ? 'Facebook post' : 'Instagram post or Reel'}.`);
  try {
    const r = await env.DB.prepare('UPDATE mass_creators SET live_url = ?, live_at = now(), draft_note = NULL, moved_at = now() WHERE id = ? AND live_url IS NULL').bind(u, m.id).run();
    if (r.meta.changes) await log(env.DB, m.campaign_id, [m.id], { kind: 'creator', id: m.id }, 'live_sent', null);
  } catch (e: any) {
    if (e?.code === '23505') fail('That post is already used by another creator in this campaign.');
    throw e;
  }
}

// ------------------------------------------------------------------ sheets from the insurer and the bank
/** "CR-00012, ABC123" per line; comma, tab or semicolon. Header lines and blanks are ignored. */
export function parsePairs(raw: unknown): { pairs: Array<[string, string]>; bad: string[] } {
  const pairs: Array<[string, string]> = [], bad: string[] = [];
  const seenRef = new Set<string>(), seenVal = new Set<string>();
  for (const line of String(raw ?? '').split(/\r?\n/)) {
    const s = line.trim();
    if (!s) continue;
    const [a, b] = s.split(/[,;\t]/).map((x) => x.trim().replace(/^["']|["']$/g, ''));
    if (!/^CR-\d{5,}$/i.test(a || '')) { if (/\d/.test(a || '')) bad.push(s.slice(0, 60)); continue; }
    const ref = a.toUpperCase();
    if (!/^[\w/-]{4,60}$/.test(b || '') || seenRef.has(ref) || seenVal.has(b.toUpperCase())) { bad.push(s.slice(0, 60)); continue; }
    seenRef.add(ref); seenVal.add(b.toUpperCase());
    pairs.push([ref, b]);
  }
  return { pairs, bad };
}
/** Marks policies issued from the insurer's list. Only a reference number is kept, never the policy itself. */
export async function policiesIssued(campaignId: string, raw: unknown, me: { id: string; role: string }) {
  if (!can(me.role, 'shortlist')) fail('Your role can only view this.');
  const k = (await getCampaign(campaignId)) || fail('That campaign no longer exists.');
  if (!Number(k.needs_policy)) fail('This campaign has no policy step.');
  if (lockedWhy(k)) fail(lockedWhy(k)!);
  const { pairs, bad } = parsePairs(raw);
  if (!pairs.length) fail('Nothing to read. Use one line per creator: CR-00012, reference number');
  if (pairs.length > 2000) fail('Do up to 2,000 lines at a time.');
  const [sc, sv] = scopeSql(scopeFor(me));
  const done = await env.DB.tx(async (t: any) => {
    const ids = (await t.prepare(
      `UPDATE mass_creators m SET policy = 'issued', policy_ref = x.val, policy_at = now(), moved_at = now()
       FROM unnest(?::text[], ?::text[]) AS x(ref, val) WHERE m.campaign_id = ? AND m.ref = x.ref AND ${LIVE} AND m.client = 'approved' AND m.policy <> 'issued'${sc} RETURNING m.id`
    ).bind(arr(pairs.map((p) => p[0])), arr(pairs.map((p) => p[1])), campaignId, ...sv).all()).results.map((r: any) => r.id);
    if (ids.length) await log(t, campaignId, ids, { kind: 'team', id: me.id }, 'policy_issued', null);
    return ids;
  });
  if (done.length) await queue(done, 'mass_next', `policy:${Date.now()}`);
  return { changed: done.length, skipped: pairs.length - done.length, bad };
}
export async function addFunds(campaignId: string, rupees: unknown, bankRef: unknown, me: { id: string; role: string }) {
  if (!can(me.role, 'finance')) fail('Only finance can record money.');
  const n = whole(rupees);
  if (!n) fail('Add the amount received in whole rupees.');
  const ref = text(bankRef, 60);
  if (!ref || ref.length < 4) fail('Add the bank reference (UTR).');
  const r = await env.DB.prepare('INSERT INTO mass_funds (id, campaign_id, amount_paise, bank_ref, recorded_by) VALUES (?,?,?,?,?) ON CONFLICT DO NOTHING')
    .bind(crypto.randomUUID(), campaignId, n! * 100, ref!.toUpperCase(), me.id).run();
  if (!r.meta.changes) fail('That bank reference is already recorded.');
}
/** Records payouts already made by the bank. All or nothing on the money check: never past what the client sent. */
export async function recordPayouts(campaignId: string, raw: unknown, me: { id: string; role: string }) {
  if (!can(me.role, 'finance')) fail('Only finance can record payouts.');
  const { pairs, bad } = parsePairs(raw);
  if (!pairs.length) fail('Nothing to read. Use one line per creator: CR-00012, UTR');
  if (pairs.length > 2000) fail('Do up to 2,000 lines at a time.');
  try {
    const ids: string[] = await env.DB.tx(async (t: any) => {
      const k = (await t.prepare('SELECT * FROM mass_campaigns WHERE id = ? FOR UPDATE').bind(campaignId).first()) || fail('That campaign no longer exists.');
      if (lockedWhy(k)) fail(lockedWhy(k)!);
      const done = (await t.prepare(
        `UPDATE mass_creators m SET paid_at = now(), paid_ref = upper(x.val), moved_at = now() FROM unnest(?::text[], ?::text[]) AS x(ref, val)
         WHERE m.campaign_id = ? AND m.ref = x.ref AND m.completed_at IS NOT NULL AND m.paid_at IS NULL RETURNING m.id`
      ).bind(arr(pairs.map((p) => p[0])), arr(pairs.map((p) => p[1])), campaignId).all()).results.map((r: any) => r.id);
      const m = await money(k, t);
      if (m.balance < 0) fail(`Not saved. These payouts are ₹${Math.round(-m.balance / 100).toLocaleString('en-IN')} more than the client has sent.`);
      if (done.length) await log(t, campaignId, done, { kind: 'team', id: me.id }, 'paid', null);
      return done;
    });
    if (ids.length) await queue(ids, 'mass_paid', 'paid');
    return { changed: ids.length, skipped: pairs.length - ids.length, bad };
  } catch (e: any) {
    if (e?.code === '23505') fail('Not saved. One of these bank references is already used for another creator.');
    throw e;
  }
}
export async function money(k: any, t: any = env.DB) {
  const r = await t.prepare(`SELECT (SELECT COALESCE(SUM(amount_paise),0) FROM mass_funds WHERE campaign_id = ?) received,
    (SELECT COUNT(*) FROM mass_creators WHERE campaign_id = ? AND paid_at IS NOT NULL) paid,
    (SELECT COUNT(*) FROM mass_creators WHERE campaign_id = ? AND completed_at IS NOT NULL AND paid_at IS NULL) due`).bind(k.id, k.id, k.id).first();
  const each = Number(k.payout_paise);
  return { received: Number(r.received), paid: Number(r.paid), due: Number(r.due), paidOut: Number(r.paid) * each, dueAmount: Number(r.due) * each, balance: Number(r.received) - Number(r.paid) * each };
}

// ------------------------------------------------------------------ reading
export async function stageCounts(campaignId: string, scope: Scope): Promise<Record<Stage, number>> {
  const [sc, sv] = scopeSql(scope);
  const rows = (await env.DB.prepare(`SELECT stage, COUNT(*) n FROM (SELECT ${STAGE_SQL} stage FROM mass_creators m JOIN mass_campaigns k ON k.id = m.campaign_id WHERE m.campaign_id = ?${sc}) q GROUP BY stage`).bind(campaignId, ...sv).all()).results;
  return Object.fromEntries(STAGES.map((s) => [s, Number(rows.find((r: any) => r.stage === s)?.n || 0)])) as Record<Stage, number>;
}
export type ListOpts = { stage?: string; show?: string; vendor?: string; q?: string; page?: number; size?: number };
/** One page of creators, filtered and counted in the database. */
export async function listCreators(campaignId: string, scope: Scope, o: ListOpts = {}) {
  const [sc, sv] = scopeSql(scope);
  const size = Math.min(Math.max(o.size || 50, 1), 20000);
  const w: string[] = [], v: any[] = [];
  if (o.stage && (STAGES as readonly string[]).includes(o.stage)) { w.push('q.stage = ?'); v.push(o.stage); }
  // The client's three lists. "Rejected" there means rejected by the client, not profiles Colatch filtered out.
  if (o.show === 'client') w.push("q.stage = 'client'");
  if (o.show === 'approved') w.push("q.client = 'approved' AND q.dropped_at IS NULL");
  if (o.show === 'rejected') w.push("q.client = 'rejected'");
  if (o.vendor) { w.push('q.vendor_id = ?'); v.push(o.vendor); }
  const s = String(o.q || '').trim().replace(/^@/, '').slice(0, 80);
  if (s) { const like = `%${s.replace(/[\\%_]/g, '\\$&')}%`; w.push('(q.name LIKE ? OR q.handle LIKE ? OR q.ref LIKE ? OR q.city LIKE ?)'); v.push(like, like, like, like); }
  const base = `FROM (SELECT m.*, v.code vendor_code, v.name vendor_name, ${STAGE_SQL} stage FROM mass_creators m JOIN mass_campaigns k ON k.id = m.campaign_id JOIN mass_vendors v ON v.id = m.vendor_id WHERE m.campaign_id = ?${sc}) q ${w.length ? 'WHERE ' + w.join(' AND ') : ''}`;
  const total = Number((await env.DB.prepare(`SELECT COUNT(*) n ${base}`).bind(campaignId, ...sv, ...v).first()).n);
  const pages = Math.max(1, Math.ceil(total / size));
  const page = Math.min(Math.max(1, Math.floor(Number(o.page) || 1)), pages);
  const rows = (await env.DB.prepare(`SELECT q.* ${base} ORDER BY q.moved_at, q.ref LIMIT ${size} OFFSET ${(page - 1) * size}`).bind(campaignId, ...sv, ...v).all()).results;
  return { rows, total, page, pages, size, from: total ? (page - 1) * size + 1 : 0, to: (page - 1) * size + rows.length };
}
/** One creator, or null when it is outside what this person may see. */
export async function getCreator(campaignId: string, id: string, scope: Scope) {
  const [sc, sv] = scopeSql(scope);
  return env.DB.prepare(`SELECT m.*, v.code vendor_code, v.name vendor_name, ${STAGE_SQL} stage FROM mass_creators m JOIN mass_campaigns k ON k.id = m.campaign_id JOIN mass_vendors v ON v.id = m.vendor_id WHERE m.campaign_id = ? AND m.id = ?${sc}`).bind(campaignId, id, ...sv).first();
}
export async function vendorBoard(campaignId: string, scope: Scope) {
  return (await env.DB.prepare(
    `SELECT v.*, t.name manager_name, t.email manager_email,
       (SELECT COUNT(*) FROM mass_duplicates d WHERE d.vendor_id = v.id) duplicates,
       COUNT(m.id) registered, COUNT(m.id) FILTER (WHERE m.client = 'approved') approved, COUNT(m.completed_at) completed,
       COUNT(m.id) FILTER (WHERE m.review = 'rejected' OR m.client = 'rejected') rejected, COUNT(m.dropped_at) dropped
     FROM mass_vendors v LEFT JOIN mass_creators m ON m.vendor_id = v.id LEFT JOIN team_users t ON t.id = v.manager_id
     WHERE v.campaign_id = ? ${scope.all ? '' : 'AND v.manager_id = ?'} GROUP BY v.id, t.name, t.email ORDER BY v.code`
  ).bind(campaignId, ...(scope.all ? [] : [scope.managerId || '-'])).all()).results.map((r: any) => ({ ...r, duplicates: Number(r.duplicates) }));
}
/** Pace: what was done in the last 7 days against what is still needed. Days are Indian days. */
export async function pace(k: any, scope: Scope, now = new Date()) {
  const [sc, sv] = scopeSql(scope);
  const r = await env.DB.prepare(
    `SELECT COUNT(*) registered, COUNT(m.completed_at) completed, COUNT(*) FILTER (WHERE m.completed_at > ?::timestamptz - interval '7 days') week,
       COUNT(*) FILTER (WHERE ${STAGE_SQL} = 'check' AND m.created_at < ?::timestamptz - interval '24 hours') slow_check,
       COUNT(*) FILTER (WHERE ${STAGE_SQL} = 'client' AND m.reviewed_at < ?::timestamptz - interval '24 hours') slow_client
     FROM mass_creators m JOIN mass_campaigns k ON k.id = m.campaign_id WHERE m.campaign_id = ?${sc}`
  ).bind(now.toISOString(), now.toISOString(), now.toISOString(), k.id, ...sv).first();
  const daily = (await env.DB.prepare(
    `SELECT to_char(d, 'YYYY-MM-DD') AS day, (SELECT COUNT(*) FROM mass_creators m WHERE m.campaign_id = ? AND (m.completed_at AT TIME ZONE 'Asia/Kolkata')::date = d::date${sc}) n
     FROM generate_series((?::timestamptz AT TIME ZONE 'Asia/Kolkata')::date - 13, (?::timestamptz AT TIME ZONE 'Asia/Kolkata')::date, interval '1 day') d ORDER BY 1`
  ).bind(k.id, ...sv, now.toISOString(), now.toISOString()).all()).results.map((x: any) => Number(x.n));
  const left = Math.max(0, Number(k.target) - Number(r.completed));
  const end = Date.parse(`${k.ends_on}T23:59:59+05:30`), start = Date.parse(`${k.starts_on}T00:00:00+05:30`);
  const daysLeft = Math.max(0, Math.ceil((end - Math.max(now.getTime(), start)) / 864e5));
  return { registered: Number(r.registered), completed: Number(r.completed), week: Number(r.week), left, daysLeft, daily,
    needWeek: daysLeft ? Math.ceil((left / daysLeft) * 7) : left, weeksAtPace: Number(r.week) ? Math.ceil(left / Number(r.week)) : null,
    slowCheck: Number(r.slow_check), slowClient: Number(r.slow_client) };
}
export const eventsFor = async (creatorId: string) => (await env.DB.prepare('SELECT * FROM mass_events WHERE creator_id = ? ORDER BY id').bind(creatorId).all()).results;

// ------------------------------------------------------------------ emails
/** Puts one email per creator in the outbox in a single statement. flushQueue sends them. */
async function queue(ids: string[], template: Template, key: string) {
  await env.DB.prepare(
    `INSERT INTO notifications (channel, to_kind, to_id, to_address, template, payload, dedupe_key, status)
     SELECT 'email', 'creator', m.id, m.email, ?, jsonb_build_object('name', m.name, 'title', k.title, 'ref', m.ref, 'token', m.token, 'note', COALESCE(m.draft_note, '')), 'mass:' || m.id || ':' || ?, 'queued'
     FROM mass_creators m JOIN mass_campaigns k ON k.id = m.campaign_id WHERE m.id = ANY(?) ON CONFLICT (dedupe_key) DO NOTHING`
  ).bind(template, key, arr(ids)).run();
}
/** Sends waiting mass-campaign emails until time runs out. A row is claimed first, so two runs never send it twice. */
export async function flushQueue(ms = 20_000): Promise<number> {
  if (!emailConfig().ready) return 0; // stays queued until email is set up, then goes out
  const stop = Date.now() + ms;
  let sent = 0;
  while (Date.now() < stop) {
    const r = await env.DB.prepare(
      `UPDATE notifications SET status = 'failed', last_error = 'Sending' WHERE id = (SELECT id FROM notifications WHERE status = 'queued' AND template LIKE 'mass\\_%' ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED) RETURNING id`
    ).first();
    if (!r) break;
    if ((await attempt(Number(r.id))) === 'sent') sent++;
    await new Promise((x) => setTimeout(x, 250)); // the email provider allows only a few per second
  }
  return sent;
}
/** Daily: nudges creators we have waited on for 2+ days, at most once every 3 days and 4 times in all, then sends the outbox. */
export async function massReminders(ms = 20_000): Promise<string> {
  const r = await env.DB.prepare(
    `INSERT INTO notifications (channel, to_kind, to_id, to_address, template, payload, dedupe_key, status)
     SELECT 'email', 'creator', q.id, q.email, 'mass_reminder', jsonb_build_object('name', q.name, 'title', q.title, 'ref', q.ref, 'token', q.token, 'stage', q.stage), 'mass:' || q.id || ':remind:' || q.stage || ':' || to_char(now(), 'YYYY-MM-DD'), 'queued'
     FROM (SELECT m.*, k.title, ${STAGE_SQL} stage FROM mass_creators m JOIN mass_campaigns k ON k.id = m.campaign_id WHERE k.status = 'open' AND m.moved_at < now() - interval '2 days') q
     WHERE q.stage IN ('draft','post')
       AND NOT EXISTS (SELECT 1 FROM notifications n WHERE n.to_id = q.id AND n.template = 'mass_reminder' AND n.created_at > now() - interval '3 days')
       AND (SELECT COUNT(*) FROM notifications n WHERE n.to_id = q.id AND n.template = 'mass_reminder') < 4
     ON CONFLICT (dedupe_key) DO NOTHING`
  ).run();
  const sent = await flushQueue(ms);
  return `${r.meta.changes} reminders queued, ${sent} emails sent`;
}
