// The Claude (Anthropic) API key, managed by owners and admins from Admin › Claude AI.
//
// The key is stored in app_settings encrypted with AES-256-GCM. The encryption key is derived (HKDF-SHA256) from
// SETTINGS_ENCRYPTION_KEY when that Vercel setting exists, otherwise from DATABASE_URL, which holds the database
// password and never lives inside the database. A database dump alone therefore cannot reveal the Claude key.
// If the secret it was encrypted with changes, the stored key can't be read and an admin pastes it again.
//
// The key is never sent back to the browser: pages only see the last four characters.
// ANTHROPIC_API_KEY in Vercel still works as a fallback when no key has been saved here.
import { env } from './env';

export const AI_SETTING = 'ai_claude';
export const DEFAULT_MODEL = 'claude-sonnet-5-5';
export const MODELS = [
  ['claude-sonnet-5-5', 'Claude Sonnet 5.5 (recommended)'],
  ['claude-haiku-5-5', 'Claude Haiku 5.5 (fastest, cheapest)'],
  ['claude-opus-5-5', 'Claude Opus 5.5 (most capable)'],
] as const;
const API = 'https://api.anthropic.com/v1/messages';

export type StoredAi = { ct: string; iv: string; v: number; last4: string; model: string; saved_by?: string; saved_at?: string; tested_at?: string };
export type AiStatus = { source: 'settings' | 'env' | 'none'; last4: string | null; model: string; unreadable: boolean; savedAt: string | null; testedAt: string | null };

// ------------------------------------------------------------------ encryption
const te = new TextEncoder();
const b64 = (u: Uint8Array) => { let s = ''; for (const b of u) s += String.fromCharCode(b); return btoa(s); };
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

function rootSecret(e: Record<string, any> = env as any): string {
  const s = e.SETTINGS_ENCRYPTION_KEY || e.DATABASE_URL || e.POSTGRES_URL || '';
  if (!s) throw new Error('No secret to encrypt settings with (set SETTINGS_ENCRYPTION_KEY or DATABASE_URL).');
  return String(s);
}

async function aesKey(secret: string): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', te.encode(secret), 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: te.encode('colatch-connect/settings/v1'), info: te.encode('ai_claude') },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']
  );
}

export async function sealText(plain: string, secret = rootSecret()): Promise<{ ct: string; iv: string; v: number }> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(secret), te.encode(plain)));
  return { ct: b64(ct), iv: b64(iv), v: 1 };
}

export async function openText(box: { ct: string; iv: string }, secret = rootSecret()): Promise<string> {
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv) }, await aesKey(secret), unb64(box.ct));
  return new TextDecoder().decode(pt);
}

// ------------------------------------------------------------------ validation
export function keyProblem(key: string): string | null {
  const k = key.trim();
  if (!k) return 'Paste the API key.';
  if (/\s/.test(k)) return 'The key has spaces in it. Copy it again from the Anthropic console.';
  if (!k.startsWith('sk-ant-')) return 'That does not look like an Anthropic key. It starts with sk-ant-.';
  if (k.length < 40 || k.length > 300) return 'The key looks cut off. Copy it again from the Anthropic console.';
  return null;
}
export const modelOk = (m: string) => MODELS.some(([id]) => id === m);

// ------------------------------------------------------------------ storage
async function readStored(): Promise<StoredAi | null> {
  const r = await env.DB.prepare('SELECT value FROM app_settings WHERE key = ?').bind(AI_SETTING).first().catch(() => null);
  if (!r?.value) return null;
  try { return JSON.parse(r.value); } catch { return null; }
}

/** What the admin page shows. Never includes the key itself. */
export async function aiStatus(): Promise<AiStatus> {
  const s = await readStored();
  if (s) {
    let unreadable = false;
    try { await openText(s); } catch { unreadable = true; }
    return { source: 'settings', last4: s.last4, model: s.model || DEFAULT_MODEL, unreadable, savedAt: s.saved_at || null, testedAt: s.tested_at || null };
  }
  const k = String((env as any).ANTHROPIC_API_KEY || '');
  return { source: k ? 'env' : 'none', last4: k ? k.slice(-4) : null, model: DEFAULT_MODEL, unreadable: false, savedAt: null, testedAt: null };
}

/** The key and model to call Claude with, or null when none is set (callers fall back to rules). */
export async function claudeConfig(): Promise<{ key: string; model: string } | null> {
  const s = await readStored();
  if (s) {
    try { return { key: await openText(s), model: s.model || DEFAULT_MODEL }; } catch { /* unreadable: fall through to env */ }
  }
  const k = String((env as any).ANTHROPIC_API_KEY || '');
  return k ? { key: k, model: String((env as any).ANTHROPIC_MODEL || DEFAULT_MODEL) } : null;
}

export async function saveKey(key: string, model: string, actor: string) {
  const k = key.trim();
  const box = await sealText(k);
  const val: StoredAi = { ...box, last4: k.slice(-4), model, saved_by: actor, saved_at: new Date().toISOString(), tested_at: new Date().toISOString() };
  await env.DB.prepare('INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value')
    .bind(AI_SETTING, JSON.stringify(val)).run();
}

export async function setModel(model: string) {
  const s = await readStored();
  if (!s) throw new Error('Save a key first.');
  await env.DB.prepare('UPDATE app_settings SET value = ? WHERE key = ?').bind(JSON.stringify({ ...s, model }), AI_SETTING).run();
}

export async function markTested() {
  const s = await readStored();
  if (s) await env.DB.prepare('UPDATE app_settings SET value = ? WHERE key = ?').bind(JSON.stringify({ ...s, tested_at: new Date().toISOString() }), AI_SETTING).run();
}

export async function removeKey() {
  await env.DB.prepare('DELETE FROM app_settings WHERE key = ?').bind(AI_SETTING).run();
}

// ------------------------------------------------------------------ calling Claude
async function logUsage(feature: string, model: string, ok: boolean, ms: number, inTok = 0, outTok = 0, error: string | null = null) {
  await env.DB.prepare(
    'INSERT INTO ai_usage (feature, model, ok, ms, input_tokens, output_tokens, error) VALUES (?,?,?,?,?,?,?)'
  ).bind(feature, model, ok ? 1 : 0, ms, inTok, outTok, error ? error.slice(0, 300) : null).run().catch(() => {});
}

export class ClaudeError extends Error { constructor(msg: string, public status = 0) { super(msg); } }

/** One Messages API call. Returns the text of the reply. Logs usage; never logs the prompt or the key. */
export async function callClaude(opts: { feature: string; system: string; user: string; maxTokens?: number; timeoutMs?: number; key?: string; model?: string; log?: boolean }): Promise<string> {
  const cfg = opts.key ? { key: opts.key, model: opts.model || DEFAULT_MODEL } : await claudeConfig();
  if (!cfg) throw new ClaudeError('No Claude key is set.');
  const model = opts.model || cfg.model;
  const t0 = Date.now();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 12000);
  try {
    const res = await fetch(API, {
      method: 'POST', signal: ctrl.signal,
      headers: { 'x-api-key': cfg.key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model, max_tokens: opts.maxTokens ?? 800, system: opts.system, messages: [{ role: 'user', content: opts.user }] }),
    });
    const data: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = res.status === 401 ? 'The key was refused (401). Check it in the Anthropic console.'
        : res.status === 403 ? 'This key has no access to that model (403).'
        : res.status === 404 ? 'That model name is not available to this key (404).'
        : res.status === 429 ? 'Claude is rate-limiting this key (429). Try again in a minute.'
        : res.status === 529 || res.status >= 500 ? `Claude is busy or down (${res.status}).`
        : `Claude returned ${res.status}.`;
      if (opts.log !== false) await logUsage(opts.feature, model, false, Date.now() - t0, 0, 0, msg);
      throw new ClaudeError(msg, res.status);
    }
    const text = (data.content || []).filter((c: any) => c.type === 'text').map((c: any) => c.text).join('');
    if (opts.log !== false) await logUsage(opts.feature, model, true, Date.now() - t0, data.usage?.input_tokens || 0, data.usage?.output_tokens || 0);
    return text;
  } catch (e: any) {
    if (e instanceof ClaudeError) throw e;
    const msg = e?.name === 'AbortError' ? 'Claude took too long to answer.' : 'Could not reach Claude.';
    if (opts.log !== false) await logUsage(opts.feature, model, false, Date.now() - t0, 0, 0, msg);
    throw new ClaudeError(msg);
  } finally { clearTimeout(timer); }
}

/** A tiny real request to prove a key and model work. Returns null when fine, or what went wrong. */
export async function testKey(key: string, model: string): Promise<string | null> {
  try {
    await callClaude({ feature: 'test', key, model, system: 'Reply with the single word: ok', user: 'ping', maxTokens: 5, timeoutMs: 10000 });
    return null;
  } catch (e: any) { return e?.message || 'The test failed.'; }
}

/** Last 30 days of usage for the admin page. */
export async function usageSummary() {
  const tot = await env.DB.prepare(
    `SELECT COUNT(*) n, SUM(CASE WHEN ok = 1 THEN 0 ELSE 1 END) failed, COALESCE(SUM(input_tokens),0) tin, COALESCE(SUM(output_tokens),0) tout,
            ROUND(AVG(ms)) ms
     FROM ai_usage WHERE at > now() - interval '30 days'`
  ).first().catch(() => null);
  const byFeature = (await env.DB.prepare(
    `SELECT feature, COUNT(*) n, COALESCE(SUM(input_tokens + output_tokens),0) tokens FROM ai_usage WHERE at > now() - interval '30 days' GROUP BY feature ORDER BY n DESC`
  ).all().catch(() => ({ results: [] }))).results ?? [];
  const recent = (await env.DB.prepare(
    `SELECT at, feature, model, ok, ms, input_tokens, output_tokens, error FROM ai_usage ORDER BY at DESC LIMIT 12`
  ).all().catch(() => ({ results: [] }))).results ?? [];
  return { tot, byFeature, recent };
}
