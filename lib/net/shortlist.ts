// Team shortlisting: put creators from the database straight onto a campaign's client shortlist, many at once,
// from search results, the campaign's matching list, or Discover. Each becomes a campaign application with status
// 'shortlisted' (the same row a creator's own application turns into), so the client's shortlist link, approvals
// and "Create deal" all work unchanged.
//   - Already on the campaign as a new applicant -> moved to shortlisted. Already shortlisted, accepted or
//     rejected -> left alone (a rejection is never silently undone).
//   - Blacklisted creators are skipped. Nothing is sent to the creator: they didn't apply, so the team contacts them.
//   - "Why we picked them" (team_note, shown to the client) is left empty for the team to write.
import { env } from './env';
import { match } from './match';

export type ShortlistResult = { added: number; moved: number; already: number; skipped: number; campaignTitle: string };

export const MAX_BULK = 50;

/** Open or pending campaigns the team can shortlist into, newest first. */
export async function shortlistTargets(limit = 40) {
  return ((await env.DB.prepare(
    "SELECT id, title, brand, status FROM campaigns WHERE status IN ('open','pending') ORDER BY created_at DESC LIMIT ?"
  ).bind(limit).all().catch(() => ({ results: [] }))).results ?? []) as Array<{ id: string; title: string; brand: string | null; status: string }>;
}

export async function addToShortlist(campaignId: string, creatorIds: string[], actor: string): Promise<ShortlistResult> {
  const ids = [...new Set(creatorIds.map(String).filter(Boolean))].slice(0, MAX_BULK);
  const k: any = await env.DB.prepare("SELECT * FROM campaigns WHERE id = ?").bind(campaignId).first();
  if (!k) throw new Error('Pick a campaign.');
  if (!['open', 'pending'].includes(k.status)) throw new Error('That campaign is closed. Reopen it to add creators.');
  if (!ids.length) throw new Error('Tick at least one creator.');
  const out: ShortlistResult = { added: 0, moved: 0, already: 0, skipped: 0, campaignTitle: k.title || 'the campaign' };
  for (const id of ids) {
    const c: any = await env.DB.prepare("SELECT * FROM creators WHERE id = ?").bind(id).first();
    if (!c || c.status === 'blacklisted') { out.skipped++; continue; }
    const ex: any = await env.DB.prepare(
      "SELECT id, status FROM campaign_applications WHERE campaign_id = ? AND (creator_id = ? OR lower(handle) = lower(?)) LIMIT 1"
    ).bind(campaignId, c.id, c.handle).first();
    if (ex) {
      if (ex.status === 'new') {
        await env.DB.prepare("UPDATE campaign_applications SET status='shortlisted', creator_id = COALESCE(creator_id, ?) WHERE id = ?").bind(c.id, ex.id).run();
        out.moved++;
      } else out.already++;
      continue;
    }
    const m = match(c, k);
    const r = await env.DB.prepare(
      `INSERT INTO campaign_applications (id, campaign_id, creator_id, handle, name, email, phone, city, followers, rate_quote, pitch, match_score, match_reasons, status)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?, 'shortlisted') ON CONFLICT DO NOTHING`
    ).bind(crypto.randomUUID(), campaignId, c.id, c.handle, c.name, c.email, c.phone, c.city, c.followers, c.rate_reel ?? null,
      'Added by the Colatch team (the creator has not applied yet).', m.score, m.reasons.join(' · ')).run();
    if (r?.meta?.changes === 0) out.already++; else out.added++;
  }
  return out;
}

export function shortlistMessage(r: ShortlistResult): string {
  const parts = [];
  if (r.added) parts.push(`${r.added} added`);
  if (r.moved) parts.push(`${r.moved} applicant${r.moved === 1 ? '' : 's'} moved to the shortlist`);
  if (r.already) parts.push(`${r.already} already on it`);
  if (r.skipped) parts.push(`${r.skipped} skipped (blacklisted or removed)`);
  return `${r.campaignTitle}: ${parts.join(', ') || 'no change'}. Contact the new ones before the client sees the shortlist link.`;
}
