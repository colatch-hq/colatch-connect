// Asking the brand to pay.
//
//   UPI QR (works now): a upi:// link with Colatch's UPI ID and the exact amount, shown as a QR code. Money goes
//     straight to Colatch's bank; finance still records the UTR when it lands, as today.
//   Razorpay payment link (once RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET and RAZORPAY_WEBHOOK_SECRET are set): card,
//     UPI or netbanking. When Razorpay confirms the payment, the brand payment is recorded through the same deal
//     state machine as a manual entry, with Razorpay's payment id as the reference.
import { env } from './env';
import { transition } from './dealflow';
import { safeEqual } from './shopify';

export function razorpayReady(): boolean {
  const e: any = env;
  return String(e.RAZORPAY_KEY_ID || '').startsWith('rzp_') && String(e.RAZORPAY_KEY_SECRET || '').length > 10 && String(e.RAZORPAY_WEBHOOK_SECRET || '').length > 8;
}

/** upi://pay link per the NPCI deep-link spec. Amount in rupees with 2 decimals. */
export function upiLink(vpa: string, payee: string, paise: number, note: string): string | null {
  if (!/^[\w.-]{2,64}@[a-zA-Z][\w.-]{1,40}$/.test(vpa) || !(paise > 0)) return null;
  const p = new URLSearchParams({ pa: vpa, pn: payee.slice(0, 50), am: (paise / 100).toFixed(2), cu: 'INR', tn: note.replace(/[^\w .,/-]/g, '').slice(0, 50) });
  return `upi://pay?${p.toString().replace(/\+/g, '%20')}`;
}

export async function openRequest(dealId: string) {
  return (await env.DB.prepare("SELECT * FROM payment_requests WHERE deal_id=? AND status='open' ORDER BY created_at DESC LIMIT 1").bind(dealId).first().catch(() => null)) as any;
}

export async function createRazorpayLink(dealId: string, paise: number, brand: { name?: string | null; email?: string | null }, description: string, actor: string) {
  if (!razorpayReady()) throw new Error('Not connected: add RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET and RAZORPAY_WEBHOOK_SECRET in Vercel.');
  if (!(paise >= 100)) throw new Error('Set the creator fee first.');
  const e: any = env;
  const auth = 'Basic ' + btoa(`${e.RAZORPAY_KEY_ID}:${e.RAZORPAY_KEY_SECRET}`);
  const existing = await openRequest(dealId);
  if (existing?.provider === 'razorpay') {
    if (Number(existing.amount_paise) === paise) return existing;
    // The price changed: cancel the old link at Razorpay first, so the brand can't pay the wrong amount.
    const c = await fetch(`https://api.razorpay.com/v1/payment_links/${encodeURIComponent(existing.link_id)}/cancel`, { method: 'POST', signal: AbortSignal.timeout(10000), headers: { authorization: auth } });
    if (!c.ok) {
      const j: any = await c.json().catch(() => ({}));
      if (!/paid/i.test(String(j?.error?.description || ''))) throw new Error(`Razorpay: couldn't cancel the old link (${j?.error?.description || c.status}). Try again.`);
      throw new Error('Razorpay: the old link was already paid. Wait for it to record, then check the amounts.');
    }
    await env.DB.prepare("UPDATE payment_requests SET status='cancelled' WHERE id=? AND status='open'").bind(existing.id).run();
  }
  const body: any = { amount: paise, currency: 'INR', accept_partial: false, reference_id: `deal_${dealId}`.slice(0, 40), description: description.slice(0, 2048), notes: { deal_id: dealId }, reminder_enable: true };
  if (brand.email) { body.customer = { name: (brand.name || '').slice(0, 100) || undefined, email: brand.email }; body.notify = { email: true, sms: false }; }
  const r = await fetch('https://api.razorpay.com/v1/payment_links', {
    method: 'POST', signal: AbortSignal.timeout(10000),
    headers: { 'content-type': 'application/json', authorization: 'Basic ' + btoa(`${e.RAZORPAY_KEY_ID}:${e.RAZORPAY_KEY_SECRET}`) },
    body: JSON.stringify(body),
  });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok || !j.id) throw new Error(`Razorpay: ${j?.error?.description || `error ${r.status}`}`);
  const id = crypto.randomUUID();
  await env.DB.prepare('INSERT INTO payment_requests (id, deal_id, provider, amount_paise, link_id, url, created_by) VALUES (?,?,?,?,?,?,?)').bind(id, dealId, 'razorpay', paise, j.id, j.short_url, actor).run();
  return { id, provider: 'razorpay', url: j.short_url, link_id: j.id, amount_paise: paise };
}

export async function hmacHex(secret: string, body: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body)))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Razorpay webhook. Only payment_link.paid moves anything; everything else is acknowledged and ignored. */
export async function handleRazorpay(raw: string, sig: string | null): Promise<{ status: number; note: string }> {
  const secret = String((env as any).RAZORPAY_WEBHOOK_SECRET || '');
  if (!secret) return { status: 503, note: 'not connected' };
  if (!sig || !safeEqual(await hmacHex(secret, raw), sig.trim())) return { status: 401, note: 'bad signature' };
  let ev: any;
  try { ev = JSON.parse(raw); } catch { return { status: 400, note: 'bad json' }; }
  if (ev?.event !== 'payment_link.paid') return { status: 200, note: 'ignored' };
  const link = ev.payload?.payment_link?.entity;
  const pay = ev.payload?.payment?.entity;
  const req: any = await env.DB.prepare("SELECT * FROM payment_requests WHERE provider='razorpay' AND link_id=?").bind(String(link?.id || '')).first();
  if (!req) return { status: 200, note: 'unknown link' };
  if (req.status === 'paid') return { status: 200, note: 'already recorded' };
  const paise = Number(pay?.amount ?? link?.amount_paid ?? 0);
  const ref = String(pay?.id || link?.id);
  try {
    await transition(req.deal_id, 'record_funding', { kind: 'team', id: 'razorpay-webhook', role: 'finance' }, { amount: (paise / 100).toFixed(2), reference: ref, method: 'razorpay' });
  } catch (e) {
    // Already funded by hand, or the deal was cancelled: keep the payment on the request so finance sees it.
    await env.DB.prepare("UPDATE payment_requests SET status='paid', paid_ref=?, paid_at=now() WHERE id=?").bind(`${ref} (not applied: ${e instanceof Error ? e.message : 'error'})`.slice(0, 300), req.id).run();
    return { status: 200, note: 'paid but not applied' };
  }
  await env.DB.prepare("UPDATE payment_requests SET status='paid', paid_ref=?, paid_at=now() WHERE id=?").bind(ref, req.id).run();
  return { status: 200, note: 'recorded' };
}
