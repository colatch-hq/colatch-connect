// Automatic post tracking once a deal is live.
//
//   YouTube  (YOUTUBE_API_KEY)                  views, likes, comments from videos.list
//   Instagram (META_ACCESS_TOKEN + META_IG_USER_ID) likes and comments of a public Business/Creator post, and
//                                                views of a Reel, through Business Discovery. Views of other
//                                                formats come when the creator connects their own Instagram
//                                                (creator_ig_links), which reads their media insights.
// Each check stores a snapshot in post_metrics and updates the deal's numbers, so CPV and reports fill themselves.
// It also checks the caption for a paid-partnership disclosure (ASCI).
import { env } from './env';
import { metaReady } from './meta';
import { youtubeReady } from './discovery';

export type Parsed = { platform: 'youtube'; id: string } | { platform: 'instagram'; code: string } | null;

export function parsePostUrl(raw: unknown): Parsed {
  let u: URL;
  try { u = new URL(String(raw ?? '').trim()); } catch { return null; }
  const host = u.hostname.replace(/^www\.|^m\./, '');
  if (host === 'youtu.be') { const id = u.pathname.slice(1, 12); return /^[\w-]{11}$/.test(id) ? { platform: 'youtube', id } : null; }
  if (host === 'youtube.com') {
    const id = u.searchParams.get('v') || (/^\/(shorts|live|embed)\/([\w-]{11})/.exec(u.pathname)?.[2] ?? '');
    return /^[\w-]{11}$/.test(id) ? { platform: 'youtube', id } : null;
  }
  if (host === 'instagram.com') {
    const m = /^\/(?:[\w.]+\/)?(p|reel|reels|tv)\/([\w-]{5,40})/.exec(u.pathname);
    return m ? { platform: 'instagram', code: m[2] } : null;
  }
  return null;
}

/** ASCI asks for an upfront label. A caption is "ok" with one of these, "missing" without. */
export function disclosureOf(caption: string | null | undefined, paidPartnershipLabel = false): 'ok' | 'missing' | 'unknown' {
  if (paidPartnershipLabel) return 'ok';
  if (caption == null) return 'unknown';
  return /#(ad|advertisement|sponsored|collab|paidpartnership|partner)\b|paid partnership|sponsored by|in partnership with/i.test(caption) ? 'ok' : 'missing';
}

/** A problem with this one post, as opposed to the platform being down or refusing us. */
const postError = (m: string) => Object.assign(new Error(m), { post: true });

export type Snapshot = { source: string; views: number | null; likes: number | null; comments: number | null; disclosure: 'ok' | 'missing' | 'unknown' };

export function trackingReady(platform: 'youtube' | 'instagram'): boolean {
  return platform === 'youtube' ? youtubeReady() : metaReady(env as any);
}

async function youtube(id: string, owner?: string): Promise<Snapshot> {
  const url = `https://www.googleapis.com/youtube/v3/videos?part=statistics,snippet&id=${id}&key=${encodeURIComponent(String((env as any).YOUTUBE_API_KEY))}`;
  const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.error?.message || `YouTube error ${r.status}`);
  const v = j.items?.[0];
  if (!v) throw postError('YouTube says this video is private, removed or the link is wrong.');
  if (owner) {
    let channel = /^UC[\w-]{22}$/.test(owner) ? owner : null;
    if (!channel) {
      const c = await fetch(`https://www.googleapis.com/youtube/v3/channels?part=id&forHandle=${encodeURIComponent(owner.replace(/^@?/, '@'))}&key=${encodeURIComponent(String((env as any).YOUTUBE_API_KEY))}`, { signal: AbortSignal.timeout(8000) });
      const cj: any = await c.json().catch(() => ({}));
      if (!c.ok) throw new Error(cj?.error?.message || `YouTube error ${c.status}`);
      channel = cj.items?.[0]?.id ?? null;
    }
    if (!channel || v.snippet?.channelId !== channel) throw postError('This video is not on the creator’s own channel.');
  }
  const n = (x: unknown) => (x == null ? null : Number(x));
  return { source: 'youtube_api', views: n(v.statistics?.viewCount), likes: n(v.statistics?.likeCount), comments: n(v.statistics?.commentCount), disclosure: disclosureOf(`${v.snippet?.title || ''}\n${v.snippet?.description || ''}`) };
}

async function instagram(code: string, handle: string): Promise<Snapshot> {
  const h = String(handle || '').replace(/^@/, '').toLowerCase();
  if (!/^[a-z0-9._]{1,30}$/.test(h)) throw postError('The creator has no Instagram handle on file.');
  const ask = async (views: boolean) => {
  const fields = `business_discovery.username(${h}){media.limit(50){permalink,caption,like_count,comments_count${views ? ',view_count' : ''}}}`;
  const r = await fetch(`https://graph.facebook.com/v26.0/${(env as any).META_IG_USER_ID}?fields=${encodeURIComponent(fields)}&access_token=${encodeURIComponent(String((env as any).META_ACCESS_TOKEN))}`, { signal: AbortSignal.timeout(8000) });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok || j.error) {
    const m = String(j?.error?.message || `Instagram error ${r.status}`);
    if (/cannot be found|does not exist|Invalid user id|not a business/i.test(m)) throw postError('The account is private, personal or renamed, so Instagram shares nothing about it.');
    throw Object.assign(new Error(m), { code: Number(j?.error?.code) || null });
  }
  return j;
  };
  const j = await ask(true).catch((e) => { if (/view_count/.test(String(e?.message))) return ask(false); throw e; });
  const media: any[] = j.business_discovery?.media?.data ?? [];
  const m = media.find((x) => String(x.permalink || '').split('/').includes(code));
  if (!m) throw postError('The post is not among the creator’s last 50 public posts, or the account is private/personal.');
  return { source: 'instagram_business_discovery', views: m.view_count ?? null, likes: m.like_count ?? null, comments: m.comments_count ?? null, disclosure: disclosureOf(m.caption) };
}

/** Numbers of one public post, only if it is on that creator's own account. Throws a plain-words reason. */
export async function checkPost(url: string, handle: string): Promise<Snapshot> {
  const p = parsePostUrl(url);
  if (!p) throw postError('This link is not an Instagram or YouTube post.');
  if (!trackingReady(p.platform)) throw new Error(p.platform === 'youtube' ? 'YouTube is not connected yet.' : 'Instagram is not connected yet.');
  return p.platform === 'youtube' ? youtube(p.id, handle) : instagram(p.code, handle);
}

/** Check one deal now. Returns a plain-words result; never throws for an expected problem. */
export async function trackDeal(dealId: string): Promise<{ ok: boolean; note: string; snap?: Snapshot }> {
  const d: any = await env.DB.prepare('SELECT d.*, c.handle FROM creator_deals d LEFT JOIN creators c ON c.id=d.creator_id WHERE d.id=?').bind(dealId).first();
  if (!d) return { ok: false, note: 'Deal not found.' };
  const p = parsePostUrl(d.post_url);
  let note = '';
  let snap: Snapshot | undefined;
  if (p?.platform === 'instagram') {
    // The creator's own connection gives views too; fall back to public likes/comments.
    const { ownPostMetrics } = await import('./igconnect');
    const own = await ownPostMetrics(d.creator_id, p.code).catch(() => null);
    if (own) snap = { source: 'instagram_creator', views: own.views, likes: own.likes, comments: own.comments, disclosure: disclosureOf(own.caption) };
  }
  if (snap) note = `Checked from the creator’s connected Instagram: ${[snap.views != null ? `${snap.views.toLocaleString('en-IN')} views` : null, snap.likes != null ? `${snap.likes.toLocaleString('en-IN')} likes` : null, snap.comments != null ? `${snap.comments.toLocaleString('en-IN')} comments` : null].filter(Boolean).join(', ')}${snap.disclosure === 'missing' ? ' · no paid-partnership label found' : ''}`;
  else if (!p) note = 'Add the live post link (Instagram or YouTube) to track it.';
  else if (!trackingReady(p.platform)) note = p.platform === 'youtube' ? 'Not connected: add YOUTUBE_API_KEY in Vercel to track YouTube posts.' : 'Not connected: add META_ACCESS_TOKEN and META_IG_USER_ID in Vercel to track Instagram posts.';
  else {
    try {
      snap = p.platform === 'youtube' ? await youtube(p.id) : await instagram(p.code, d.handle);
      note = `Checked: ${[snap.views != null ? `${snap.views.toLocaleString('en-IN')} views` : null, snap.likes != null ? `${snap.likes.toLocaleString('en-IN')} likes` : null, snap.comments != null ? `${snap.comments.toLocaleString('en-IN')} comments` : null].filter(Boolean).join(', ')}${snap.disclosure === 'missing' ? ' · no paid-partnership label found' : ''}`;
    } catch (e) { note = `Couldn't check: ${e instanceof Error ? e.message : 'unknown error'}`.slice(0, 300); }
  }
  if (snap) {
    await env.DB.prepare('INSERT INTO post_metrics (deal_id, source, views, likes, comments, disclosure) VALUES (?,?,?,?,?,?)').bind(d.id, snap.source, snap.views, snap.likes, snap.comments, snap.disclosure).run();
    // Never lower a number a person typed in (e.g. views from the creator's insights screenshot).
    await env.DB.prepare(`UPDATE creator_deals SET actual_views = CASE WHEN ?::bigint IS NULL THEN actual_views ELSE GREATEST(COALESCE(actual_views,0), ?::bigint) END,
      likes = CASE WHEN ?::bigint IS NULL THEN likes ELSE GREATEST(COALESCE(likes,0), ?::bigint) END,
      comments = CASE WHEN ?::bigint IS NULL THEN comments ELSE GREATEST(COALESCE(comments,0), ?::bigint) END,
      disclosure=?, tracked_at=now(), track_note=? WHERE id=?`).bind(snap.views, snap.views, snap.likes, snap.likes, snap.comments, snap.comments, snap.disclosure, note, d.id).run();
  } else {
    await env.DB.prepare('UPDATE creator_deals SET tracked_at=now(), track_note=? WHERE id=?').bind(note, d.id).run();
  }
  return { ok: Boolean(snap), note, snap };
}

/**
 * Runs `fn` over `items`, `width` at a time, and stops starting new ones once `budgetMs` has passed.
 * The daily cron has 60 seconds in total, so outside calls must never be able to use it all.
 */
export async function withBudget<T>(items: T[], fn: (x: T) => Promise<boolean>, budgetMs: number, width = 4): Promise<{ ok: number; failed: number; left: number }> {
  const stopAt = Date.now() + budgetMs;
  let i = 0, ok = 0, failed = 0;
  const worker = async () => {
    while (i < items.length && Date.now() < stopAt) {
      const x = items[i++];
      try { if (await fn(x)) ok++; else failed++; } catch { failed++; }
    }
  };
  await Promise.all(Array.from({ length: Math.min(width, items.length) }, worker));
  return { ok, failed, left: items.length - ok - failed };
}

/** Daily job: deals live in the last 30 days, least recently checked first, within a time budget. */
export async function trackLive(limit = 40, budgetMs = 25_000): Promise<string> {
  const rows = ((await env.DB.prepare(
    "SELECT id FROM creator_deals WHERE live_at IS NOT NULL AND post_url IS NOT NULL AND stage <> 'cancelled' AND live_at >= datetime('now','-30 days') ORDER BY tracked_at NULLS FIRST LIMIT ?"
  ).bind(limit).all()).results ?? []) as any[];
  const r = await withBudget(rows, async (x: any) => (await trackDeal(x.id)).ok, budgetMs);
  return `${r.ok} posts checked, ${r.failed} not checked${r.left ? `, ${r.left} left for tomorrow` : ''}`;
}

export async function metricHistory(dealId: string) {
  return ((await env.DB.prepare('SELECT at, source, views, likes, comments, disclosure FROM post_metrics WHERE deal_id=? ORDER BY at DESC LIMIT 30').bind(dealId).all().catch(() => ({ results: [] }))).results ?? []) as any[];
}
