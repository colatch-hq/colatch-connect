// Results of a mass campaign: views, likes and comments of every live post, read from the platform itself.
//  - a post counts only when it was found on that creator's own account; self-typed numbers are never mixed in
//  - each post is read about a day, a week and a month after it went live, and every reading is kept as evidence
//  - posts we couldn't read are shown as "not measured", never as zero
import { env } from './env';
import { checkPost, parsePostUrl, trackingReady, withBudget } from './posttrack';
import { photoStatus } from './igphotos';

const DUE = `m.live_url IS NOT NULL AND m.phone NOT LIKE 'deleted-%' AND m.platform IN ('instagram','youtube') AND (m.measured_at IS NULL OR (m.live_at > now() - interval '40 days' AND m.measured_at < now() -
  CASE WHEN m.live_at > now() - interval '3 days' THEN interval '20 hours' WHEN m.live_at > now() - interval '10 days' THEN interval '4 days' ELSE interval '12 days' END))`;

export async function measurePost(m: { id: string; live_url: string; handle: string }): Promise<boolean> {
  try {
    const s = await checkPost(m.live_url, m.handle);
    await env.DB.prepare('INSERT INTO mass_post_metrics (creator_id, source, views, likes, comments, disclosure) VALUES (?,?,?,?,?,?)').bind(m.id, s.source, s.views, s.likes, s.comments, s.disclosure).run();
    // The link can change while we are reading, so the numbers are saved only against the link we read.
    await env.DB.prepare('UPDATE mass_creators SET views = COALESCE(?, views), likes = COALESCE(?, likes), comments = COALESCE(?, comments), disclosure = ?, found_at = now(), measured_at = now(), measure_note = NULL WHERE id = ? AND live_url = ?')
      .bind(s.views, s.likes, s.comments, s.disclosure, m.id, m.live_url).run();
    return true;
  } catch (e: any) {
    await env.DB.prepare('UPDATE mass_creators SET measured_at = now(), measure_note = ? WHERE id = ? AND live_url = ?').bind(String(e?.message || 'Could not read the post.').slice(0, 200), m.id, m.live_url).run();
    return false;
  }
}

/** Reads the posts that are due, oldest reading first, inside the time and Instagram's hourly allowance. */
export async function measureDue(campaignId: string | null, ms = 20_000): Promise<{ ok: number; failed: number; left: number; off: string | null }> {
  const ig = trackingReady('instagram'), yt = trackingReady('youtube');
  if (!ig && !yt) return { ok: 0, failed: 0, left: 0, off: 'Connect Meta (Instagram) or add the YouTube key first. Until then posts can\'t be measured.' };
  const room = ig ? (await photoStatus()).hourLeft : 0;
  const pick = async (platform: string, n: number) => (n > 0 ? (await env.DB.prepare(`SELECT m.id, m.live_url, m.handle FROM mass_creators m WHERE ${DUE} AND m.platform = ? ${campaignId ? 'AND m.campaign_id = ?' : ''} ORDER BY m.measured_at NULLS FIRST, m.live_at LIMIT ?`)
    .bind(...[platform, ...(campaignId ? [campaignId] : []), n]).all()).results : []) as any[];
  const rows = [...(ig ? await pick('instagram', Math.min(room, 170)) : []), ...(yt ? await pick('youtube', 200) : [])];
  const r = await withBudget(rows, measurePost, ms);
  return { ...r, off: ig && !room && !rows.length ? 'This hour\'s Instagram limit is used up. Try again in an hour.' : null };
}

/** Totals for a campaign. `scope` limits a manager to their own vendors. */
export async function results(campaignId: string, managerId: string | null = null) {
  const sc = managerId ? ' AND m.vendor_id IN (SELECT id FROM mass_vendors WHERE manager_id = ?)' : '', a = managerId ? [campaignId, managerId] : [campaignId];
  const t: any = await env.DB.prepare(`SELECT COUNT(*) registered, COUNT(*) FILTER (WHERE m.client = 'approved') approved, COUNT(m.live_url) posted, COUNT(m.live_ok_at) checked, COUNT(m.completed_at) completed, COUNT(m.paid_at) paid,
      COUNT(m.found_at) FILTER (WHERE m.live_url IS NOT NULL) measured, COUNT(m.views) with_views, COALESCE(SUM(m.views),0) views, COALESCE(SUM(m.likes),0) likes, COALESCE(SUM(m.comments),0) comments,
      percentile_cont(0.5) WITHIN GROUP (ORDER BY m.views) FILTER (WHERE m.views IS NOT NULL) median, COUNT(*) FILTER (WHERE m.disclosure = 'ok') labelled, COUNT(*) FILTER (WHERE m.disclosure = 'missing') unlabelled, MAX(m.found_at) last_at,
      COUNT(*) FILTER (WHERE m.live_url IS NOT NULL AND m.found_at IS NULL AND m.measure_note IS NOT NULL) unreadable
     FROM mass_creators m WHERE m.campaign_id = ? AND m.phone NOT LIKE 'deleted-%'${sc}`).bind(...a).first();
  const top = (await env.DB.prepare(`SELECT m.ref, m.name, m.handle, m.platform, m.live_url, m.views, m.likes, m.comments FROM mass_creators m WHERE m.campaign_id = ? AND m.live_ok_at IS NOT NULL AND m.views IS NOT NULL${sc} ORDER BY m.views DESC LIMIT 10`).bind(...a).all()).results as any[];
  const trouble = (await env.DB.prepare(`SELECT m.id, m.ref, m.name, m.handle, m.live_url, m.disclosure, m.measure_note FROM mass_creators m WHERE m.campaign_id = ? AND m.live_url IS NOT NULL AND (m.disclosure = 'missing' OR m.measure_note IS NOT NULL)${sc} ORDER BY m.live_at DESC LIMIT 50`).bind(...a).all()).results as any[];
  const num = Object.fromEntries(Object.entries(t).map(([k, v]) => [k, k === 'last_at' ? v : v == null ? null : Number(v)])) as any;
  return { ...num, median: num.median == null ? null : Math.round(num.median), top, trouble };
}
