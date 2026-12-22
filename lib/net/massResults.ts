// Results of a mass campaign: views, likes and comments of every live post, read from the platform itself.
//  - a post counts only when it was found on that creator's own account; self-typed numbers are never mixed in
//  - each post is read about a day, a week and a month after it went live, and every reading is kept as evidence
//  - posts we couldn't read are shown as "not measured", never as zero
import { waitUntil } from '@vercel/functions';
import { env } from './env';
import { checkPost, trackingReady } from './posttrack';
import { photoStatus } from './igphotos';
import { logError } from './security';

// A failed reading is tried again sooner than a good one is refreshed.
const DUE = `m.live_url IS NOT NULL AND m.phone NOT LIKE 'deleted-%' AND m.dropped_at IS NULL AND m.platform = ? AND (m.measured_at IS NULL OR (m.live_at > now() - interval '40 days' AND m.measured_at < now() -
  CASE WHEN m.live_at > now() - interval '3 days' THEN interval '20 hours' WHEN m.found_at IS NULL OR m.measure_note IS NOT NULL THEN interval '3 days' WHEN m.live_at > now() - interval '10 days' THEN interval '4 days' ELSE interval '12 days' END))`;

/** Reads the posts that are due, oldest reading first, inside the time and Instagram's hourly allowance. */
export async function measureDue(campaignId: string | null, ms = 45_000): Promise<{ ok: number; failed: number; left: number; off: string | null }> {
  const stopAt = Date.now() + ms, where = `${DUE}${campaignId ? ' AND m.campaign_id = ?' : ''}`, who = campaignId ? [campaignId] : [];
  const on = (['instagram', 'youtube'] as const).filter((p) => trackingReady(p));
  if (!on.length) return { ok: 0, failed: 0, left: 0, off: 'Connect Meta (Instagram) or add the YouTube key first. Until then posts can\'t be measured.' };
  let ok = 0, failed = 0, left = 0, off: string | null = null;
  for (const platform of on) {
    let room = platform === 'instagram' ? Math.min(170, (await photoStatus()).hourLeft) : 300, stopped = false;
    if (!room) off = 'This hour\'s Instagram limit is used up. Try again in an hour.';
    const worker = async () => {
      while (!stopped && room > 0 && Date.now() < stopAt) {
        room--;
        // Claimed first, so two people pressing the button never read the same post twice.
        const m: any = await env.DB.prepare(`WITH c AS (SELECT m.id, m.measured_at AS was FROM mass_creators m WHERE ${where} ORDER BY m.measured_at NULLS FIRST, m.live_at LIMIT 1 FOR UPDATE SKIP LOCKED)
          UPDATE mass_creators x SET measured_at = now() FROM c WHERE x.id = c.id RETURNING x.id, x.live_url, x.handle, c.was`).bind(platform, ...who).first();
        if (!m) return;
        try {
          const s = await checkPost(m.live_url, m.handle);
          await env.DB.prepare('INSERT INTO mass_post_metrics (creator_id, source, views, likes, comments, disclosure) VALUES (?,?,?,?,?,?)').bind(m.id, s.source, s.views, s.likes, s.comments, s.disclosure).run();
          // The link can change while we are reading, so the numbers are saved only against the link we read.
          await env.DB.prepare('UPDATE mass_creators SET views = COALESCE(?, views), likes = COALESCE(?, likes), comments = COALESCE(?, comments), disclosure = ?, found_at = now(), measure_note = NULL WHERE id = ? AND live_url = ?')
            .bind(s.views, s.likes, s.comments, s.disclosure, m.id, m.live_url).run();
          ok++;
        } catch (e: any) {
          if (e?.post) { await env.DB.prepare('UPDATE mass_creators SET measure_note = ? WHERE id = ? AND live_url = ?').bind(String(e.message).slice(0, 200), m.id, m.live_url).run(); failed++; continue; }
          // The platform is down, slow or refusing us: not this creator's fault, so the post goes back in the queue unmarked.
          await env.DB.prepare('UPDATE mass_creators SET measured_at = ?::timestamptz WHERE id = ? AND live_url = ?').bind(m.was ? new Date(m.was).toISOString() : null, m.id, m.live_url).run();
          if (!stopped) await logError('mass.measure', e, { platform, code: e?.code ?? null });
          stopped = true;
          off = `${platform === 'youtube' ? 'YouTube' : 'Instagram'} ${[190, 10, 200, 102].includes(e?.code) ? 'refused the connection. The access needs renewing' : 'did not answer or asked us to slow down. Try again in an hour'}.`;
        }
      }
    };
    await Promise.all([1, 2, 3, 4, 5, 6].map(worker));
    left += Number((await env.DB.prepare(`SELECT COUNT(*) n FROM mass_creators m WHERE ${where}`).bind(platform, ...who).first()).n);
  }
  return { ok, failed, left, off };
}

/** Catches up in the background when someone opens the results, so nobody has to remember the button. */
export function measureSoon(campaignId: string) {
  if (!trackingReady('instagram') && !trackingReady('youtube')) return;
  const p = measureDue(campaignId, 40_000).then(() => {}, (e) => logError('mass.measure', e));
  try { waitUntil(p); } catch { /* not on Vercel: the promise simply runs on */ }
}

/** Totals for a campaign. Numbers count only for posts Colatch has checked, from people still in the campaign. `scope` limits a manager to their own vendors. */
export async function results(campaignId: string, managerId: string | null = null) {
  const sc = managerId ? ' AND m.vendor_id IN (SELECT id FROM mass_vendors WHERE manager_id = ?)' : '', a = managerId ? [campaignId, managerId] : [campaignId];
  const t: any = await env.DB.prepare(`SELECT COUNT(*) registered, COUNT(*) FILTER (WHERE m.client = 'approved') approved, COUNT(m.live_url) FILTER (WHERE m.dropped_at IS NULL) posted, COUNT(*) FILTER (WHERE m.live_ok_at IS NOT NULL AND m.dropped_at IS NULL) checked, COUNT(m.completed_at) completed, COUNT(m.paid_at) paid,
      COUNT(m.found_at) FILTER (WHERE m.live_ok_at IS NOT NULL AND m.dropped_at IS NULL) measured, COUNT(m.views) FILTER (WHERE m.live_ok_at IS NOT NULL AND m.dropped_at IS NULL) with_views, COALESCE(SUM(m.views) FILTER (WHERE m.live_ok_at IS NOT NULL AND m.dropped_at IS NULL),0) views, COALESCE(SUM(m.likes) FILTER (WHERE m.live_ok_at IS NOT NULL AND m.dropped_at IS NULL),0) likes, COALESCE(SUM(m.comments) FILTER (WHERE m.live_ok_at IS NOT NULL AND m.dropped_at IS NULL),0) comments,
      percentile_cont(0.5) WITHIN GROUP (ORDER BY m.views) FILTER (WHERE m.views IS NOT NULL AND m.live_ok_at IS NOT NULL AND m.dropped_at IS NULL) median, COUNT(*) FILTER (WHERE m.disclosure = 'ok' AND m.live_ok_at IS NOT NULL AND m.dropped_at IS NULL) labelled, COUNT(*) FILTER (WHERE m.disclosure = 'missing' AND m.live_ok_at IS NOT NULL AND m.dropped_at IS NULL) unlabelled, MAX(m.found_at) FILTER (WHERE m.live_ok_at IS NOT NULL AND m.dropped_at IS NULL) last_at
     FROM mass_creators m WHERE m.campaign_id = ? AND m.phone NOT LIKE 'deleted-%'${sc}`).bind(...a).first();
  const top = (await env.DB.prepare(`SELECT m.ref, m.name, m.handle, m.platform, m.live_url, m.views, m.likes, m.comments FROM mass_creators m WHERE m.campaign_id = ? AND m.live_ok_at IS NOT NULL AND m.dropped_at IS NULL AND m.views IS NOT NULL${sc} ORDER BY m.views DESC LIMIT 10`).bind(...a).all()).results as any[];
  const trouble = (await env.DB.prepare(`SELECT m.id, m.ref, m.name, m.handle, m.live_url, m.disclosure, m.measure_note FROM mass_creators m WHERE m.campaign_id = ? AND m.live_url IS NOT NULL AND m.dropped_at IS NULL AND (m.disclosure = 'missing' OR m.measure_note IS NOT NULL)${sc} ORDER BY m.live_at DESC LIMIT 50`).bind(...a).all()).results as any[];
  const num = Object.fromEntries(Object.entries(t).map(([k, v]) => [k, k === 'last_at' ? v : v == null ? null : Number(v)])) as any;
  return { ...num, median: num.median == null ? null : Math.round(num.median), top, trouble };
}
