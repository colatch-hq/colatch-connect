// Fills in Instagram profile photos and live follower numbers for creators already in the database.
// Source: Meta's official Business Discovery API only (needs META_ACCESS_TOKEN and META_IG_USER_ID). It covers public
// Business and Creator accounts; private and personal accounts keep their initials.
// Meta allows about 200 lookups an hour, so the work is done in small runs and picks up where it stopped.
import { env } from './env';
import { lookupProfile, metaReady } from './meta';
import { tierFor } from './creators';
import { copyProfilePhoto, deleteBlob } from './blob';
import { logError } from './security';
import { saveMetrics } from './metrics';

export const PER_HOUR = 180;
/** Token, permission and rate-limit errors: stop the run, the creator isn't the problem. */
const STOP = new Set([4, 10, 17, 32, 102, 190, 200, 613]);
const DUE = "status <> 'blacklisted' AND handle ~ '^[a-z0-9._]{1,30}$' AND (ig_checked_at IS NULL OR ig_checked_at < now() - interval '30 days')";

/** `only` limits the work to handles starting with it. Only tests use it (other test files share the database). */
export async function photoStatus(only = '') {
  const r = await env.DB.prepare(`SELECT COUNT(*) FILTER (WHERE ${DUE}) AS due, COUNT(*) FILTER (WHERE profile_pic IS NOT NULL) AS have,
    COUNT(*) FILTER (WHERE ig_note IS NOT NULL) AS missing, COUNT(*) FILTER (WHERE ig_checked_at > now() - interval '1 hour') AS used FROM creators WHERE status <> 'blacklisted' AND starts_with(handle, ?)`).bind(only).first();
  // Campaign posts are read through the same connection, so they share its hourly allowance.
  const posts = await env.DB.prepare("SELECT COUNT(*) n FROM mass_creators WHERE platform = 'instagram' AND measured_at > now() - interval '1 hour'").first();
  return { ready: metaReady(env as any), due: Number(r.due), have: Number(r.have), missing: Number(r.missing), hourLeft: Math.max(0, PER_HOUR - Number(r.used) - Number(posts?.n || 0)) };
}

export type PhotoRun = { done: number; missing: number; left: number; stopped: string | null };

/** Looks up the biggest accounts first until the time, the hourly allowance or the list runs out. */
export async function syncPhotos(budgetMs = 40_000, only = ''): Promise<PhotoRun> {
  const s = await photoStatus(only);
  if (!s.ready) return { done: 0, missing: 0, left: s.due, stopped: 'Instagram is not connected yet.' };
  if (!s.hourLeft) return { done: 0, missing: 0, left: s.due, stopped: 'The hourly limit from Instagram is used up. Try again in an hour.' };
  const stopAt = Date.now() + budgetMs;
  let done = 0, missing = 0, tries = 0, stopped: string | null = null;
  const worker = async () => {
    while (!stopped && tries < s.hourLeft && Date.now() < stopAt) {
      tries++;
      // Claimed before the lookup, so two runs at once never spend two lookups on one creator.
      const c = await env.DB.prepare(`UPDATE creators SET ig_checked_at = now() WHERE id = (SELECT id FROM creators WHERE ${DUE} AND starts_with(handle, ?) ORDER BY ig_checked_at NULLS FIRST, followers DESC NULLS LAST LIMIT 1 FOR UPDATE SKIP LOCKED) RETURNING id, handle, profile_pic`).bind(only).first();
      if (!c) return;
      try {
        const p = await lookupProfile(env as any, c.handle);
        const pic = p.profile_pic ? (await copyProfilePhoto(c.id, p.profile_pic)) || p.profile_pic : null;
        // The team's own name, city, rates and notes stay as they are.
        await env.DB.prepare(`UPDATE creators SET profile_pic = COALESCE(?, profile_pic), followers = ?, following = ?, media_count = ?, avg_likes = ?, avg_comments = ?, avg_views = COALESCE(?, avg_views), engagement_rate = ?,
          bio = COALESCE(?, bio), tier = ?, ig_note = NULL, metrics_source = 'business_discovery', last_synced_at = datetime('now'), updated_at = datetime('now') WHERE id = ?`)
          .bind(pic, p.followers, p.following, p.media_count, p.avg_likes, p.avg_comments, p.avg_views, p.engagement_rate, p.bio, tierFor(p.followers), c.id).run();
        await saveMetrics(c.id, p);
        if (pic && c.profile_pic && c.profile_pic !== pic) await deleteBlob(c.profile_pic);
        done++;
      } catch (e: any) {
        if (/private, personal, or doesn't exist/.test(String(e?.message))) {
          await env.DB.prepare('UPDATE creators SET ig_note = ? WHERE id = ?').bind('Private, personal or renamed account', c.id).run();
          missing++;
          continue;
        }
        await env.DB.prepare('UPDATE creators SET ig_checked_at = NULL WHERE id = ?').bind(c.id).run();
        stopped = STOP.has(e?.code) ? ([190, 10, 200, 102].includes(e.code) ? 'Instagram refused the connection. The access token needs renewing.' : 'Instagram asked us to slow down. Try again in an hour.') : 'Instagram did not answer. Try again in a few minutes.';
        await logError('ig.photos', e, { code: e?.code ?? null });
      }
    }
  };
  await Promise.all([1, 2, 3, 4].map(worker));
  return { done, missing, left: (await photoStatus(only)).due, stopped };
}

export async function photoJob(): Promise<string> {
  const r = await syncPhotos(25_000);
  return `${r.done} photos and numbers updated, ${r.missing} not available, ${r.left} left${r.stopped ? `. ${r.stopped}` : ''}`;
}
