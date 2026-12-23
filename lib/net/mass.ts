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
import { linkNetwork, dropProfile, NETWORK_VERSION } from './network';
import { logError } from './security';
import { fitOf, parse, readAnswers, readQuestions, readRules, type Question, type Rules } from './fit';

export class MassError extends Error {}
const fail = (m: string): never => { throw new MassError(m); };

export const CONSENT_VERSION = '2026-12';
export const PLATFORMS = [['instagram', 'Instagram'], ['youtube', 'YouTube'], ['facebook', 'Facebook']] as const;
export const CONTACT_BY = ['WhatsApp', 'Phone call', 'Email'];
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
  WHEN k.needs_insurer = 1 AND m.insurer_at IS NULL THEN 'insurer'
  WHEN m.live_url IS NULL THEN 'post'
  ELSE 'live_check' END`;

export const STAGES = ['check', 'client', 'policy', 'draft', 'draft_check', 'insurer', 'post', 'live_check', 'completed', 'paid', 'rejected', 'dropped'] as const;
export type Stage = (typeof STAGES)[number];
export const STAGE_LABEL: Record<Stage, string> = {
  check: 'Colatch check', client: 'With client', policy: 'Policy pending', draft: 'Draft to come', draft_check: 'Draft to review', insurer: 'With insurer',
  post: 'To post', live_check: 'Live link to check', completed: 'Completed', paid: 'Paid', rejected: 'Not selected', dropped: 'Dropped out',
};
/** The extra step and the outside approver carry the campaign's own names: "Insurance policy", "App installed", "Product delivered"… */
export const stepName = (k: any): string => k?.step_name || 'Insurance policy';
export const approverName = (k: any): string => k?.approver_name || 'Insurer';
export const stageLabel = (s: string, k?: any): string => (s === 'policy' ? `${stepName(k)}: pending` : s === 'insurer' ? `With ${approverName(k)}` : STAGE_LABEL[s as Stage] || s);
export const actionLabel = (s: string, k?: any): string => ({ policy_applied: `${stepName(k)}: started`, policy_failed: `${stepName(k)}: not done`, policy_issued: `${stepName(k)}: done`, insurer_ok: `${approverName(k)} approved the draft (write who and when)`, insurer_changes: `${approverName(k)} wants changes` } as Record<string, string>)[s] || TEAM_STEPS[s]?.label || s;
/** Money and insurance products can't skip the written clearance, whatever is ticked. */
const REGULATED = /insur|polic(y|ies)|\bloan|invest|mutual fund|trading|demat|credit card|\bsip\b|deposit|crypto|betting|gambl/i;
/** What the creator reads on their own page. */
export const CREATOR_STATUS: Record<Stage, string> = {
  check: 'We are checking your profile.', client: 'Your profile is with the client for approval.',
  policy: 'You are approved. The Colatch team will guide you on the next step.', draft: 'You are approved. Send your draft.',
  draft_check: 'We are reviewing your draft.', insurer: 'Your draft is in its final review. Please wait before you post.', post: 'Your draft is approved. Post it and send the live link.',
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
  const step = text(f.step, 60), approver = text(f.approver, 60), needsStep = !!(f.needs_policy || step), needsApprover = !!(f.needs_insurer || approver);
  const gate = needsStep && (!step || !!f.step_gate || REGULATED.test(`${step} ${title} ${f.brief ?? ''}`));
  await env.DB.prepare(
    `INSERT INTO mass_campaigns (id, title, client, brief, target, weekly_target, starts_on, ends_on, needs_policy, needs_draft, needs_insurer, step_name, step_gate, approver_name, payout_paise, client_token, created_by)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
  ).bind(id, title, text(f.client, 120), String(f.brief ?? '').trim().slice(0, 4000) || null, target, whole(f.weekly_target || 0) || 0, f.starts_on, f.ends_on,
    needsStep ? 1 : 0, f.needs_draft || needsApprover ? 1 : 0, needsApprover ? 1 : 0, step, gate ? 1 : 0, approver, payout! * 100, newToken(), by).run();
  return id;
}
export const getCampaign = (id: string) =>
  env.DB.prepare('SELECT *, starts_on::text AS starts_on, ends_on::text AS ends_on FROM mass_campaigns WHERE id = ?').bind(id).first();
export const listCampaigns = async () => (await env.DB.prepare(
  `SELECT k.*, k.starts_on::text AS starts_on, k.ends_on::text AS ends_on, COUNT(m.id) registered, COUNT(m.completed_at) completed
   FROM mass_campaigns k LEFT JOIN mass_creators m ON m.campaign_id = k.id GROUP BY k.id ORDER BY k.created_at DESC`).all()).results;

export async function setStatus(id: string, status: string) {
  if (!['open', 'paused', 'closed'].includes(status)) fail('Unknown status.');
  await env.DB.prepare(`UPDATE mass_campaigns SET status = ?, closed_at = ${status === 'closed' ? 'now()' : 'NULL'} WHERE id = ?`).bind(status, id).run();
}
/** Vendor, client and creator links stop this many days after a campaign is closed. */
export const LINK_DAYS = 30;
const OPEN_LINK = `(k.closed_at IS NULL OR k.closed_at > now() - interval '${LINK_DAYS} days')`;
const rupees = (v: unknown, what: string): number => { const n = whole(v || 0); return n == null ? fail(`${what} must be a whole rupee amount.`) : n * 100; };
export async function saveSettings(id: string, f: Record<string, any>) {
  const k = (await getCampaign(id)) || fail('That campaign no longer exists.');
  const target = whole(f.target);
  if (!target || target > 100_000) fail('Target must be between 1 and 1,00,000 creators.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.ends_on || '') || f.ends_on <= k.starts_on) fail('The end date must be after the start date.');
  const email = f.client_email ? normEmail(f.client_email) || fail("The client's email does not look right.") : null;
  const payout = rupees(f.payout, 'Payout');
  if (payout !== Number(k.payout_paise) && (await env.DB.prepare('SELECT 1 AS x FROM mass_creators WHERE campaign_id = ? AND paid_at IS NOT NULL LIMIT 1').bind(id).first())) fail('Creators have already been paid, so the payout amount is fixed.');
  await env.DB.prepare(`UPDATE mass_campaigns SET brief = ?, target = ?, weekly_target = ?, ends_on = ?, client_email = ?, payout_paise = ?, agency_fee_approved_paise = ?, agency_fee_completed_paise = ?, vendor_fee_approved_paise = ?, vendor_fee_completed_paise = ? WHERE id = ?`)
    .bind(String(f.brief ?? '').trim().slice(0, 4000) || null, target, whole(f.weekly_target || 0) || 0, f.ends_on, email, payout, rupees(f.agency_a, 'Agency fee'), rupees(f.agency_c, 'Agency fee'), rupees(f.vendor_a, 'Vendor fee'), rupees(f.vendor_c, 'Vendor fee'), id).run();
}
/** Saves who the campaign is looking for, then sorts everyone already registered by the new rules. */
export async function saveWho(id: string, f: Record<string, any>): Promise<number> {
  let rules: Rules, questions: Question[];
  try { rules = readRules(f, CATEGORIES, PLATFORMS.map(([p]) => p)); questions = readQuestions(f); } catch (e: any) { return fail(e.message); }
  await env.DB.prepare('UPDATE mass_campaigns SET rules = ?::jsonb, questions = ?::jsonb WHERE id = ?').bind(JSON.stringify(rules), JSON.stringify(questions), id).run();
  const rows = (await env.DB.prepare("SELECT id, followers, city, state, language, category, platform, answers FROM mass_creators WHERE campaign_id = ? AND phone NOT LIKE 'deleted-%'").bind(id).all()).results as any[];
  for (let i = 0; i < rows.length; i += 1000) {
    const got = rows.slice(i, i + 1000).map((m) => ({ id: m.id, ...fitOf(rules, questions, { ...m, answers: parse(m.answers, {}) }) }));
    await env.DB.prepare('UPDATE mass_creators m SET fit = x.fit, misses = x.misses FROM jsonb_to_recordset(?::jsonb) AS x(id text, fit text, misses text) WHERE m.id = x.id').bind(JSON.stringify(got)).run();
  }
  return rows.length;
}
export async function recordClearance(id: string, ref: unknown, by: string) {
  const r = text(ref, 300);
  if (!r || r.length < 8) fail('Write who cleared it, the date and where the letter or email is kept.');
  const u = await env.DB.prepare('UPDATE mass_campaigns SET clearance_ref = ?, clearance_by = ?, clearance_at = now() WHERE id = ? AND needs_policy = 1 AND step_gate = 1').bind(r, by, id).run();
  if (!u.meta.changes) fail('This campaign has no step that needs a clearance.');
}
/** Null when policy and payment steps may go ahead, otherwise why not. */
export const lockedWhy = (k: any): string | null =>
  Number(k.needs_policy) === 1 && Number(k.step_gate) === 1 && !k.clearance_at ? 'Locked until the written legal clearance is recorded in Setup.' : null;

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
  `SELECT v.id, v.code, v.name, v.active, k.id campaign_id, k.title, k.brief, k.status, k.needs_policy, k.needs_draft, k.rules, k.questions
   FROM mass_vendors v JOIN mass_campaigns k ON k.id = v.campaign_id WHERE v.join_token = ? AND ${OPEN_LINK}`).bind(t).first() : null);
export const vendorByPortal = async (t: unknown) => (goodToken(t) ? env.DB.prepare(
  `SELECT v.*, k.title, k.status, k.needs_policy, k.needs_insurer, k.step_name, k.approver_name FROM mass_vendors v JOIN mass_campaigns k ON k.id = v.campaign_id WHERE v.portal_token = ? AND v.active = 1 AND ${OPEN_LINK}`).bind(t).first() : null);
export const campaignByClient = async (t: unknown) => (goodToken(t) ? env.DB.prepare(
  `SELECT k.*, k.starts_on::text AS starts_on, k.ends_on::text AS ends_on FROM mass_campaigns k WHERE k.client_token = ? AND k.status <> 'setup' AND ${OPEN_LINK}`).bind(t).first() : null);
export const creatorByToken = async (t: unknown) => (goodToken(t) ? env.DB.prepare(
  `SELECT m.*, k.title, k.brief, k.needs_policy, k.needs_draft, k.needs_insurer, k.step_name, k.step_gate, k.approver_name, k.status campaign_status, ${STAGE_SQL} stage
   FROM mass_creators m JOIN mass_campaigns k ON k.id = m.campaign_id WHERE m.token = ? AND ${OPEN_LINK}`).bind(t).first() : null);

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
  const qs = parse<Question[]>(v.questions, []);
  let answers: Record<string, string> = {};
  try { answers = readAnswers(qs, f); } catch (e: any) { fail(e.message); }
  const fits = fitOf(parse<Rules>(v.rules, {}), qs, { followers, city, state: text(f.state, 80), language: text(f.language, 80), category, platform, answers });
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
      `INSERT INTO mass_creators (id, campaign_id, vendor_id, ref, token, name, phone, email, platform, handle, followers, category, city, state, language, contact_by, audience_place, answers, fit, misses, consent_version, network_at, network_version)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?::jsonb,?,?,?,CASE WHEN ? = 1 THEN now() END,?)`
    ).bind(id, v.campaign_id, v.id, r, token, name, phone, email, platform, handle, followers, category, city, text(f.state, 80), text(f.language, 80), CONTACT_BY.includes(f.contact_by) ? f.contact_by : null, text(f.audience_place, 120), JSON.stringify(answers), fits.fit, fits.misses, CONSENT_VERSION, f.network ? 1 : 0, f.network ? NETWORK_VERSION : null).run();
    await t.prepare("INSERT INTO mass_events (campaign_id, creator_id, actor_kind, action) VALUES (?,?,'creator','registered')").bind(v.campaign_id, id).run();
    if (f.network) await t.prepare("INSERT INTO mass_events (campaign_id, creator_id, actor_kind, action) VALUES (?,?,'creator','network_joined')").bind(v.campaign_id, id).run();
    return r;
  });
  if (!ref) return fail('This profile, mobile number or email is already registered for this campaign.');
  await queue([id], 'mass_registered', 'registered');
  return { token, ref, id };
}

// ------------------------------------------------------------------ bulk steps
type Actor = { kind: 'team' | 'client' | 'creator'; id: string };
type Step = { set: string; where: string; needs?: 'reason'; locked?: boolean; mail?: Template; label: string; perm?: 'team' | 'finance' };
const LIVE = "m.dropped_at IS NULL AND m.completed_at IS NULL AND m.review <> 'rejected' AND m.client IS DISTINCT FROM 'rejected'";
export const TEAM_STEPS: Record<string, Step> = {
  send: { label: 'Profile OK, send to client', set: "review = 'ok', reviewed_at = now()", where: "m.review = 'new' AND m.dropped_at IS NULL" },
  reject: { label: 'Reject profile', set: "review = 'rejected', reviewed_at = now(), reject_reason = ?", where: "m.review = 'new' AND m.dropped_at IS NULL", needs: 'reason', mail: 'mass_rejected' },
  policy_applied: { label: 'Policy applied for', set: "policy = 'applied', policy_at = now()", where: `${LIVE} AND m.client = 'approved' AND k.needs_policy = 1 AND m.policy IN ('none','failed')`, locked: true },
  policy_failed: { label: 'Policy not issued', set: "policy = 'failed', policy_at = now()", where: `${LIVE} AND m.client = 'approved' AND k.needs_policy = 1 AND m.policy IN ('none','applied')`, locked: true },
  draft_ok: { label: 'Approve draft', set: "draft = 'approved', draft_note = NULL", where: `${LIVE} AND m.draft = 'submitted'`, mail: 'mass_draft_ok' },
  draft_changes: { label: 'Ask for changes', set: "draft = 'changes', draft_note = ?", where: `${LIVE} AND m.draft = 'submitted'`, needs: 'reason', mail: 'mass_changes' },
  insurer_ok: { label: 'Insurer approved the draft (write who and when)', set: 'insurer_at = now(), insurer_ref = ?, draft_note = NULL', where: `${LIVE} AND k.needs_insurer = 1 AND m.draft = 'approved' AND m.insurer_at IS NULL AND m.live_url IS NULL`, needs: 'reason', mail: 'mass_draft_ok' },
  insurer_changes: { label: 'Insurer wants changes', set: "draft = 'changes', draft_note = ?", where: `${LIVE} AND k.needs_insurer = 1 AND m.draft = 'approved' AND m.insurer_at IS NULL AND m.live_url IS NULL`, needs: 'reason', mail: 'mass_changes' },
  live_ok: { label: 'Live post is correct and has the ad label', set: 'live_ok_at = now()', where: `${LIVE} AND m.live_url IS NOT NULL AND m.live_ok_at IS NULL` },
  live_bad: { label: 'Live link is wrong', set: 'live_url = NULL, live_at = NULL, views = NULL, likes = NULL, comments = NULL, disclosure = NULL, found_at = NULL, measured_at = NULL, measure_note = NULL, draft_note = ?', where: `${LIVE} AND m.live_url IS NOT NULL AND m.live_ok_at IS NULL`, needs: 'reason', mail: 'mass_live_bad' },
  // Putting mistakes right. The history keeps both the mistake and the correction.
  undo_reject: { label: 'Undo our rejection', perm: 'team', set: "review = 'new', reviewed_at = NULL, reject_reason = NULL", where: "m.review = 'rejected' AND m.dropped_at IS NULL", needs: 'reason' },
  undo_client: { label: 'Send back to the client to decide again', perm: 'team', set: "client = NULL, client_at = NULL, reject_reason = NULL, reviewed_at = now()", where: "m.client IS NOT NULL AND m.dropped_at IS NULL AND m.completed_at IS NULL AND m.policy IN ('none','failed') AND m.draft = 'none' AND m.live_url IS NULL", needs: 'reason' },
  undo_drop: { label: 'Bring back into the campaign', perm: 'team', set: 'dropped_at = NULL, drop_reason = NULL', where: "m.dropped_at IS NOT NULL AND m.phone NOT LIKE 'deleted-%'", needs: 'reason' },
  reel_down: { label: 'Reel was removed, ask for it again', set: 'live_url = NULL, live_at = NULL, views = NULL, likes = NULL, comments = NULL, disclosure = NULL, found_at = NULL, measured_at = NULL, measure_note = NULL, live_ok_at = NULL, completed_at = NULL, draft_note = ?', where: 'm.completed_at IS NOT NULL AND m.paid_at IS NULL', needs: 'reason', mail: 'mass_live_bad' },
  issue: { label: 'Report a problem after payment', set: 'issue = ?', where: 'm.paid_at IS NOT NULL', needs: 'reason' },
  payout_back: { label: 'Bank returned the payout', perm: 'finance', set: 'paid_at = NULL, paid_ref = NULL', where: 'm.paid_at IS NOT NULL', needs: 'reason' },
  drop: { label: 'Dropped out', set: 'dropped_at = now(), drop_reason = ?', where: LIVE, needs: 'reason' },
};
const CLIENT_STEPS: Record<string, Step> = {
  approve: { label: 'Approve', set: "client = 'approved', client_at = now()", where: "m.review = 'ok' AND m.client IS NULL AND m.dropped_at IS NULL", mail: 'mass_approved' },
  decline: { label: 'Reject', set: "client = 'rejected', client_at = now(), reject_reason = ?", where: "m.review = 'ok' AND m.client IS NULL AND m.dropped_at IS NULL", needs: 'reason', mail: 'mass_rejected' },
};
export const MAX_BULK = 500;

const COMPLETE = `UPDATE mass_creators m SET completed_at = now() FROM mass_campaigns k WHERE k.id = m.campaign_id AND m.campaign_id = ? AND m.id = ANY(?)
  AND m.completed_at IS NULL AND m.dropped_at IS NULL AND m.review = 'ok' AND m.client = 'approved' AND m.live_ok_at IS NOT NULL
  AND (k.needs_policy = 0 OR m.policy = 'issued') AND (k.needs_draft = 0 OR m.draft = 'approved') AND (k.needs_insurer = 0 OR m.insurer_at IS NOT NULL) RETURNING m.id`;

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
    // A returned payout keeps its bank reference in the history, because the record itself is cleared.
    if (name === 'payout_back') await t.prepare("INSERT INTO mass_events (campaign_id, creator_id, actor_kind, actor_id, action, note) SELECT m.campaign_id, m.id, 'team', ?, 'payout_was', m.paid_ref FROM mass_creators m WHERE m.campaign_id = ? AND m.id = ANY(?) AND m.paid_at IS NOT NULL").bind(actor.id, campaignId, arr(list)).run();
    const done = (await t.prepare(
      `UPDATE mass_creators m SET ${step.set}, moved_at = now() FROM mass_campaigns k WHERE k.id = m.campaign_id AND m.campaign_id = ? AND m.id = ANY(?) AND ${step.where}${sc} RETURNING m.id`
    ).bind(...(step.set.includes('?') ? [why] : []), campaignId, arr(list), ...sv).all()).results.map((r: any) => r.id);
    if (!done.length) return { done, completed: 0 };
    await log(t, campaignId, done, actor, name, why);
    const fin = (await t.prepare(COMPLETE).bind(campaignId, arr(done)).all()).results.map((r: any) => r.id);
    if (fin.length) await log(t, campaignId, fin, { kind: actor.kind, id: actor.id }, 'completed', null);
    return { done, completed: fin.length };
  });
  // With an insurer in the chain, our own yes is not the go-ahead to post, so the creator isn't told yet.
  const early = name === 'draft_ok' && Number(k.needs_insurer) === 1;
  if (step.mail && !early && out.done.length) await queue(out.done, step.mail, `${name}:${Date.now()}`);
  return { changed: out.done.length, skipped: list.length - out.done.length, completed: out.completed };
}
/** Postgres array literal: works with both the real driver and the test one. */
const arr = (a: string[]) => `{${a.map((x) => `"${x.replace(/["\\]/g, '')}"`).join(',')}}`;
const log = (t: any, campaignId: string, ids: string[], a: Actor, action: string, note: string | null) => t.prepare(
  'INSERT INTO mass_events (campaign_id, creator_id, actor_kind, actor_id, action, note) SELECT ?, x, ?, ?, ?, ? FROM unnest(?::text[]) x'
).bind(campaignId, a.kind, a.id, action, note, arr(ids)).run();

export async function teamStep(campaignId: string, step: string, ids: string[], reason: unknown, me: { id: string; role: string }) {
  const perm = (Object.prototype.hasOwnProperty.call(TEAM_STEPS, step) && TEAM_STEPS[step].perm) || 'shortlist';
  if (!can(me.role, perm)) fail(perm === 'shortlist' ? 'Your role can only view this.' : perm === 'finance' ? 'Only finance can do this.' : 'Ask an owner or admin to do this.');
  const r = await run(TEAM_STEPS, campaignId, step, ids, reason, { kind: 'team', id: me.id }, scopeFor(me));
  if (r.changed && (step === 'send' || step === 'undo_client')) await tellClient(campaignId);
  // Never holds up the campaign: anything missed here is picked up by the daily job.
  if (r.changed && step === 'send') await linkNetwork().catch((e) => logError('mass.network', e));
  return r;
}
/** The approver's name is kept with every decision: the client's written approval is what fees are based on. */
export async function clientStep(campaignId: string, step: string, ids: string[], reason: unknown, approver: unknown) {
  const who = text(approver, 80);
  if (!who || who.length < 3) return fail('Write your full name first. It is saved with your decision.');
  return run(CLIENT_STEPS, campaignId, step, ids, reason, { kind: 'client', id: who }, { all: true });
}
/** Tells the client a batch is waiting, at most once an hour. */
async function tellClient(campaignId: string) {
  await env.DB.prepare(`INSERT INTO notifications (channel, to_kind, to_id, to_address, template, payload, dedupe_key, status)
    SELECT 'email', 'brand', k.id, k.client_email, 'mass_client', jsonb_build_object('title', k.title, 'token', k.client_token), 'mass:' || k.id || ':client:' || to_char(now(), 'YYYY-MM-DD-HH24'), 'queued'
    FROM mass_campaigns k WHERE k.id = ? AND k.client_email IS NOT NULL ON CONFLICT (dedupe_key) DO NOTHING`).bind(campaignId).run();
}

// ------------------------------------------------------------------ one creator: corrections, leaving, deletion
/** Fixes a mistyped mobile, email or handle, then sends the creator their private link again. */
export async function fixContact(campaignId: string, id: string, f: Record<string, any>, me: { id: string; role: string }) {
  if (!can(me.role, 'shortlist')) fail('Your role can only view this.');
  const m = (await getCreator(campaignId, id, scopeFor(me))) || fail('That creator is not one of yours.');
  if (String(m.phone).startsWith('deleted-')) fail('This creator asked for their details to be deleted.');
  const phone = normPhone(f.phone) || fail('Add a 10-digit Indian mobile number.');
  const email = normEmail(f.email) || fail('Add a valid email address.');
  const handle = normProfile(m.platform, f.handle) || fail('Add the profile handle or profile link.');
  if (handle !== m.handle && m.client) fail('The client has already decided on this profile, so the handle is fixed. An admin can send it back to the client first.');
  const changed = [phone !== m.phone && 'mobile', email !== m.email && 'email', handle !== m.handle && 'handle'].filter(Boolean).join(', ');
  try {
    await env.DB.prepare('UPDATE mass_creators SET phone = ?, email = ?, handle = ? WHERE id = ?').bind(phone, email, handle, id).run();
  } catch (e: any) {
    if (e?.code === '23505') fail('Another creator in this campaign already has that mobile, email or handle.');
    throw e;
  }
  if (handle !== m.handle && m.creator_id) {
    // The profile was made for the wrong handle: undo it and make the right one.
    await env.DB.tx(async (t: any) => { await t.prepare('UPDATE mass_creators SET creator_id = NULL WHERE id = ?').bind(id).run(); await dropProfile(t, m.creator_id); });
    await linkNetwork().catch((e) => logError('mass.network', e));
  }
  await log(env.DB, campaignId, [id], { kind: 'team', id: me.id }, 'link_sent', changed ? `Corrected: ${changed}` : null);
  await queue([id], 'mass_registered', `again:${Date.now()}`);
}
/** The creator leaves by themselves, any time before their post is completed. */
export async function leave(token: string) {
  const m = (await creatorByToken(token)) || fail('That link does not work any more.');
  const r = await env.DB.prepare(`UPDATE mass_creators m SET dropped_at = now(), drop_reason = 'Left the campaign', moved_at = now() WHERE m.id = ? AND ${LIVE}`).bind(m.id).run();
  if (!r.meta.changes) fail('You can no longer leave from here. Write to marketing@colatch.com with your ID.');
  await log(env.DB, m.campaign_id, [m.id], { kind: 'creator', id: m.id }, 'left', null);
}
/** Deletes a person's details on request. Payment records have to be kept, so completed and paid creators are refused here. */
export async function eraseCreator(campaignId: string, id: string, me: { id: string; role: string }) {
  if (!can(me.role, 'team')) fail('Ask an owner or admin to do this.');
  await env.DB.tx(async (t: any) => {
    const gone = `deleted-${id}`;
    const was = await t.prepare('SELECT creator_id FROM mass_creators WHERE id = ? AND campaign_id = ? FOR UPDATE').bind(id, campaignId).first();
    const r = await t.prepare(`UPDATE mass_creators SET name = 'Deleted', phone = ?, email = ?, handle = ?, token = ?, followers = NULL, category = NULL, city = NULL, state = NULL, language = NULL, contact_by = NULL, audience_place = NULL, answers = NULL, fit = NULL, misses = NULL, insurer_ref = NULL, network_at = NULL, network_version = NULL, creator_id = NULL,
      draft_url = NULL, live_url = NULL, views = NULL, likes = NULL, comments = NULL, disclosure = NULL, found_at = NULL, measured_at = NULL, measure_note = NULL, draft_note = NULL, policy_ref = NULL, dropped_at = COALESCE(dropped_at, now()), drop_reason = 'Details deleted on request', moved_at = now()
      WHERE id = ? AND campaign_id = ? AND completed_at IS NULL AND paid_at IS NULL`).bind(gone, gone, gone, newToken(), id, campaignId).run();
    if (!r.meta.changes) fail('This creator is completed or paid, so accounting records must be kept. Check with your lawyer what can be deleted.');
    if (was?.creator_id) await dropProfile(t, was.creator_id);
    await t.prepare('DELETE FROM mass_post_metrics WHERE creator_id = ?').bind(id).run();
    await t.prepare('DELETE FROM notifications WHERE to_id = ?').bind(id).run();
    await t.prepare('UPDATE mass_events SET note = NULL WHERE creator_id = ?').bind(id).run();
    await log(t, campaignId, [id], { kind: 'team', id: me.id }, 'erased', null);
  });
}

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
  if (!Number(k.needs_policy)) fail('This campaign has no such step.');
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
export async function addFunds(campaignId: string, rupees: unknown, bankRef: unknown, me: { id: string; role: string }, kind: 'in' | 'refund' = 'in') {
  if (!can(me.role, 'finance')) fail('Only finance can record money.');
  const n = whole(rupees);
  if (!n) fail('Add the amount in whole rupees.');
  const ref = text(bankRef, 60);
  if (!ref || ref.length < 4) fail('Add the bank reference (UTR).');
  await env.DB.tx(async (t: any) => {
    const k = (await t.prepare('SELECT * FROM mass_campaigns WHERE id = ? FOR UPDATE').bind(campaignId).first()) || fail('That campaign no longer exists.');
    const r = await t.prepare('INSERT INTO mass_funds (id, campaign_id, amount_paise, bank_ref, recorded_by, kind) VALUES (?,?,?,?,?,?) ON CONFLICT DO NOTHING')
      .bind(crypto.randomUUID(), campaignId, n! * 100, ref!.toUpperCase(), me.id, kind).run();
    if (!r.meta.changes) fail('That bank reference is already recorded.');
    if ((await money(k, t)).balance < 0) fail('Not saved. That refund is more than the money left in this campaign.');
  });
}
const APPROVED = "COUNT(m.id) FILTER (WHERE m.client = 'approved' AND m.dropped_at IS NULL)";
/** What each vendor has earned, been paid and is owed. Dropped creators don't count. */
export async function vendorMoney(k: any) {
  const rows = (await env.DB.prepare(`SELECT v.id, v.code, v.name, ${APPROVED} approved, COUNT(m.completed_at) completed,
      (SELECT COALESCE(SUM(p.amount_paise),0) FROM mass_vendor_payments p WHERE p.vendor_id = v.id) paid
    FROM mass_vendors v LEFT JOIN mass_creators m ON m.vendor_id = v.id WHERE v.campaign_id = ? GROUP BY v.id ORDER BY v.code`).bind(k.id).all()).results;
  return rows.map((r: any) => {
    const earned = Number(r.approved) * Number(k.vendor_fee_approved_paise) + Number(r.completed) * Number(k.vendor_fee_completed_paise);
    return { ...r, earned, paid: Number(r.paid), due: earned - Number(r.paid) };
  });
}
export async function payVendor(campaignId: string, f: Record<string, any>, me: { id: string; role: string }) {
  if (!can(me.role, 'finance')) fail('Only finance can record payments.');
  const n = whole(f.amount), ref = text(f.bank_ref, 60), inv = text(f.invoice_no, 60);
  if (!n) fail('Add the amount in whole rupees.');
  if (!ref || ref.length < 4) fail('Add the bank reference (UTR).');
  if (!inv) fail("Add the vendor's invoice number.");
  await env.DB.tx(async (t: any) => {
    const k = (await t.prepare('SELECT * FROM mass_campaigns WHERE id = ? FOR UPDATE').bind(campaignId).first()) || fail('That campaign no longer exists.');
    const v = (await t.prepare(`SELECT v.id, ${APPROVED} approved, COUNT(m.completed_at) completed FROM mass_vendors v LEFT JOIN mass_creators m ON m.vendor_id = v.id WHERE v.id = ? AND v.campaign_id = ? GROUP BY v.id`).bind(String(f.vendor || ''), campaignId).first()) || fail('Pick a vendor.');
    const r = await t.prepare('INSERT INTO mass_vendor_payments (id, campaign_id, vendor_id, amount_paise, invoice_no, bank_ref, recorded_by) VALUES (?,?,?,?,?,?,?) ON CONFLICT DO NOTHING')
      .bind(crypto.randomUUID(), campaignId, v.id, n! * 100, inv!.toUpperCase(), ref!.toUpperCase(), me.id).run();
    if (!r.meta.changes) fail('That invoice number or bank reference is already recorded.');
    const paid = Number((await t.prepare('SELECT SUM(amount_paise) n FROM mass_vendor_payments WHERE vendor_id = ?').bind(v.id).first()).n);
    const earned = Number(v.approved) * Number(k.vendor_fee_approved_paise) + Number(v.completed) * Number(k.vendor_fee_completed_paise);
    if (paid > earned) fail(`Not saved. This vendor has earned ₹${Math.round(earned / 100).toLocaleString('en-IN')} in all, and this would take their payments to ₹${Math.round(paid / 100).toLocaleString('en-IN')}.`);
  });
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
  const r = await t.prepare(`SELECT (SELECT COALESCE(SUM(CASE WHEN kind = 'refund' THEN -amount_paise ELSE amount_paise END),0) FROM mass_funds WHERE campaign_id = ?) received,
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
export type ListOpts = { fit?: string; stage?: string; show?: string; vendor?: string; q?: string; page?: number; size?: number };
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
  if (o.fit && ['yes', 'check', 'no'].includes(o.fit)) { w.push('q.fit = ?'); v.push(o.fit); }
  if (o.vendor) { w.push('q.vendor_id = ?'); v.push(o.vendor); }
  const s = String(o.q || '').trim().replace(/^@/, '').slice(0, 80);
  if (s) { const like = `%${s.replace(/[\\%_]/g, '\\$&')}%`; w.push('(q.name LIKE ? OR q.handle LIKE ? OR q.ref LIKE ? OR q.city LIKE ?)'); v.push(like, like, like, like); }
  const base = `FROM (SELECT m.*, v.code vendor_code, v.name vendor_name, k.step_name, k.approver_name, ${STAGE_SQL} stage FROM mass_creators m JOIN mass_campaigns k ON k.id = m.campaign_id JOIN mass_vendors v ON v.id = m.vendor_id WHERE m.campaign_id = ?${sc}) q ${w.length ? 'WHERE ' + w.join(' AND ') : ''}`;
  const total = Number((await env.DB.prepare(`SELECT COUNT(*) n ${base}`).bind(campaignId, ...sv, ...v).first()).n);
  const pages = Math.max(1, Math.ceil(total / size));
  const page = Math.min(Math.max(1, Math.floor(Number(o.page) || 1)), pages);
  const rows = (await env.DB.prepare(`SELECT q.* ${base} ORDER BY q.moved_at, q.ref LIMIT ${size} OFFSET ${(page - 1) * size}`).bind(campaignId, ...sv, ...v).all()).results;
  return { rows, total, page, pages, size, from: total ? (page - 1) * size + 1 : 0, to: (page - 1) * size + rows.length };
}
/**
 * A WhatsApp chat with the right message already typed. A person presses Send, so it needs no Meta approval.
 * Null when there is nothing useful to say or the details were deleted.
 */
export function whatsappLink(m: any, title: string, site: string): string | null {
  if (!/^[6-9]\d{9}$/.test(String(m.phone))) return null;
  const say: Partial<Record<Stage, string>> = {
    policy: 'You are approved. The Colatch team will guide you on the next step.',
    draft: m.draft_note ? `Please change this in your draft: ${m.draft_note}` : 'You are approved. Please send your draft.',
    post: m.draft_note ? `Please send your live link again: ${m.draft_note}` : 'Please post your content with the paid partnership or #ad label, then send the live link.',
    completed: 'All done. Your payment is being processed.', paid: 'Your payment has been sent.', check: 'You are registered.',
  };
  const line = say[m.stage as Stage];
  return line ? `https://wa.me/91${m.phone}?text=${encodeURIComponent(`Hi ${m.name}, this is Colatch about "${title}" (${m.ref}). ${line}\n\nYour private page: ${site}/mc/me/${m.token}`)}` : null;
}
/** One creator, or null when it is outside what this person may see. */
export async function getCreator(campaignId: string, id: string, scope: Scope) {
  const [sc, sv] = scopeSql(scope);
  return env.DB.prepare(`SELECT m.*, v.code vendor_code, v.name vendor_name, k.step_name, k.approver_name, ${STAGE_SQL} stage FROM mass_creators m JOIN mass_campaigns k ON k.id = m.campaign_id JOIN mass_vendors v ON v.id = m.vendor_id WHERE m.campaign_id = ? AND m.id = ?${sc}`).bind(campaignId, id, ...sv).first();
}
/** Conversion, typical waiting times and first-time approvals. Medians, so a few stuck people don't hide the normal pace. */
export async function funnel(campaignId: string, scope: Scope) {
  const [sc, sv] = scopeSql(scope);
  const med = (a: string, b: string, as: string) => `percentile_cont(0.5) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM ${b} - ${a}) / 86400.0) FILTER (WHERE ${a} IS NOT NULL AND ${b} IS NOT NULL AND ${b} >= ${a}) ${as}`;
  const r: any = await env.DB.prepare(`SELECT COUNT(*) registered, COUNT(*) FILTER (WHERE m.review = 'ok') eligible, COUNT(*) FILTER (WHERE m.client = 'approved') approved, COUNT(*) FILTER (WHERE m.client = 'approved' AND m.policy = 'issued') issued, COUNT(m.live_at) FILTER (WHERE m.client = 'approved') posted, COUNT(m.completed_at) completed,
      COUNT(*) FILTER (WHERE m.dropped_at IS NOT NULL AND m.review <> 'rejected' AND m.client IS DISTINCT FROM 'rejected') dropped, COUNT(*) FILTER (WHERE m.review = 'rejected' OR m.client = 'rejected') rejected,
      ${med('m.created_at', 'm.reviewed_at', 'd_check')}, ${med('m.reviewed_at', 'm.client_at', 'd_client')}, ${med('m.client_at', "(CASE WHEN m.policy = 'issued' THEN m.policy_at END)", 'd_policy')}, ${med('m.client_at', 'm.live_at', 'd_live')}, ${med('m.created_at', 'm.completed_at', 'd_all')}
     FROM mass_creators m WHERE m.campaign_id = ? AND m.phone NOT LIKE 'deleted-%'${sc}`).bind(campaignId, ...sv).first();
  const d: any = await env.DB.prepare(`SELECT COUNT(*) n, COUNT(*) FILTER (WHERE NOT q.redo) first_time FROM (SELECT m.id, EXISTS (SELECT 1 FROM mass_events e WHERE e.creator_id = m.id AND e.action IN ('draft_changes','insurer_changes')) redo
     FROM mass_creators m JOIN mass_campaigns k ON k.id = m.campaign_id WHERE m.campaign_id = ? AND m.draft = 'approved' AND (k.needs_insurer = 0 OR m.insurer_at IS NOT NULL)${sc}) q`).bind(campaignId, ...sv).first();
  const x = Object.fromEntries(Object.entries(r).map(([a, b]) => [a, b == null ? null : Number(b)])) as Record<string, number | null>;
  // People still on their way count at the rate of those already settled. Too few settled: no estimate.
  const settled = x.completed! + x.dropped! + x.rejected!, rate = settled ? x.completed! / settled : 0;
  const k = await getCampaign(campaignId), gap = Number(k?.target || 0) - x.completed! - (x.registered! - settled) * rate;
  return { ...x, needMore: settled >= 20 && rate > 0 ? Math.max(0, Math.ceil(gap / rate)) : null, drafts: Number(d.n), firstTime: Number(d.first_time) } as any;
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
     FROM (SELECT m.*, k.title, ${STAGE_SQL} stage FROM mass_creators m JOIN mass_campaigns k ON k.id = m.campaign_id WHERE k.status = 'open' AND m.moved_at < now() - interval '2 days' AND (k.needs_policy = 0 OR k.step_gate = 0 OR k.clearance_at IS NOT NULL OR m.policy = 'issued')) q
     WHERE (q.stage IN ('draft','post') OR (q.stage = 'policy' AND q.policy <> 'failed'))
       AND NOT EXISTS (SELECT 1 FROM notifications n WHERE n.to_id = q.id AND n.template = 'mass_reminder' AND n.created_at > now() - interval '3 days')
       AND (SELECT COUNT(*) FROM notifications n WHERE n.to_id = q.id AND n.template = 'mass_reminder') < 4
     ON CONFLICT (dedupe_key) DO NOTHING`
  ).run();
  // The client hears once a day while creators have waited more than 24 hours for a decision.
  await env.DB.prepare(`INSERT INTO notifications (channel, to_kind, to_id, to_address, template, payload, dedupe_key, status)
    SELECT 'email', 'brand', k.id, k.client_email, 'mass_client', jsonb_build_object('title', k.title, 'token', k.client_token), 'mass:' || k.id || ':client-wait:' || to_char(now(), 'YYYY-MM-DD'), 'queued'
    FROM mass_campaigns k WHERE k.status = 'open' AND k.client_email IS NOT NULL AND EXISTS (SELECT 1 FROM mass_creators m WHERE m.campaign_id = k.id AND m.review = 'ok' AND m.client IS NULL AND m.dropped_at IS NULL AND m.reviewed_at < now() - interval '24 hours')
    ON CONFLICT (dedupe_key) DO NOTHING`).run();
  // An email that failed (provider down, for example) is tried again, up to 3 times in 3 days.
  await env.DB.prepare("UPDATE notifications SET status = 'queued' WHERE status = 'failed' AND template LIKE 'mass\\_%' AND attempts < 3 AND created_at > now() - interval '3 days'").run();
  await linkNetwork().catch((e) => logError('mass.network', e));
  const sent = await flushQueue(ms);
  return `${r.meta.changes} reminders queued, ${sent} emails sent`;
}
