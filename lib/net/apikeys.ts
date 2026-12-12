// Read-only public API keys (Integrations › API keys). The key is shown once; only its SHA-256 is stored.
import { env } from './env';
import { sha256 } from './contracts';

export const RATE_PER_MINUTE = 60;

function rand(n = 24) {
  const b = new Uint8Array(n);
  crypto.getRandomValues(b);
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function createKey(name: string, actor: string): Promise<{ id: string; key: string }> {
  const label = String(name ?? '').trim().slice(0, 80);
  if (label.length < 2) throw new Error('Name the key (for example "Zapier" or "Client dashboard").');
  const active = Number((await env.DB.prepare('SELECT COUNT(*) n FROM api_keys WHERE revoked_at IS NULL').first())?.n || 0);
  if (active >= 20) throw new Error('20 active keys is the limit. Revoke one you no longer use.');
  const key = `clk_${rand()}`;
  const id = crypto.randomUUID();
  await env.DB.prepare('INSERT INTO api_keys (id, name, prefix, key_hash, created_by) VALUES (?,?,?,?,?)').bind(id, label, key.slice(0, 8), await sha256(key), actor).run();
  return { id, key };
}

export async function revokeKey(id: string) {
  await env.DB.prepare('UPDATE api_keys SET revoked_at=now() WHERE id=? AND revoked_at IS NULL').bind(id).run();
}

export async function listKeys() {
  return ((await env.DB.prepare('SELECT id, name, prefix, created_by, created_at, last_used_at, uses, revoked_at FROM api_keys ORDER BY revoked_at NULLS FIRST, created_at DESC LIMIT 50').all().catch(() => ({ results: [] }))).results ?? []) as any[];
}

export type ApiAuth = { ok: true; keyId: string } | { ok: false; status: number; error: string };

/** Checks "Authorization: Bearer clk_…" and the per-key rate limit. */
export async function authorize(req: Request): Promise<ApiAuth> {
  const h = req.headers.get('authorization') || '';
  const m = /^Bearer\s+(clk_[A-Za-z0-9_-]{20,60})$/.exec(h.trim());
  if (!m) return { ok: false, status: 401, error: 'Send your key as "Authorization: Bearer clk_…".' };
  const row: any = await env.DB.prepare('SELECT id, revoked_at FROM api_keys WHERE key_hash=?').bind(await sha256(m[1])).first();
  if (!row || row.revoked_at) return { ok: false, status: 401, error: 'This key is not valid or was revoked.' };
  const minute = new Date().toISOString().slice(0, 16);
  const n = Number((await env.DB.prepare('INSERT INTO api_calls (key_id, minute, n) VALUES (?,?,1) ON CONFLICT (key_id, minute) DO UPDATE SET n = api_calls.n + 1 RETURNING n').bind(row.id, minute).first())?.n || 0);
  if (n > RATE_PER_MINUTE) return { ok: false, status: 429, error: `Limit is ${RATE_PER_MINUTE} requests a minute per key.` };
  await env.DB.prepare('UPDATE api_keys SET last_used_at=now(), uses=uses+1 WHERE id=?').bind(row.id).run();
  return { ok: true, keyId: row.id };
}

export function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
}

export const clampLimit = (v: unknown, def = 50) => { const n = Math.floor(Number(v)); return n >= 1 && n <= 200 ? n : def; };
