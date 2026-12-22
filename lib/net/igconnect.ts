// A creator connects their own Instagram (Instagram API with Instagram Login), with their permission.
//
// What it gives that nothing else can: the real audience split (age, gender, top cities) from Instagram,
// follower count straight from Instagram, and views on their own posts for automatic tracking.
// Needs IG_APP_ID and IG_APP_SECRET (a Meta app with the Instagram product and Instagram Login), and the
// redirect URL <site>/api/net/ig/callback added in the app. The long-lived token (60 days) is sealed with
// SETTINGS_ENCRYPTION_KEY and refreshed by the daily job. The creator can disconnect at any time.
import { env } from './env';
import { sealText, openText } from './aikey';
import { readAudience } from './audience';

const GRAPH = 'https://graph.instagram.com/v26.0';
export const SCOPES = 'instagram_business_basic,instagram_business_manage_insights';

export function igLoginReady(): boolean {
  const e: any = env;
  return String(e.IG_APP_ID || '').length > 5 && String(e.IG_APP_SECRET || '').length > 10;
}

export function siteUrl(): string {
  return String((env as any).SITE_URL || 'https://colatch-connect.vercel.app').replace(/\/$/, '');
}
export const redirectUri = () => `${siteUrl()}/api/net/ig/callback`;

export async function authorizeUrl(creatorId: string): Promise<string> {
  const b = new Uint8Array(18);
  crypto.getRandomValues(b);
  const state = btoa(String.fromCharCode(...b)).replace(/[+/=]/g, '');
  await env.DB.prepare("DELETE FROM oauth_states WHERE created_at < now() - interval '1 hour'").run().catch(() => null);
  await env.DB.prepare('INSERT INTO oauth_states (state, creator_id) VALUES (?, ?)').bind(state, creatorId).run();
  const p = new URLSearchParams({ client_id: String((env as any).IG_APP_ID), redirect_uri: redirectUri(), response_type: 'code', scope: SCOPES, state });
  return `https://www.instagram.com/oauth/authorize?${p}`;
}

async function getJson(url: string, init?: RequestInit) {
  const r = await fetch(url, { ...init, signal: AbortSignal.timeout(10000) });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok || j.error || j.error_message) throw new Error(j?.error?.message || j?.error_message || `Instagram error ${r.status}`);
  return j;
}

/** OAuth callback: swap the code for a long-lived token, save it, pull the profile and audience. */
export async function finishConnect(state: string, code: string): Promise<{ creatorId: string; username: string }> {
  const row: any = await env.DB.prepare("SELECT creator_id FROM oauth_states WHERE state=? AND created_at > now() - interval '1 hour'").bind(state).first();
  if (!row) throw new Error('This connect link expired. Start again from your profile.');
  await env.DB.prepare('DELETE FROM oauth_states WHERE state=?').bind(state).run();
  const e: any = env;
  const form = new URLSearchParams({ client_id: String(e.IG_APP_ID), client_secret: String(e.IG_APP_SECRET), grant_type: 'authorization_code', redirect_uri: redirectUri(), code });
  const short = await getJson('https://api.instagram.com/oauth/access_token', { method: 'POST', body: form });
  const long = await getJson(`https://graph.instagram.com/access_token?grant_type=ig_exchange_token&client_secret=${encodeURIComponent(String(e.IG_APP_SECRET))}&access_token=${encodeURIComponent(short.access_token)}`);
  const me = await getJson(`${GRAPH}/me?fields=user_id,username&access_token=${encodeURIComponent(long.access_token)}`);
  const expires = new Date(Date.now() + Number(long.expires_in || 5184000) * 1000).toISOString();
  await env.DB.prepare(`INSERT INTO creator_ig_links (creator_id, ig_user_id, username, token, expires_at, refreshed_at) VALUES (?,?,?,?,?,now())
    ON CONFLICT (creator_id) DO UPDATE SET ig_user_id=EXCLUDED.ig_user_id, username=EXCLUDED.username, token=EXCLUDED.token, expires_at=EXCLUDED.expires_at, refreshed_at=now(), last_error=NULL`)
    .bind(row.creator_id, String(me.user_id || short.user_id), me.username || null, JSON.stringify(await sealText(long.access_token)), expires).run();
  await syncCreator(row.creator_id).catch(() => null);
  return { creatorId: row.creator_id, username: me.username || '' };
}

export async function linkFor(creatorId: string) {
  return (await env.DB.prepare('SELECT creator_id, ig_user_id, username, expires_at, connected_at, refreshed_at, last_error FROM creator_ig_links WHERE creator_id=?').bind(creatorId).first().catch(() => null)) as any;
}

export async function tokenFor(creatorId: string): Promise<{ token: string; igId: string } | null> {
  const r: any = await env.DB.prepare('SELECT token, ig_user_id FROM creator_ig_links WHERE creator_id=?').bind(creatorId).first().catch(() => null);
  if (!r) return null;
  try { return { token: await openText(typeof r.token === 'string' ? JSON.parse(r.token) : r.token), igId: r.ig_user_id }; } catch { return null; }
}

export async function disconnect(creatorId: string) {
  await env.DB.prepare('DELETE FROM creator_ig_links WHERE creator_id=?').bind(creatorId).run();
  // These were private to the creator, so they go when the permission goes.
  await env.DB.prepare('UPDATE creators SET insights = NULL WHERE id = ?').bind(creatorId).run();
}

export type Insights = { days: number; at: string; reach?: number; views?: number; accounts_engaged?: number; profile_views?: number };
/** Account totals for the last 28 days. Asked one by one: Instagram retires metrics, and one missing number must not lose the others. */
async function insights(igId: string, token: string): Promise<Insights | null> {
  const until = Math.floor(Date.now() / 1000), since = until - 28 * 86400;
  const out: any = {};
  await Promise.all((['reach', 'views', 'accounts_engaged', 'profile_views'] as const).map(async (m) => {
    const j = await getJson(`${GRAPH}/${igId}/insights?metric=${m}&period=day&metric_type=total_value&since=${since}&until=${until}&access_token=${encodeURIComponent(token)}`).catch(() => null);
    const v = j?.data?.[0]?.total_value?.value;
    if (typeof v === 'number' && isFinite(v)) out[m] = v;
  }));
  return Object.keys(out).length ? { days: 28, at: new Date().toISOString(), ...out } : null;
}

const MAP_AGE: Record<string, string> = { '13-17': '13-17', '18-24': '18-24', '25-34': '25-34', '35-44': '35-44', '45-54': '45+', '55-64': '45+', '65+': '45+' };

/** Instagram follower_demographics results → the app's Audience shape (percentages, 1 decimal). */
export function toAudience(by: { age?: Array<[string, number]>; gender?: Array<[string, number]>; city?: Array<[string, number]> }) {
  const pctOf = (rows: Array<[string, number]>) => { const t = rows.reduce((s, [, n]) => s + n, 0); return t ? rows.map(([k, n]) => [k, Math.round((n / t) * 1000) / 10] as [string, number]) : []; };
  const age: Record<string, number> = {};
  for (const [k, v] of pctOf(by.age || [])) { const b = MAP_AGE[k]; if (b) age[b] = Math.round(((age[b] || 0) + v) * 10) / 10; }
  const g = Object.fromEntries(pctOf(by.gender || []));
  const gender = by.gender?.length ? { women: g.F || 0, men: g.M || 0, other: g.U || 0 } : null;
  const cities = pctOf(by.city || []).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => ({ name: k.split(',')[0].trim(), pct: v }));
  return readAudience({ cities, gender, age: Object.keys(age).length ? age : null });
}

async function demographics(igId: string, token: string, breakdown: 'age' | 'gender' | 'city'): Promise<Array<[string, number]>> {
  const j = await getJson(`${GRAPH}/${igId}/insights?metric=follower_demographics&period=lifetime&metric_type=total_value&breakdown=${breakdown}&access_token=${encodeURIComponent(token)}`);
  const res = j.data?.[0]?.total_value?.breakdowns?.[0]?.results ?? [];
  return res.map((x: any) => [String(x.dimension_values?.[0] ?? ''), Number(x.value || 0)] as [string, number]).filter(([k]: [string, number]) => k);
}

/** Pull followers and the audience split into the creator's record. */
export async function syncCreator(creatorId: string): Promise<string> {
  const t = await tokenFor(creatorId);
  if (!t) return 'not connected';
  try {
    const me = await getJson(`${GRAPH}/me?fields=user_id,username,followers_count,follows_count,media_count&access_token=${encodeURIComponent(t.token)}`);
    const [age, gender, city] = await Promise.all((['age', 'gender', 'city'] as const).map((b) => demographics(t.igId, t.token, b).catch(() => [] as Array<[string, number]>)));
    const aud = toAudience({ age, gender, city });
    const ins = await insights(t.igId, t.token);
    await env.DB.prepare(`UPDATE creators SET followers=COALESCE(?, followers), following=COALESCE(?, following), media_count=COALESCE(?, media_count), insights=COALESCE(?::jsonb, insights), owner_verified=1,
      audience = COALESCE(?::jsonb, audience), audience_source = CASE WHEN ?::jsonb IS NULL THEN audience_source ELSE 'instagram_api' END,
      audience_updated_at = CASE WHEN ?::jsonb IS NULL THEN audience_updated_at ELSE now() END, metrics_source='instagram_login', last_synced_at=datetime('now') WHERE id=?`)
      .bind(me.followers_count ?? null, me.follows_count ?? null, me.media_count ?? null, ins ? JSON.stringify(ins) : null, aud ? JSON.stringify(aud) : null, aud ? JSON.stringify(aud) : null, aud ? JSON.stringify(aud) : null, creatorId).run();
    await env.DB.prepare('UPDATE creator_ig_links SET last_error=NULL WHERE creator_id=?').bind(creatorId).run();
    return aud ? 'synced with audience' : 'synced (Instagram shares the audience split from 100 followers)';
  } catch (e) {
    const msg = (e instanceof Error ? e.message : 'error').slice(0, 300);
    await env.DB.prepare('UPDATE creator_ig_links SET last_error=? WHERE creator_id=?').bind(msg, creatorId).run();
    return `error: ${msg}`;
  }
}

/** Views/likes/comments of one of the creator's own posts, by its link. Used by post tracking when connected. */
export async function ownPostMetrics(creatorId: string, code: string) {
  const t = await tokenFor(creatorId);
  if (!t) return null;
  const list = await getJson(`${GRAPH}/me/media?fields=id,permalink,caption,like_count,comments_count&limit=50&access_token=${encodeURIComponent(t.token)}`);
  const m = (list.data ?? []).find((x: any) => String(x.permalink || '').includes(`/${code}`));
  if (!m) return null;
  let views: number | null = null;
  try {
    const ins = await getJson(`${GRAPH}/${m.id}/insights?metric=views&access_token=${encodeURIComponent(t.token)}`);
    views = Number(ins.data?.[0]?.values?.[0]?.value ?? ins.data?.[0]?.total_value?.value ?? NaN);
    if (!isFinite(views)) views = null;
  } catch { /* views not available for this media type */ }
  return { views, likes: m.like_count ?? null, comments: m.comments_count ?? null, caption: m.caption ?? null };
}

/** Daily job: refresh tokens a week old (they last 60 days) and re-sync the audience, within a time budget. */
export async function refreshLinks(limit = 30, budgetMs = 12_000): Promise<string> {
  if (!igLoginReady()) return 'not connected';
  const { withBudget } = await import('./posttrack');
  const rows = ((await env.DB.prepare("SELECT creator_id FROM creator_ig_links WHERE refreshed_at < now() - interval '7 days' ORDER BY refreshed_at LIMIT ?").bind(limit).all()).results ?? []) as any[];
  const r = await withBudget(rows, async (row: any) => {
    const t = await tokenFor(row.creator_id);
    if (!t) return false;
    try {
      const j = await getJson(`https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(t.token)}`);
      await env.DB.prepare('UPDATE creator_ig_links SET token=?, expires_at=?, refreshed_at=now() WHERE creator_id=?').bind(JSON.stringify(await sealText(j.access_token)), new Date(Date.now() + Number(j.expires_in || 5184000) * 1000).toISOString(), row.creator_id).run();
      await syncCreator(row.creator_id);
      return true;
    } catch (e) {
      await env.DB.prepare('UPDATE creator_ig_links SET last_error=?, refreshed_at=now() WHERE creator_id=?').bind((e instanceof Error ? e.message : 'error').slice(0, 300), row.creator_id).run();
      return false;
    }
  }, budgetMs, 3);
  return `${r.ok} of ${rows.length} refreshed${r.left ? `, ${r.left} left for tomorrow` : ''}`;
}
