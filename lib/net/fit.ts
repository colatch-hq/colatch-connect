// Who a campaign is looking for: the team's own rules and questions, and how well each person who registers fits.
//  - it only sorts and explains; a person still accepts or rejects everyone
//  - anything not answered or not known is "check", never "doesn't fit"
//  - questions can't ask for identity numbers, bank details, health, religion or caste
import { tidyCity } from './tidy';

export type Rules = { min?: number; max?: number; places?: string[]; languages?: string[]; topics?: string[]; platforms?: string[] };
export type Question = { id: string; label: string; type: 'text' | 'number' | 'yesno' | 'choice'; options?: string[]; good?: string; required?: boolean };
export type Fit = { fit: 'yes' | 'check' | 'no'; misses: string };
export const MAX_QUESTIONS = 10;
export const TYPES: Array<[Question['type'], string]> = [['text', 'Short answer'], ['number', 'Number'], ['yesno', 'Yes or no'], ['choice', 'Pick from a list']];

const s = (v: unknown, n: number) => String(v ?? '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const lc = (v: unknown) => String(v ?? '').trim().toLowerCase();
export const splitList = (v: unknown, max = 30) => [...new Set(s(v, 1500).split(/[,;\n]/).map((x) => x.trim()).filter(Boolean))].slice(0, max);
const int = (v: unknown) => { const n = Number(String(v ?? '').replace(/[,\s]/g, '')); return String(v ?? '').trim() !== '' && Number.isFinite(n) && n >= 0 ? Math.round(n) : undefined; };
const PRIVATE = /aadha?ar|\bpan\b|pan (card|number)|passport|voter id|driving licen|bank (account|detail|name|statement|balance)|account (no|number)|ifsc|upi id|password|\botp\b|(atm|upi) pin|health (condition|issue|problem|histor|detail|record)|disease|illness|medical|disabilit|pregnan|religion|\bcaste\b|sexual|which party|vote for|salary|income/i;

export function readRules(f: Record<string, any>, topics: string[], platforms: string[]): Rules {
  const all = (k: string) => ([] as any[]).concat(f[k] ?? []).map(String);
  const r: Rules = { min: int(f.r_min), max: int(f.r_max), places: splitList(f.r_places), languages: splitList(f.r_languages), topics: all('r_topics').filter((x) => topics.includes(x)), platforms: all('r_platforms').filter((x) => platforms.includes(x)) };
  if (r.min != null && r.max != null && r.min > r.max) throw new Error('The smallest follower count is bigger than the largest.');
  return Object.fromEntries(Object.entries(r).filter(([, v]) => v != null && (!Array.isArray(v) || v.length))) as Rules;
}
/** Rows q0_label, q0_type, q0_options, q0_good, q0_required, q0_id … An empty label removes that question. */
export function readQuestions(f: Record<string, any>): Question[] {
  const out: Question[] = [];
  for (let i = 0; i < MAX_QUESTIONS; i++) {
    const label = s(f[`q${i}_label`], 140);
    if (!label) continue;
    if (PRIVATE.test(label)) throw new Error(`"${label}" can't be asked here. Identity numbers, bank details, health, religion and caste are never collected on this form.`);
    const type = (TYPES.find(([t]) => t === f[`q${i}_type`])?.[0] || 'text') as Question['type'];
    const options = type === 'choice' ? splitList(f[`q${i}_options`], 20) : undefined;
    if (type === 'choice' && (options!.length < 2)) throw new Error(`Add at least two answers to choose from for "${label}", separated by commas.`);
    const good = s(f[`q${i}_good`], 200);
    if (good && type === 'number' && !/^\s*[\d,]+\s*(-|to|\+)?\s*[\d,]*\s*$/i.test(good)) throw new Error(`For "${label}", write the good answer as a number, like 5, 5+ or 5-10.`);
    if (good && type === 'choice' && !splitList(good).every((g) => options!.some((o) => lc(o) === lc(g)))) throw new Error(`The good answer for "${label}" must be one of its choices.`);
    if (good && type === 'yesno' && !['yes', 'no'].includes(lc(good))) throw new Error(`The good answer for "${label}" must be Yes or No.`);
    const id = /^c[a-z0-9]{6}$/.test(String(f[`q${i}_id`])) && !out.some((q) => q.id === f[`q${i}_id`]) ? String(f[`q${i}_id`]) : `c${crypto.randomUUID().replace(/-/g, '').slice(0, 6)}`;
    out.push({ id, label, type, ...(options ? { options } : {}), ...(good ? { good } : {}), ...(f[`q${i}_required`] ? { required: true } : {}) });
  }
  return out;
}
/** Answers from the registration form, checked against the questions. Unknown fields are ignored. */
export function readAnswers(qs: Question[], f: Record<string, any>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const q of qs) {
    let v = s(f[`a_${q.id}`], 200);
    if (q.type === 'choice') v = q.options!.find((o) => o === v) || '';
    if (q.type === 'yesno') v = ['Yes', 'No'].includes(v) ? v : '';
    if (q.type === 'number' && v) { const n = int(v); if (n == null) throw new Error(`"${q.label}" needs a number.`); v = String(n); }
    if (!v && q.required) throw new Error(`Please answer: ${q.label}`);
    if (v) out[q.id] = v;
  }
  return out;
}
function goodAnswer(q: Question, a: string): boolean {
  const g = q.good!;
  if (q.type === 'number') {
    const n = Number(a), [x, y] = (g.replace(/,/g, '').match(/\d+/g) || []).map(Number);
    return y != null ? n >= x && n <= y : /\+/.test(g) ? n >= x : n === x;
  }
  if (q.type === 'text') return splitList(g).some((w) => lc(a).includes(lc(w)));
  return splitList(g).some((w) => lc(w) === lc(a));
}
const say = (n: number) => n.toLocaleString('en-IN');
export function fitOf(r: Rules, qs: Question[], m: Record<string, any>): Fit {
  const no: string[] = [], check: string[] = [];
  const f = m.followers == null ? null : Number(m.followers);
  if (r.min != null || r.max != null) {
    if (f == null) check.push('followers not known');
    else if (r.min != null && f < r.min) no.push(`under ${say(r.min)} followers`);
    else if (r.max != null && f > r.max) no.push(`over ${say(r.max)} followers`);
  }
  if (r.places?.length) {
    const norm = (v: unknown) => { const t = tidyCity(String(v ?? '')); return [lc(v), lc(t.city), lc(t.state)].filter(Boolean); };
    const mine = [...norm(m.city), ...norm(m.state)];
    if (!mine.length) check.push('place not known');
    else if (r.places.some((p) => norm(p).some((x) => mine.includes(x)))) { /* fits */ }
    // "Gujarat" can't be ruled out for someone who only wrote "Surat".
    else if (r.places.some((p) => tidyCity(p).state) && !lc(m.state) && !tidyCity(String(m.city ?? '')).state) check.push('state not given');
    else no.push(`not in ${r.places.slice(0, 3).join(', ')}${r.places.length > 3 ? '…' : ''}`);
  }
  if (r.languages?.length) {
    if (!lc(m.language)) check.push('language not given');
    else if (!r.languages.some((l) => lc(m.language).includes(lc(l)))) no.push(`doesn't post in ${r.languages.slice(0, 3).join(', ')}`);
  }
  if (r.topics?.length) { if (!m.category) check.push('topic not known'); else if (!r.topics.includes(m.category)) no.push(`topic is ${m.category}`); }
  if (r.platforms?.length && !r.platforms.includes(m.platform)) no.push(`uses ${m.platform}`);
  const ans = m.answers || {};
  for (const q of qs) if (q.good) {
    if (!ans[q.id]) check.push(`no answer: ${q.label}`);
    else if (!goodAnswer(q, ans[q.id])) no.push(`${q.label}: ${ans[q.id]}`);
  }
  return { fit: no.length ? 'no' : check.length ? 'check' : 'yes', misses: [...no, ...check].join('; ').slice(0, 400) };
}
/** Plain list of what we ask for, for the registration page. The good answers to questions are not given away. */
export function rulesText(r: Rules, platformLabel: (p: string) => string): string[] {
  return [
    r.min != null && r.max != null ? `${say(r.min)} to ${say(r.max)} followers` : r.min != null ? `At least ${say(r.min)} followers` : r.max != null ? `Up to ${say(r.max)} followers` : '',
    r.places?.length ? `Based in ${r.places.join(', ')}` : '', r.languages?.length ? `Posts in ${r.languages.join(', ')}` : '',
    r.topics?.length ? `Topics: ${r.topics.join(', ')}` : '', r.platforms?.length ? `On ${r.platforms.map(platformLabel).join(', ')}` : '',
  ].filter(Boolean) as string[];
}
export const parse = <T>(v: any, empty: T): T => (v == null ? empty : typeof v === 'string' ? JSON.parse(v) : v);
