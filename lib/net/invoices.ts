// GST tax invoices for Colatch's fee on a deal.
//
// How the money is split on an invoice (CA to confirm before the first real invoice):
//   - Colatch's fee is Colatch's taxable supply: GST 18% as CGST 9% + SGST 9% inside Colatch's state,
//     IGST 18% when the brand is in another state.
//   - The creator fee (and the creator's own GST, when they are registered) is collected on the creator's behalf
//     as a pure agent, so it is shown on the invoice but kept out of Colatch's taxable value.
// Numbers are gapless per financial year (CLT/26-27/0001), are issued inside one transaction with the counter,
// and an invoice is never deleted: a mistake is cancelled with a reason and a new one issued.
import { env } from './env';
import { db } from './db';
import { newToken } from './tokens';

export class InvoiceError extends Error {}

export const SAC_DEFAULT = '998361';
export const SETTING = 'invoice_profile';

export const STATES: Record<string, string> = {
  '01': 'Jammu and Kashmir', '02': 'Himachal Pradesh', '03': 'Punjab', '04': 'Chandigarh', '05': 'Uttarakhand',
  '06': 'Haryana', '07': 'Delhi', '08': 'Rajasthan', '09': 'Uttar Pradesh', '10': 'Bihar', '11': 'Sikkim',
  '12': 'Arunachal Pradesh', '13': 'Nagaland', '14': 'Manipur', '15': 'Mizoram', '16': 'Tripura', '17': 'Meghalaya',
  '18': 'Assam', '19': 'West Bengal', '20': 'Jharkhand', '21': 'Odisha', '22': 'Chhattisgarh', '23': 'Madhya Pradesh',
  '24': 'Gujarat', '26': 'Dadra and Nagar Haveli and Daman and Diu', '27': 'Maharashtra', '29': 'Karnataka', '30': 'Goa',
  '31': 'Lakshadweep', '32': 'Kerala', '33': 'Tamil Nadu', '34': 'Puducherry', '35': 'Andaman and Nicobar Islands',
  '36': 'Telangana', '37': 'Andhra Pradesh', '38': 'Ladakh', '97': 'Other Territory',
};

const GSTIN_RE = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const B36 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** GSTIN format, state code and check digit. Returns the cleaned GSTIN or null. */
export function cleanGstin(raw: unknown): string | null {
  const g = String(raw ?? '').toUpperCase().replace(/\s+/g, '');
  if (!GSTIN_RE.test(g) || !STATES[g.slice(0, 2)]) return null;
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const v = B36.indexOf(g[i]) * (i % 2 ? 2 : 1);
    sum += Math.floor(v / 36) + (v % 36);
  }
  return B36[(36 - (sum % 36)) % 36] === g[14] ? g : null;
}

export type Party = { name: string; gstin: string | null; address: string; state: string };
export type Profile = Party & { pan?: string; email?: string; sac: string; upi?: string; bank?: string };
export type Line = { text: string; sac?: string; paise: number; taxable: boolean };

export async function getProfile(): Promise<Profile | null> {
  const row: any = await env.DB.prepare('SELECT value FROM app_settings WHERE key=?').bind(SETTING).first().catch(() => null);
  if (!row?.value) return null;
  try { const p = JSON.parse(row.value); return p?.name && p?.state ? p : null; } catch { return null; }
}

/** What's missing before Colatch can issue a tax invoice, in plain words. */
export function profileGaps(p: Profile | null): string[] {
  if (!p) return ['Colatch legal name, GSTIN, address and state'];
  const out: string[] = [];
  if (!p.gstin) out.push('Colatch GSTIN');
  if (!p.address) out.push('Colatch billing address');
  return out;
}

export async function saveProfile(input: Record<string, unknown>): Promise<Profile> {
  const s = (k: string, max = 300) => String(input[k] ?? '').trim().slice(0, max);
  const gstin = cleanGstin(input.gstin);
  if (s('gstin') && !gstin) throw new InvoiceError('That GSTIN is not valid. Check the 15 characters.');
  const state = gstin ? gstin.slice(0, 2) : s('state', 2);
  if (!STATES[state]) throw new InvoiceError('Pick Colatch’s state.');
  if (s('name').length < 3) throw new InvoiceError('Add Colatch’s legal name.');
  const sac = s('sac', 8) || SAC_DEFAULT;
  if (!/^\d{4,8}$/.test(sac)) throw new InvoiceError('The SAC code is 4 to 8 digits.');
  const p: Profile = { name: s('name', 200), gstin, address: s('address', 500), state, pan: s('pan', 10).toUpperCase() || undefined, email: s('email', 200) || undefined, sac, upi: s('upi', 80) || undefined, bank: s('bank', 400) || undefined };
  await env.DB.prepare('INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value').bind(SETTING, JSON.stringify(p)).run();
  return p;
}

/** Financial year label for a date in India time: 1 Apr 2026 – 31 Mar 2027 → "26-27". */
export function fyLabel(d = new Date()): string {
  const ist = new Date(d.getTime() + 330 * 60_000);
  const y = ist.getUTCMonth() >= 3 ? ist.getUTCFullYear() : ist.getUTCFullYear() - 1;
  return `${String(y % 100).padStart(2, '0')}-${String((y + 1) % 100).padStart(2, '0')}`;
}

export const invoiceNumber = (fy: string, n: number) => `CLT/${fy}/${String(n).padStart(4, '0')}`;

/** Lines and tax for one deal. Pure, so it is tested without a database. */
export function computeInvoice(q: { creatorFee: number; pct: number; colatch: number; gstOnCreator: number }, supplierState: string, buyerState: string, sac: string, creatorName: string) {
  const lines: Line[] = [
    { text: `Influencer marketing services: Colatch fee (${q.pct}% of the creator fee)`, sac, paise: Math.round(q.colatch * 100), taxable: true },
    { text: `Creator fee collected on behalf of ${creatorName} (pure agent, not part of Colatch’s taxable value)`, paise: Math.round(q.creatorFee * 100), taxable: false },
  ];
  if (q.gstOnCreator > 0) lines.push({ text: `GST charged by ${creatorName} on the creator fee (on the creator’s own tax invoice)`, paise: Math.round(q.gstOnCreator * 100), taxable: false });
  const taxable = lines.filter((l) => l.taxable).reduce((t, l) => t + l.paise, 0);
  const other = lines.filter((l) => !l.taxable).reduce((t, l) => t + l.paise, 0);
  const intra = supplierState === buyerState;
  const cgst = intra ? Math.round(taxable * 0.09) : 0;
  const sgst = intra ? Math.round(taxable * 0.09) : 0;
  const igst = intra ? 0 : Math.round(taxable * 0.18);
  return { lines, taxable, other, cgst, sgst, igst, intra, total: taxable + cgst + sgst + igst + other };
}

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
function two(n: number): string { return n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + ONES[n % 10] : ''); }
function three(n: number): string { const h = Math.floor(n / 100), r = n % 100; return [h ? ONES[h] + ' Hundred' : '', r ? two(r) : ''].filter(Boolean).join(' '); }
function indian(n: number): string {
  if (n === 0) return 'Zero';
  const parts: string[] = [];
  const crore = Math.floor(n / 1e7); n %= 1e7;
  const lakh = Math.floor(n / 1e5); n %= 1e5;
  const thousand = Math.floor(n / 1e3); n %= 1e3;
  if (crore) parts.push(indian(crore) + ' Crore');
  if (lakh) parts.push(two(lakh) + ' Lakh');
  if (thousand) parts.push(two(thousand) + ' Thousand');
  if (n) parts.push(three(n));
  return parts.join(' ');
}
/** "Rupees One Lakh Twelve Thousand Five Hundred and Paise Fifty Only" */
export function amountInWords(paise: number): string {
  const r = Math.floor(Math.abs(paise) / 100), p = Math.abs(paise) % 100;
  return `Rupees ${indian(r)}${p ? ` and Paise ${two(p)}` : ''} Only`;
}

export type BuyerInput = { name?: unknown; gstin?: unknown; address?: unknown; state?: unknown };

export function cleanBuyer(b: BuyerInput): Party {
  const name = String(b.name ?? '').trim().slice(0, 200);
  if (name.length < 2) throw new InvoiceError('Add the brand’s legal name for the invoice.');
  const rawG = String(b.gstin ?? '').trim();
  const gstin = rawG ? cleanGstin(rawG) : null;
  if (rawG && !gstin) throw new InvoiceError('The brand’s GSTIN is not valid. Leave it empty if the brand is not registered.');
  const state = gstin ? gstin.slice(0, 2) : String(b.state ?? '').trim().slice(0, 2);
  if (!STATES[state]) throw new InvoiceError('Pick the brand’s state (it decides CGST + SGST or IGST).');
  const address = String(b.address ?? '').trim().slice(0, 500);
  if (address.length < 5) throw new InvoiceError('Add the brand’s billing address.');
  return { name, gstin, address, state };
}

/** Issue the Colatch fee invoice for a deal. One live invoice per deal; the number comes from the counter in the same transaction. */
export async function issueDealInvoice(dealId: string, buyerIn: BuyerInput, actor: string) {
  const supplier = await getProfile();
  const gaps = profileGaps(supplier);
  if (gaps.length) throw new InvoiceError(`Add ${gaps.join(', ')} in Admin › Invoicing first.`);
  const buyer = cleanBuyer(buyerIn);
  const d: any = await env.DB.prepare('SELECT * FROM creator_deals WHERE id=?').bind(dealId).first();
  if (!d) throw new InvoiceError('That deal does not exist.');
  if (!d.fee) throw new InvoiceError('Set the creator fee before invoicing.');
  if (d.stage === 'cancelled') throw new InvoiceError('This deal is cancelled.');
  const k: any = d.campaign_id ? await env.DB.prepare('SELECT * FROM campaigns WHERE id=?').bind(d.campaign_id).first() : null;
  const c: any = await env.DB.prepare('SELECT name, handle, gstin FROM creators WHERE id=?').bind(d.creator_id).first();
  const { priceDeal } = await import('./pricing');
  const q = await priceDeal(env, d, k || {}, Boolean(c?.gstin));
  const calc = computeInvoice(q, supplier!.state, buyer.state, supplier!.sac, c?.name || (c?.handle ? '@' + c.handle : 'the creator'));
  const fy = fyLabel();
  const id = crypto.randomUUID();
  const out = await db.tx(async (t: any) => {
    const live = await t.prepare("SELECT number FROM invoices WHERE deal_id=? AND kind='fee' AND status='issued'").bind(dealId).first();
    if (live) throw new InvoiceError(`This deal already has invoice ${live.number}. Cancel it first to issue a new one.`);
    const row = await t.prepare('INSERT INTO invoice_counters (fy, next) VALUES (?, 2) ON CONFLICT (fy) DO UPDATE SET next = invoice_counters.next + 1 RETURNING next - 1 AS n').bind(fy).first();
    const number = invoiceNumber(fy, Number(row.n));
    await t.prepare(`INSERT INTO invoices (id, number, fy, kind, deal_id, campaign_id, token, supplier, buyer, place_of_supply, lines, taxable_paise, cgst_paise, sgst_paise, igst_paise, other_paise, total_paise, issued_by)
      VALUES (?,?,?,'fee',?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(id, number, fy, dealId, d.campaign_id, newToken(), JSON.stringify(supplier), JSON.stringify(buyer), buyer.state,
      JSON.stringify(calc.lines), calc.taxable, calc.cgst, calc.sgst, calc.igst, calc.other, calc.total, actor).run();
    if (k) await t.prepare('UPDATE campaigns SET bill_name=?, bill_gstin=?, bill_address=?, bill_state=? WHERE id=?').bind(buyer.name, buyer.gstin, buyer.address, buyer.state, k.id).run();
    return { id, number };
  });
  return out;
}

export async function cancelInvoice(id: string, reason: string) {
  const why = String(reason ?? '').trim();
  if (why.length < 3) throw new InvoiceError('Say why the invoice is cancelled.');
  const r = await env.DB.prepare("UPDATE invoices SET status='cancelled', cancel_reason=?, cancelled_at=now() WHERE id=? AND status='issued'").bind(why.slice(0, 300), id).run();
  if (!r.meta?.changes) throw new InvoiceError('That invoice is already cancelled.');
}

export const parse = (v: unknown) => (typeof v === 'string' ? (() => { try { return JSON.parse(v); } catch { return null; } })() : v);
