// The Colatch creator network: people from mass campaigns who asked, with their own tick, to be contacted about future paid work.
//  - the tick is optional, starts empty and is never tied to being accepted for a campaign
//  - a Connect profile is made only after our team has checked the profile (review = 'ok')
//  - an existing profile only has its gaps filled: handles aren't proven, so a stranger can't overwrite anyone's details
//  - removed and blacklisted people are never brought back by this
//  - leaving takes effect at once, and a profile that exists only because of the tick is deleted
import { env } from './env';
import { tierFor } from './creators';
import { suppressionKey, creatorHandle } from './discovery';
import { tidyCity, tidyName } from './tidy';

export const NETWORK_TEXT = 'Optional: also add me to the Colatch creator network. Colatch can contact me about future paid work and show my public profile to brands. I can leave at any time. This does not affect this campaign.';
export const NETWORK_VERSION = '2026-12';
const note = (t: any, m: any, action: string) => t.prepare("INSERT INTO mass_events (campaign_id, creator_id, actor_kind, action) VALUES (?,?,'creator',?)").bind(m.campaign_id, m.id, action).run();

/** Makes or links Connect profiles for checked creators who ticked the box. Safe to repeat. Returns how many were linked. */
export async function linkNetwork(limit = 2000): Promise<number> {
  const rows = (await env.DB.prepare(
    `SELECT id FROM mass_creators WHERE network_at IS NOT NULL AND creator_id IS NULL AND review = 'ok' AND platform IN ('instagram','youtube') AND phone NOT LIKE 'deleted-%' ORDER BY created_at LIMIT ?`
  ).bind(limit).all()).results;
  let done = 0;
  for (const { id } of rows) done += await env.DB.tx(async (t: any) => {
    const m = await t.prepare("SELECT * FROM mass_creators WHERE id = ? AND network_at IS NOT NULL AND creator_id IS NULL AND review = 'ok' FOR UPDATE").bind(id).first();
    if (!m) return 0;
    if (await t.prepare('SELECT 1 FROM creator_suppressions WHERE key = ?').bind(await suppressionKey(m.platform, m.handle)).first()) return 0;
    const place = tidyCity(m.city), yt = m.platform === 'youtube';
    const c = await t.prepare(
      `INSERT INTO creators (id, handle, name, niche, city, state, language, followers, tier, email, phone, youtube_handle, source, status, verified, network_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,'campaign','new',0,?)
       ON CONFLICT (handle) DO UPDATE SET network_at = COALESCE(creators.network_at, excluded.network_at), name = COALESCE(creators.name, excluded.name), niche = COALESCE(NULLIF(creators.niche, ''), excluded.niche),
         city = COALESCE(NULLIF(creators.city, ''), excluded.city), state = COALESCE(NULLIF(creators.state, ''), excluded.state), language = COALESCE(NULLIF(creators.language, ''), excluded.language),
         followers = COALESCE(creators.followers, excluded.followers), tier = COALESCE(creators.tier, excluded.tier), email = COALESCE(NULLIF(creators.email, ''), excluded.email), phone = COALESCE(NULLIF(creators.phone, ''), excluded.phone), updated_at = datetime('now')
       WHERE COALESCE(creators.status, '') <> 'blacklisted' RETURNING id`
    ).bind(crypto.randomUUID(), creatorHandle(m.platform, m.handle), tidyName(m.name), m.category === 'Other' ? null : m.category, place.city, m.state || place.state, m.language || place.language, m.followers, tierFor(m.followers), m.email, m.phone, yt ? m.handle : null, m.network_at).first();
    if (!c) return 0;
    await t.prepare('UPDATE mass_creators SET creator_id = ? WHERE id = ?').bind(c.id, id).run();
    return 1;
  });
  return done;
}

/** The creator's own choice, from their private page. Joining or leaving never changes the campaign itself. */
export async function setNetwork(m: { id: string; campaign_id: string }, join: boolean): Promise<void> {
  await env.DB.tx(async (t: any) => {
    const now = await t.prepare("SELECT network_at, creator_id FROM mass_creators WHERE id = ? AND phone NOT LIKE 'deleted-%' FOR UPDATE").bind(m.id).first();
    if (!now || !!now.network_at === join) return;
    await t.prepare(`UPDATE mass_creators SET network_at = ${join ? 'now()' : 'NULL'}, network_version = ?, creator_id = NULL WHERE id = ?`).bind(join ? NETWORK_VERSION : null, m.id).run();
    await note(t, m, join ? 'network_joined' : 'network_left');
    if (!join && now.creator_id) await dropProfile(t, now.creator_id);
  });
  if (join) await linkNetwork();
}

/** After someone leaves: no other campaign of theirs keeps them in, so the profile goes, or stays without the network mark when it has another reason to exist. */
export async function dropProfile(t: any, creatorId: string) {
  if (await t.prepare('SELECT 1 FROM mass_creators WHERE creator_id = ? AND network_at IS NOT NULL').bind(creatorId).first()) return;
  const gone = await t.prepare(
    `DELETE FROM creators c WHERE c.id = ? AND c.source = 'campaign' AND NOT EXISTS (SELECT 1 FROM creator_accounts a WHERE a.creator_id = c.id)
      AND NOT EXISTS (SELECT 1 FROM creator_deals d WHERE d.creator_id = c.id) AND NOT EXISTS (SELECT 1 FROM campaign_applications p WHERE p.creator_id = c.id)`).bind(creatorId).run();
  if (!gone.meta.changes) await t.prepare('UPDATE creators SET network_at = NULL WHERE id = ?').bind(creatorId).run();
}

/** Delivery record on a creator's profile, newest first. */
export async function campaignRecord(creatorId: string) {
  return (await env.DB.prepare(
    `SELECT m.id, m.campaign_id, m.ref, k.title, k.client, m.created_at, m.completed_at, m.paid_at, m.dropped_at, m.live_url, m.issue, m.review, m.client AS decision
     FROM mass_creators m JOIN mass_campaigns k ON k.id = m.campaign_id WHERE m.creator_id = ? ORDER BY m.created_at DESC LIMIT 50`).bind(creatorId).all()).results;
}
