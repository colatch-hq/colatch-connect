// Importing a sheet of creators (Team > Creators). One statement per 250 rows, so 2,000 rows take seconds, not minutes.
//  - creators who asked to be removed are never brought back
//  - blacklisted creators are left alone
//  - an empty cell never wipes what we already have, and numbers confirmed by Instagram are never overwritten
import { env } from './env';
import { int, tierFor } from './creators';
import { cleanHandle } from './meta';
import { suppressionKey } from './discovery';
import { tidyCity, tidyName } from './tidy';

export const IMPORT_MAX = 5000;
export type ImportResult = { read: number; added: number; updated: number; bad: number; repeats: number; removed: number; blacklisted: number };
const txt = (v: unknown, n = 2000) => { const s = String(v ?? '').trim(); return s ? s.slice(0, n) : null; };

export async function importCreators(rows: Array<Record<string, string>>): Promise<ImportResult> {
  if (rows.length > IMPORT_MAX) throw new Error(`That sheet has ${rows.length.toLocaleString('en-IN')} rows. Import up to ${IMPORT_MAX.toLocaleString('en-IN')} at a time.`);
  const out: ImportResult = { read: rows.length, added: 0, updated: 0, bad: 0, repeats: 0, removed: 0, blacklisted: 0 };
  const by = new Map<string, any>();
  for (const r of rows) {
    const handle = cleanHandle(r.handle);
    if (!/^[a-z0-9._]{1,30}$/.test(handle)) { out.bad++; continue; }
    const followers = int(r.followers);
    const er = r.engagement_rate ? parseFloat(String(r.engagement_rate).replace('%', '')) : NaN;
    const place = tidyCity(r.city);
    const row: any = { handle, name: txt(tidyName(r.name), 200), niche: txt(r.niche, 300), city: txt(place.city, 120), state: txt(r.state, 120) || place.state, language: txt(r.language, 200) || place.language, gender: txt(r.gender, 40) || place.gender,
      followers, avg_views: int(r.avg_views), engagement_rate: Number.isFinite(er) ? er : null, email: txt(r.email, 200), phone: txt(r.phone, 60),
      rate_reel: int(r.rate_reel), rate_story: int(r.rate_story), rate_post: int(r.rate_post), tags: txt(r.tags, 500), notes: txt(r.notes), tier: tierFor(followers) };
    const seen = by.get(handle);
    if (!seen) { by.set(handle, row); continue; }
    out.repeats++; // the same creator twice in one sheet: the first row wins, gaps are filled from the second
    for (const k of Object.keys(row)) if (seen[k] == null) seen[k] = row[k];
  }
  const keys = new Map<string, string>();
  for (const h of by.keys()) keys.set(await suppressionKey('instagram', h), h);
  const pg = (a: string[]) => `{${a.join(',')}}`; // handles and hashes only: no quoting needed
  const quoted = (a: string[]) => `{${a.map((x) => `"${x.replace(/["\\]/g, '\\$&')}"`).join(',')}}`;
  for (const s of (await env.DB.prepare('SELECT key FROM creator_suppressions WHERE key = ANY(?)').bind(quoted([...keys.keys()])).all()).results) { by.delete(keys.get(s.key)!); out.removed++; }
  for (const s of (await env.DB.prepare("SELECT handle FROM creators WHERE status = 'blacklisted' AND handle = ANY(?)").bind(pg([...by.keys()])).all()).results) { by.delete(s.handle); out.blacklisted++; }
  const list = [...by.values()].map((r) => ({ id: crypto.randomUUID(), ...r }));
  const keep = ['name', 'niche', 'city', 'state', 'language', 'gender', 'email', 'phone', 'rate_reel', 'rate_story', 'rate_post', 'tags', 'notes'].map((c) => `${c} = COALESCE(excluded.${c}, creators.${c})`);
  const live = "(creators.verified = 1 OR creators.last_synced_at IS NOT NULL)";
  const nums = ['followers', 'avg_views', 'engagement_rate', 'tier'].map((c) => `${c} = CASE WHEN ${live} THEN COALESCE(creators.${c}, excluded.${c}) ELSE COALESCE(excluded.${c}, creators.${c}) END`);
  await env.DB.tx(async (t: any) => {
    for (let i = 0; i < list.length; i += 250) {
      const r = (await t.prepare(
        `INSERT INTO creators (id, handle, name, niche, city, state, language, gender, followers, avg_views, engagement_rate, email, phone, rate_reel, rate_story, rate_post, tags, notes, tier, source)
         SELECT id, handle, name, niche, city, state, language, gender, followers, avg_views, engagement_rate, email, phone, rate_reel, rate_story, rate_post, tags, notes, tier, 'csv'
         FROM jsonb_to_recordset(?::jsonb) AS x(id text, handle text, name text, niche text, city text, state text, language text, gender text, followers integer, avg_views double precision, engagement_rate double precision,
           email text, phone text, rate_reel integer, rate_story integer, rate_post integer, tags text, notes text, tier text)
         ON CONFLICT (handle) DO UPDATE SET ${[...keep, ...nums].join(', ')}, updated_at = datetime('now') RETURNING (xmax = 0) AS fresh`
      ).bind(JSON.stringify(list.slice(i, i + 250))).all()).results;
      for (const x of r) if (x.fresh) out.added++; else out.updated++;
    }
  });
  return out;
}

export function importMessage(r: ImportResult): string {
  const n = (x: number) => x.toLocaleString('en-IN');
  const skipped = [r.bad && `${n(r.bad)} without a usable Instagram handle`, r.repeats && `${n(r.repeats)} repeated in the sheet`, r.removed && `${n(r.removed)} who asked to be removed`, r.blacklisted && `${n(r.blacklisted)} blacklisted`].filter(Boolean);
  return `Read ${n(r.read)} rows: ${n(r.added)} new creators, ${n(r.updated)} updated.${skipped.length ? ` Skipped: ${skipped.join(', ')}.` : ''}`;
}
