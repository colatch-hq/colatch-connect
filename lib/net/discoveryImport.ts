// Import a researched list of creators into the Discover review queue.
//
// For lists gathered by hand from public pages (creator lists, agency rosters, press). Every row needs a public
// source link, and goes through the same path as an agent result: known and removed creators are skipped, the row
// waits for a person to approve it, and follower numbers stay "claimed" until the official API check confirms them.
import { env } from './env';
import { normHandle, alreadyKnown, confirmInstagram, confirmYouTube } from './discovery';
import { metaReady } from './meta';
import { youtubeReady } from './discovery';

export const IMPORT_COLUMNS = ['platform', 'handle', 'name', 'niche', 'city', 'language', 'claimed_followers', 'source_url', 'source_title'];
export const IMPORT_MAX = 1500;

/** RFC 4180-ish CSV: quotes, doubled quotes, commas and newlines inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = '', q = false;
  const s = String(text || '').replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q) {
      if (ch === '"' && s[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && s[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

const clip = (v: unknown, n: number) => { const t = String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n); return t || null; };

export function cleanRow(o: Record<string, string>): { ok: true; row: any } | { ok: false; why: string } {
  const platform = String(o.platform || '').toLowerCase().trim();
  if (platform !== 'instagram' && platform !== 'youtube') return { ok: false, why: 'platform' };
  const handle = normHandle(platform, o.handle || '');
  if (!handle) return { ok: false, why: 'handle' };
  let url: URL;
  try { url = new URL(String(o.source_url || '').trim()); } catch { return { ok: false, why: 'source' }; }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return { ok: false, why: 'source' };
  if (/(^|\.)(instagram|facebook|threads)\.(com|net)$/i.test(url.hostname)) return { ok: false, why: 'source' };
  return { ok: true, row: {
    platform, handle, name: clip(o.name, 120), niche: clip(o.niche, 60), city: clip(o.city, 60), language: clip(o.language, 60),
    claimed_followers: clip(o.claimed_followers, 40),
    evidence: [{ id: 'src1', url: url.toString().slice(0, 500), title: clip(o.source_title, 200) || url.hostname, quotes: [] }],
  } };
}

export async function importList(csv: string, actor: string) {
  const rows = parseCsv(csv);
  if (rows.length < 2) throw new Error('The file needs a header row and at least one creator.');
  const head = rows[0].map((h) => h.trim().toLowerCase().replace(/\s+/g, '_'));
  for (const need of ['platform', 'handle', 'source_url']) if (!head.includes(need)) throw new Error(`Missing the "${need}" column. Columns: ${IMPORT_COLUMNS.join(', ')}.`);
  if (rows.length - 1 > IMPORT_MAX) throw new Error(`At most ${IMPORT_MAX} rows per file.`);
  const out = { added: 0, skipped: {} as Record<string, number> };
  const bump = (k: string) => { out.skipped[k] = (out.skipped[k] || 0) + 1; };
  const seen = new Set<string>();
  for (const r of rows.slice(1)) {
    const o = Object.fromEntries(head.map((h, i) => [h, r[i] ?? '']));
    const c = cleanRow(o);
    if (c.ok === false) { bump(`bad ${c.why}`); continue; }
    const key = `${c.row.platform}:${c.row.handle}`;
    if (seen.has(key)) { bump('duplicate in file'); continue; }
    seen.add(key);
    const why = await alreadyKnown(c.row.platform, c.row.handle);
    if (why) { bump(why); continue; }
    const res = await env.DB.prepare(`INSERT INTO creator_candidates (id, run_id, platform, handle, name, city, niche, language, claimed_followers, evidence, handle_in_sources, confirm_status, confirm_note)
      VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'not_checked', ?) ON CONFLICT DO NOTHING`)
      .bind(crypto.randomUUID(), c.row.platform, c.row.handle, c.row.name, c.row.city, c.row.niche, c.row.language, c.row.claimed_followers, JSON.stringify(c.row.evidence), `Imported list (${actor})`).run();
    if (res.meta?.changes) out.added++; else bump('already_queued');
  }
  return out;
}

/** Check not-yet-checked candidates against Instagram's and YouTube's official APIs, within a time budget. */
export async function confirmPending(budgetMs = 50_000): Promise<string> {
  const ig = metaReady(env as any), yt = youtubeReady();
  if (!ig && !yt) return 'Not connected: add the Meta keys (Instagram) or YOUTUBE_API_KEY (YouTube) in Vercel first.';
  const plats = [ig && 'instagram', yt && 'youtube'].filter(Boolean) as string[];
  const rows = ((await env.DB.prepare(`SELECT id, platform, handle FROM creator_candidates WHERE review='pending' AND confirm_status='not_checked' AND platform IN (${plats.map(() => '?').join(',')}) ORDER BY created_at LIMIT 200`).bind(...plats).all()).results ?? []) as any[];
  const { withBudget } = await import('./posttrack');
  let confirmed = 0;
  const r = await withBudget(rows, async (c: any) => {
    const conf = c.platform === 'instagram' ? await confirmInstagram(c.handle) : await confirmYouTube(c.handle);
    if (conf.status === 'confirmed') confirmed++;
    await env.DB.prepare('UPDATE creator_candidates SET confirm_status=?, confirm_note=?, confirmed=?, confirmed_at=? WHERE id=?')
      .bind(conf.status, conf.note || null, conf.data ? JSON.stringify(conf.data) : null, conf.status === 'confirmed' ? new Date().toISOString() : null, c.id).run();
    return true;
  }, budgetMs, 4);
  return `Checked ${r.ok} of ${rows.length}: ${confirmed} confirmed.${r.left ? ` ${r.left} left, press again.` : ''}`;
}
