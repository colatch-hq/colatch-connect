// What a creator's last posts say, worked out only from numbers Instagram gave us. Nothing here is estimated.
//  - medians, not only averages: one viral reel must not make an ordinary month look big
//  - hidden or missing numbers are left out of the sums, never counted as zero
//  - notes say what is unusual and show the figure; they never call an account fake, because public numbers can't prove that
//  - no note without at least 10 posts to judge from
import { env } from './env';
import { disclosureOf } from './posttrack';
import type { IgProfile } from './meta';

export type Past = { brand: string; at: string | null; url: string | null };
export type Metrics = {
  at: string; posts: number; from: string | null; to: string | null; reels: number;
  median_views: number | null; best_views: number | null; median_likes: number | null; median_comments: number | null; median_er: number | null;
  per_week: number | null; reel_share: number | null; ads: number | null; past: Past[]; top: Array<{ url: string; views: number | null; likes: number | null }>;
  notes: Array<{ k: string; text: string }>;
};
export const MIN_POSTS = 10;
const nums = (a: any[]) => a.filter((x) => x != null && isFinite(Number(x))).map(Number).sort((x, y) => x - y);
export const quantile = (a: number[], q: number): number | null => { if (!a.length) return null; const i = (a.length - 1) * q, l = Math.floor(i); return a[l] + (a[Math.min(l + 1, a.length - 1)] - a[l]) * (i - l); };
const mid = (a: any[]) => quantile(nums(a), 0.5);
const round = (n: number | null) => (n == null ? null : Math.round(n));
const say = (n: number) => Math.round(n).toLocaleString('en-IN');

export function postStats(p: IgProfile, now = Date.now()): Metrics {
  const m = p.recent || [], f = p.followers || 0;
  const times = m.map((x) => Date.parse(x.timestamp || '')).filter(isFinite).sort((a, b) => a - b);
  const reels = m.filter((x) => x.media_product_type === 'REELS'), views = nums(reels.map((x) => x.view_count));
  const er = f ? mid(m.filter((x) => x.like_count != null).map((x) => ((Number(x.like_count) + Number(x.comments_count || 0)) / f) * 100)) : null;
  const span = times.length > 1 ? (times[times.length - 1] - times[0]) / 864e5 : 0;
  const captioned = m.filter((x) => x.caption != null), ads = captioned.filter((x) => disclosureOf(x.caption) === 'ok');
  const past: Past[] = [], seen = new Set<string>();
  for (const x of ads) for (const t of String(x.caption).match(/@[a-z0-9._]{2,30}/gi) || []) {
    const brand = t.toLowerCase().replace(/\.+$/, '');
    if (brand === `@${p.handle}` || seen.has(brand)) continue;
    seen.add(brand); past.push({ brand, at: x.timestamp || null, url: x.permalink || null });
  }
  const medV = quantile(views, 0.5), p90 = quantile(views, 0.9), notes: Metrics['notes'] = [];
  const last = times.length ? times[times.length - 1] : null, quiet = last ? Math.floor((now - last) / 864e5) : null;
  if (quiet != null && quiet > 60) notes.push({ k: 'quiet', text: `No post for ${quiet} days.` });
  if (m.length >= MIN_POSTS) {
    if (er != null && er < 0.5) notes.push({ k: 'low_er', text: `Low interaction: half of the recent posts get ${er.toFixed(2)}% or less of followers to like or comment.` });
    if (views.length >= 8 && medV && p90 && p90 / medV > 5) notes.push({ k: 'uneven', text: `Views are uneven: a typical reel gets ${say(medV)}, the best ones over ${say(p90)}. Plan on the typical figure.` });
    if (views.length >= 8 && f >= 5000 && medV != null && medV / f < 0.02) notes.push({ k: 'low_views', text: `Reels reach few people for this size: ${say(medV)} typical views for ${say(f)} followers.` });
    if (captioned.length >= MIN_POSTS && ads.length / captioned.length > 0.5) notes.push({ k: 'many_ads', text: `${ads.length} of the last ${captioned.length} posts are marked as ads.` });
    const same = new Map<string, number>();
    for (const x of captioned) { const c = String(x.caption).toLowerCase().replace(/\s+/g, ' ').trim(); if (c.length > 20) same.set(c, (same.get(c) || 0) + 1); }
    const most = Math.max(0, ...same.values());
    if (most >= 3) notes.push({ k: 'repeat', text: `The same caption was used on ${most} posts.` });
  }
  if (f > 5000 && p.following / f > 0.8) notes.push({ k: 'follows', text: `Follows ${say(p.following)} accounts, almost as many as follow it.` });
  const top = [...m].filter((x) => x.permalink && (x.view_count != null || x.like_count != null)).sort((a, b) => Number(b.view_count ?? 0) - Number(a.view_count ?? 0) || Number(b.like_count ?? 0) - Number(a.like_count ?? 0)).slice(0, 3)
    .map((x) => ({ url: x.permalink!, views: x.view_count ?? null, likes: x.like_count ?? null }));
  const iso = (t: number | null | undefined) => (t ? new Date(t).toISOString() : null);
  return { at: new Date(now).toISOString(), posts: m.length, from: iso(times[0]), to: iso(last), reels: reels.length, median_views: round(medV), best_views: views.length ? views[views.length - 1] : null,
    median_likes: round(mid(m.map((x) => x.like_count))), median_comments: round(mid(m.map((x) => x.comments_count))), median_er: er == null ? null : Math.round(er * 100) / 100,
    per_week: span >= 7 ? Math.round(((times.length - 1) / span) * 70) / 10 : null, reel_share: m.length ? Math.round((reels.length / m.length) * 100) : null,
    ads: captioned.length ? ads.length : null, past: past.slice(0, 12), top, notes };
}

/** Keeps the latest reading on the creator and one follower count a day, so growth can be shown later. */
export async function saveMetrics(creatorId: string, p: IgProfile): Promise<void> {
  await env.DB.prepare('UPDATE creators SET metrics = ?::jsonb WHERE id = ?').bind(JSON.stringify(postStats(p)), creatorId).run();
  await env.DB.prepare(`INSERT INTO creator_snapshots (creator_id, day, followers, median_views) VALUES (?, (now() AT TIME ZONE 'Asia/Kolkata')::date, ?, ?)
    ON CONFLICT (creator_id, day) DO UPDATE SET followers = excluded.followers, median_views = excluded.median_views`).bind(creatorId, p.followers, postStats(p).median_views).run();
}

export type Growth = { from: string; to: string; days: number; change: number; pct: number | null; points: number[] };
/** Follower growth from our own daily readings. Null until two readings are at least 14 days apart. */
export async function growth(creatorId: string): Promise<Growth | null> {
  const r = (await env.DB.prepare("SELECT to_char(day,'YYYY-MM-DD') AS day, followers FROM creator_snapshots WHERE creator_id = ? AND followers IS NOT NULL AND day > now() - interval '180 days' ORDER BY day").bind(creatorId).all()).results as any[];
  if (r.length < 2) return null;
  const a = r[0], b = r[r.length - 1], days = Math.round((Date.parse(b.day) - Date.parse(a.day)) / 864e5);
  if (days < 14) return null;
  const change = Number(b.followers) - Number(a.followers);
  return { from: a.day, to: b.day, days, change, pct: Number(a.followers) ? Math.round((change / Number(a.followers)) * 1000) / 10 : null, points: r.map((x) => Number(x.followers)) };
}

/** What the database is still missing, and what would fill it. The app reports its own gaps. */
export async function dataHealth() {
  const r: any = await env.DB.prepare(`SELECT COUNT(*) n, COUNT(followers) followers, COUNT(profile_pic) photo, COUNT(*) FILTER (WHERE avg_views > 0) views, COUNT(engagement_rate) er, COUNT(NULLIF(niche,'')) niche, COUNT(NULLIF(city,'')) city,
      COUNT(NULLIF(language,'')) language, COUNT(rate_reel) rate, COUNT(*) FILTER (WHERE COALESCE(phone,'') <> '' OR COALESCE(email,'') <> '') contact, COUNT(audience) audience, COUNT(insights) insights,
      COUNT(*) FILTER (WHERE last_synced_at IS NOT NULL AND last_synced_at < to_char(now() - interval '45 days','YYYY-MM-DD HH24:MI:SS')) stale FROM creators WHERE COALESCE(status,'') <> 'blacklisted'`).first();
  const meta = 'Connect Meta', team = 'Your team, or the creator', own = 'The creator connects Instagram';
  return { n: Number(r.n), stale: Number(r.stale), rows: ([['Followers', r.followers, meta], ['Profile photo', r.photo, meta], ['Reel views', r.views, meta], ['Engagement', r.er, meta], ['Niche', r.niche, team], ['City', r.city, team], ['Language', r.language, team],
    ['Reel rate', r.rate, team], ['Phone or email', r.contact, team], ['Audience split', r.audience, own], ['Profile visits and reach', r.insights, own]] as Array<[string, any, string]>).map(([label, have, by]) => ({ label, have: Number(have), by })) };
}
