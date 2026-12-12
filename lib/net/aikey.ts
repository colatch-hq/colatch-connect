// The Claude (Anthropic) API key, managed by owners and admins from Admin › Claude AI, and the one function every
// feature uses to call Claude.
//
// Key storage: app_settings, AES-256-GCM. Version 2 boxes are encrypted with a key derived (HKDF-SHA256) from the
// dedicated SETTINGS_ENCRYPTION_KEY Vercel setting, with the setting's name bound in as associated data. That secret
// is independent of the database, so a password rotation on Neon can't lock the key away and a database dump alone
// can't reveal it. Version 1 boxes (and v2 when SETTINGS_ENCRYPTION_KEY is missing) fall back to DATABASE_URL, which
// is weaker; the admin page warns about it, and a v1 box is upgraded to v2 automatically once the setting exists.
//
// Key source is explicit: a saved key, else ANTHROPIC_API_KEY from Vercel, else none. A saved key that can't be read
// does NOT silently fall back to another account's key: AI turns off and the admin page says why.
//
// Calls: one end-to-end deadline, at most one retry (only for errors worth retrying, and only inside the deadline),
// a daily cap checked before every call, structured JSON output when a schema is given, and usage logged with
// Anthropic's request id. Prompts, keys and model answers are never logged.
import { env } from './env';

export const AI_SETTING = 'ai_claude';
export const DEFAULT_MODEL = 'claude-haiku-5-5';
export const MODELS = [
  ['claude-haiku-5-5', 'Claude Haiku 5.5 (recommended: fastest, cheapest)'],
  ['claude-sonnet-5-5', 'Claude Sonnet 5.5 (stronger, slower)'],
  ['claude-opus-5-5', 'Claude Opus 5.5 (most capable, slowest)'],
] as const;
const API = 'https://api.anthropic.com/v1';

/** Daily limits, checked before every call. Override with AI_DAILY_CALL_CAP / AI_USER_DAILY_CAP in Vercel. */
export function caps(e: Record<string, any> = env as any) {
  const n = (v: any, d: number) => { const x = Number(v); return Number.isFinite(x) && x > 0 ? Math.floor(x) : d; };
  return { platform: n(e.AI_DAILY_CALL_CAP, 500), perUser: n(e.AI_USER_DAILY_CAP, 150) };
}

export type StoredAi = { ct: string; iv: string; v: number; last4: string; model: string; saved_by?: string; saved_at?: string; tested_at?: string };
export type AiStatus = {
  source: 'settings' | 'env' | 'none'; last4: string | null; model: string; unreadable: boolean;
  savedAt: string | null; testedAt: string | null; strongSecret: boolean; boxVersion: number | null;
};

// ------------------------------------------------------------------ encryption
const te = new TextEncoder();
const b64 = (u: Uint8Array) => { let s = ''; for (const b of u) s += String.fromCharCode(b); return btoa(s); };
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const AAD = te.encode('colatch-connect:app_settings:ai_claude');

/** True when the dedicated SETTINGS_ENCRYPTION_KEY is set (at least 32 characters). */
export function hasStrongSecret(e: Record<string, any> = env as any): boolean {
  return String(e.SETTINGS_ENCRYPTION_KEY || '').length >= 32;
}
function strongSecret(e: Record<string, any> = env as any): string | null {
  return hasStrongSecret(e) ? String(e.SETTINGS_ENCRYPTION_KEY) : null;
}
function legacySecret(e: Record<string, any> = env as any): string | null {
  const s = e.DATABASE_URL || e.POSTGRES_URL || '';
  return s ? String(s) : null;
}

async function aesKey(secret: string): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', te.encode(secret), 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: te.encode('colatch-connect/settings/v1'), info: te.encode('ai_claude') },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']
  );
}

/**
 * Encrypts with the given secret, else SETTINGS_ENCRYPTION_KEY (v2, with associated data), else DATABASE_URL (v1).
 * Passing `secret` is for tests and always produces a v2 box.
 */
export async function sealText(plain: string, secret?: string): Promise<{ ct: string; iv: string; v: number }> {
  const s = secret ?? strongSecret();
  const v = s ? 2 : 1;
  const key = s ?? legacySecret();
  if (!key) throw new Error('No secret to encrypt settings with. Add SETTINGS_ENCRYPTION_KEY in Vercel.');
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const params: AesGcmParams = v === 2 ? { name: 'AES-GCM', iv, additionalData: AAD } : { name: 'AES-GCM', iv };
  const ct = new Uint8Array(await crypto.subtle.encrypt(params, await aesKey(key), te.encode(plain)));
  return { ct: b64(ct), iv: b64(iv), v };
}

/** Decrypts a v1 or v2 box. Throws when the secret it was made with is gone or the box was tampered with. */
export async function openText(box: { ct: string; iv: string; v?: number }, secret?: string): Promise<string> {
  const v = Number(box.v || 1);
  const key = secret ?? (v === 2 ? strongSecret() : legacySecret());
  if (!key) throw new Error('The secret this key was saved with is missing.');
  const params: AesGcmParams = v === 2 ? { name: 'AES-GCM', iv: unb64(box.iv), additionalData: AAD } : { name: 'AES-GCM', iv: unb64(box.iv) };
  const pt = await crypto.subtle.decrypt(params, await aesKey(key), unb64(box.ct));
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
async function writeStored(val: StoredAi) {
  await env.DB.prepare('INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value')
    .bind(AI_SETTING, JSON.stringify(val)).run();
}

/** Opens the saved key; upgrades a v1 box to v2 as soon as SETTINGS_ENCRYPTION_KEY exists. */
async function openStored(s: StoredAi): Promise<string> {
  const key = await openText(s);
  if (Number(s.v || 1) < 2 && hasStrongSecret()) {
    const box = await sealText(key);
    await writeStored({ ...s, ...box }).catch(() => {});
  }
  return key;
}

/** What the admin page shows. Never includes the key itself. */
export async function aiStatus(): Promise<AiStatus> {
  const strong = hasStrongSecret();
  const s = await readStored();
  if (s) {
    let unreadable = false;
    try { await openStored(s); } catch { unreadable = true; }
    const again = unreadable ? s : (await readStored()) || s;
    return { source: 'settings', last4: s.last4, model: s.model || DEFAULT_MODEL, unreadable, savedAt: s.saved_at || null, testedAt: s.tested_at || null, strongSecret: strong, boxVersion: Number(again.v || 1) };
  }
  const k = String((env as any).ANTHROPIC_API_KEY || '');
  return { source: k ? 'env' : 'none', last4: k ? k.slice(-4) : null, model: envModel(), unreadable: false, savedAt: null, testedAt: null, strongSecret: strong, boxVersion: null };
}

const envModel = () => { const m = String((env as any).ANTHROPIC_MODEL || ''); return modelOk(m) ? m : DEFAULT_MODEL; };

/**
 * The key and model to call Claude with, or null (callers then use their rules-based fallback).
 * A saved key wins. A saved key that can't be decrypted means AI is off, never a silent switch to another key.
 */
export async function claudeConfig(): Promise<{ key: string; model: string; source: 'settings' | 'env' } | null> {
  const s = await readStored();
  if (s) {
    try { return { key: await openStored(s), model: modelOk(s.model) ? s.model : DEFAULT_MODEL, source: 'settings' }; } catch { return null; }
  }
  const k = String((env as any).ANTHROPIC_API_KEY || '');
  return k ? { key: k, model: envModel(), source: 'env' } : null;
}

export async function saveKey(key: string, model: string, actor: string) {
  const k = key.trim();
  const box = await sealText(k);
  const now = new Date().toISOString();
  await writeStored({ ...box, last4: k.slice(-4), model, saved_by: actor, saved_at: now, tested_at: now });
}

export async function setModel(model: string) {
  const s = await readStored();
  if (!s) throw new Error('Save a key first.');
  await writeStored({ ...s, model });
}

export async function markTested() {
  const s = await readStored();
  if (s) await writeStored({ ...s, tested_at: new Date().toISOString() });
}

export async function removeKey() {
  await env.DB.prepare('DELETE FROM app_settings WHERE key = ?').bind(AI_SETTING).run();
}

// ------------------------------------------------------------------ usage log and daily caps
async function logUsage(u: { feature: string; model: string; ok: boolean; ms: number; inTok?: number; outTok?: number; error?: string | null; actor?: string | null; requestId?: string | null }) {
  await env.DB.prepare(
    'INSERT INTO ai_usage (feature, model, ok, ms, input_tokens, output_tokens, error, actor, request_id) VALUES (?,?,?,?,?,?,?,?,?)'
  ).bind(u.feature, u.model, u.ok ? 1 : 0, u.ms, u.inTok || 0, u.outTok || 0, u.error ? u.error.slice(0, 300) : null, u.actor || null, u.requestId || null)
    .run().catch(() => {});
}

/** Null when a call is allowed now, or the reason it isn't. Counts every attempt today (UTC), failed ones too. */
export async function overCap(actor?: string | null): Promise<string | null> {
  const c = caps();
  const all = await env.DB.prepare("SELECT COUNT(*) n FROM ai_usage WHERE at >= date_trunc('day', now())").first().catch(() => null);
  if (Number(all?.n || 0) >= c.platform) return `The team's daily Claude limit (${c.platform} calls) is used up. It resets at 05:30 IST.`;
  if (actor) {
    const me = await env.DB.prepare("SELECT COUNT(*) n FROM ai_usage WHERE actor = ? AND at >= date_trunc('day', now())").bind(actor).first().catch(() => null);
    if (Number(me?.n || 0) >= c.perUser) return `Your daily Claude limit (${c.perUser} calls) is used up. It resets at 05:30 IST.`;
  }
  return null;
}

// ------------------------------------------------------------------ calling Claude
export class ClaudeError extends Error {
  constructor(msg: string, public status = 0, public retryable = false, public kind: 'auth' | 'cap' | 'spend' | 'timeout' | 'network' | 'busy' | 'bad_output' | 'other' = 'other') { super(msg); }
}

/** Plain-language message and retry decision for an Anthropic error response. Exported for tests. */
export function classifyError(status: number, body: any): ClaudeError {
  const code = String(body?.error?.error_code || body?.error?.type || '');
  const text = String(body?.error?.message || '');
  if (status === 401) return new ClaudeError('The key was refused (401). Check it in the Anthropic console.', status, false, 'auth');
  if (status === 403) return new ClaudeError('This key has no access to that model (403).', status, false, 'auth');
  if (status === 404) return new ClaudeError('That model name is not available to this key (404).', status, false, 'other');
  if (status === 402 || code === 'enforced_spend_limit_reached' || /usage limits?|spend limit|credit balance/i.test(text))
    return new ClaudeError('The Anthropic account has hit its spend limit or has no credit. Top up in the Anthropic console.', status, false, 'spend');
  if (status === 413) return new ClaudeError('The request was too large for Claude (413).', status, false, 'other');
  if (status === 400) return new ClaudeError(`Claude rejected the request (400)${text ? ': ' + text.slice(0, 120) : ''}.`, status, false, 'other');
  if (status === 429) return new ClaudeError('Claude is rate-limiting this key (429). Try again in a minute.', status, true, 'busy');
  if (status === 408 || status === 409 || status === 529 || status >= 500) return new ClaudeError(`Claude is busy or down (${status}).`, status, true, 'busy');
  return new ClaudeError(`Claude returned ${status}.`, status, false, 'other');
}

type CallOpts = {
  feature: string; system: string; user?: string;
  maxTokens?: number; timeoutMs?: number; key?: string; model?: string; log?: boolean;
  /** JSON Schema for the answer. Uses Anthropic structured outputs; falls back to a plain call if the API refuses it. */
  schema?: Record<string, any>;
  /** Team member id, for the per-person daily cap. */
  actor?: string | null;
  /** Skip the daily cap (only the admin key test uses this). */
  noCap?: boolean;
  /** Server tools, e.g. Anthropic web search. */
  tools?: any[];
  /** Full conversation instead of a single `user` message (used to continue a paused web search). */
  messages?: any[];
  /** Return the whole Messages API response instead of just the text. */
  raw?: boolean;
};

function body(model: string, o: CallOpts, structured: boolean) {
  const b: any = { model, max_tokens: o.maxTokens ?? 800, system: o.system, messages: o.messages || [{ role: 'user', content: o.user }] };
  if (o.tools?.length) b.tools = o.tools;
  if (structured && o.schema) b.output_config = { format: { type: 'json_schema', schema: o.schema } };
  // Haiku 5.5 thinks by default; short extraction jobs don't need it and shouldn't wait for it.
  if (structured && model.startsWith('claude-haiku')) b.thinking = { type: 'disabled' };
  return b;
}

/** One Messages API call inside one deadline. Returns the text of the reply (or the whole response with `raw`). */
export async function callClaude(opts: CallOpts): Promise<any> {
  const cfg = opts.key ? { key: opts.key, model: opts.model || DEFAULT_MODEL } : await claudeConfig();
  if (!cfg) throw new ClaudeError('No Claude key is set.', 0, false, 'auth');
  const model = opts.model || cfg.model;
  const log = opts.log !== false;
  if (!opts.noCap) {
    const cap = await overCap(opts.actor);
    if (cap) throw new ClaudeError(cap, 0, false, 'cap');
  }
  const deadline = Date.now() + (opts.timeoutMs ?? 12000);
  let structured = !!opts.schema;
  let lastErr: ClaudeError | null = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    const left = deadline - Date.now();
    if (left < 300) break;
    const t0 = Date.now();
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), left);
    let requestId: string | null = null;
    try {
      const res = await fetch(`${API}/messages`, {
        method: 'POST', signal: ctrl.signal,
        headers: { 'x-api-key': cfg.key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
        body: JSON.stringify(body(model, opts, structured)),
      });
      requestId = res.headers.get('request-id');
      const data: any = await res.json().catch(() => ({}));
      if (!res.ok) {
        const err = classifyError(res.status, data);
        if (log) await logUsage({ feature: opts.feature, model, ok: false, ms: Date.now() - t0, error: err.message, actor: opts.actor, requestId });
        // The structured-output fields are newer than the API version header we send. If they're refused, ask once
        // more without them; our own JSON validation still guards the answer.
        if (res.status === 400 && structured && err.kind === 'other') { structured = false; lastErr = err; continue; }
        if (!err.retryable || res.headers.get('x-should-retry') === 'false' || attempt >= 1) throw err;
        const wait = Math.min(Number(res.headers.get('retry-after')) * 1000 || 600, deadline - Date.now() - 500);
        if (wait < 0) throw err;
        await new Promise((r) => setTimeout(r, wait));
        lastErr = err;
        continue;
      }
      if (data.stop_reason === 'refusal') {
        if (log) await logUsage({ feature: opts.feature, model, ok: false, ms: Date.now() - t0, inTok: data.usage?.input_tokens, outTok: data.usage?.output_tokens, error: 'refusal', actor: opts.actor, requestId });
        throw new ClaudeError('Claude declined to answer that.', 200, false, 'bad_output');
      }
      const text = (data.content || []).filter((c: any) => c.type === 'text').map((c: any) => c.text).join('');
      const cut = data.stop_reason === 'max_tokens';
      if (log) await logUsage({ feature: opts.feature, model, ok: !cut, ms: Date.now() - t0, inTok: data.usage?.input_tokens, outTok: data.usage?.output_tokens, error: cut ? 'max_tokens' : null, actor: opts.actor, requestId });
      if (cut && opts.schema) throw new ClaudeError('Claude ran out of room before finishing its answer.', 200, false, 'bad_output');
      return opts.raw ? data : text;
    } catch (e: any) {
      if (e instanceof ClaudeError) throw e;
      const timeout = e?.name === 'AbortError';
      const err = new ClaudeError(timeout ? 'Claude took too long to answer.' : 'Could not reach Claude.', 0, !timeout, timeout ? 'timeout' : 'network');
      if (log) await logUsage({ feature: opts.feature, model, ok: false, ms: Date.now() - t0, error: err.message, actor: opts.actor, requestId });
      if (timeout || attempt >= 1) throw err;
      lastErr = err;
    } finally { clearTimeout(timer); }
  }
  throw lastErr || new ClaudeError('Claude took too long to answer.', 0, false, 'timeout');
}

/**
 * Proves a key and model work. First a free check of the key (GET /v1/models), then a 5-token message on the chosen
 * model, which also catches billing and spend-limit problems. Returns null when fine, or what went wrong.
 */
export async function testKey(key: string, model: string): Promise<string | null> {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    const res = await fetch(`${API}/models?limit=1`, { signal: ctrl.signal, headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' } }).finally(() => clearTimeout(timer));
    if (!res.ok) return classifyError(res.status, await res.json().catch(() => ({}))).message;
  } catch (e: any) {
    return e?.name === 'AbortError' ? 'Anthropic took too long to answer. Try again.' : 'Could not reach Anthropic.';
  }
  try {
    await callClaude({ feature: 'test', key, model, system: 'Reply with the single word: ok', user: 'ping', maxTokens: 5, timeoutMs: 10000, noCap: true });
    return null;
  } catch (e: any) { return e?.message || 'The test failed.'; }
}

/** Last 30 days of usage for the admin page, plus today's count against the caps. */
export async function usageSummary() {
  const tot = await env.DB.prepare(
    `SELECT COUNT(*) n, SUM(CASE WHEN ok = 1 THEN 0 ELSE 1 END) failed, COALESCE(SUM(input_tokens),0) tin, COALESCE(SUM(output_tokens),0) tout,
            ROUND(AVG(ms)) ms
     FROM ai_usage WHERE at > now() - interval '30 days'`
  ).first().catch(() => null);
  const today = await env.DB.prepare("SELECT COUNT(*) n FROM ai_usage WHERE at >= date_trunc('day', now())").first().catch(() => null);
  const byFeature = (await env.DB.prepare(
    `SELECT feature, COUNT(*) n, COALESCE(SUM(input_tokens + output_tokens),0) tokens FROM ai_usage WHERE at > now() - interval '30 days' GROUP BY feature ORDER BY n DESC`
  ).all().catch(() => ({ results: [] }))).results ?? [];
  const recent = (await env.DB.prepare(
    `SELECT at, feature, model, ok, ms, input_tokens, output_tokens, error FROM ai_usage ORDER BY at DESC LIMIT 12`
  ).all().catch(() => ({ results: [] }))).results ?? [];
  return { tot, today: Number(today?.n || 0), caps: caps(), byFeature, recent };
}
