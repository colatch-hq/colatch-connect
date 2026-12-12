// Sales attribution from a brand's Shopify store.
//
// The brand adds a webhook in Shopify (Settings › Notifications › Webhooks, event "Order creation", JSON) pointing
// at /api/net/shop/<campaign id>. Shopify shows "Your webhooks will be signed with …"; the team pastes that
// signing secret on the campaign. Every order whose discount code (or landing-page utm_content) matches a deal's
// track code adds one order and its value to that deal. Each Shopify order counts once, even if Shopify retries.
import { env } from './env';
import { sealText, openText } from './aikey';

export async function saveShopSecret(campaignId: string, secret: string, domain: string) {
  const s = String(secret ?? '').trim();
  if (s.length < 16 || s.length > 200) throw new Error('Paste the signing secret Shopify shows under the webhooks list.');
  const d = String(domain ?? '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  if (d && !/^[a-z0-9-]+\.myshopify\.com$/.test(d) && !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(d)) throw new Error('The store address looks wrong (for example brand.myshopify.com).');
  await env.DB.prepare('UPDATE campaigns SET shop_secret=?, shop_domain=? WHERE id=?').bind(JSON.stringify(await sealText(s)), d || null, campaignId).run();
}

export async function clearShop(campaignId: string) {
  await env.DB.prepare('UPDATE campaigns SET shop_secret=NULL, shop_domain=NULL WHERE id=?').bind(campaignId).run();
}

function b64(buf: ArrayBuffer) { return btoa(String.fromCharCode(...new Uint8Array(buf))); }

export async function hmacBase64(secret: string, body: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body)));
}

export function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let x = 0;
  for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return x === 0;
}

/** Track codes an order points at: its discount codes, then utm_content on the landing page. Upper-case, A-Z0-9. */
export function codesOf(order: any): string[] {
  const out = new Set<string>();
  for (const dc of Array.isArray(order?.discount_codes) ? order.discount_codes : []) {
    const c = String(dc?.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (c) out.add(c);
  }
  try {
    const land = String(order?.landing_site || '');
    if (land) { const u = new URL(land, 'https://x.invalid'); const c = (u.searchParams.get('utm_content') || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); if (c) out.add(c); }
  } catch { /* ignore */ }
  return [...out].slice(0, 10);
}

/** Handle one verified webhook. Returns what happened, for the response body and the logs. */
export async function handleOrder(campaignId: string, rawBody: string, hmacHeader: string | null): Promise<{ status: number; note: string }> {
  const k: any = await env.DB.prepare('SELECT id, shop_secret FROM campaigns WHERE id=?').bind(campaignId).first().catch(() => null);
  if (!k?.shop_secret) return { status: 404, note: 'not set up' };
  let secret = '';
  try { secret = await openText(JSON.parse(k.shop_secret)); } catch { return { status: 500, note: 'secret unreadable' }; }
  if (!hmacHeader || !safeEqual(await hmacBase64(secret, rawBody), hmacHeader.trim())) return { status: 401, note: 'bad signature' };
  let order: any;
  try { order = JSON.parse(rawBody); } catch { return { status: 400, note: 'bad json' }; }
  const orderId = String(order?.id ?? '');
  if (!orderId) return { status: 200, note: 'no order id' };
  const codes = codesOf(order);
  if (!codes.length) return { status: 200, note: 'no creator code' };
  const deal: any = await env.DB.prepare(`SELECT id FROM creator_deals WHERE campaign_id=? AND track_code IN (${codes.map(() => '?').join(',')}) LIMIT 1`).bind(campaignId, ...codes).first();
  if (!deal) return { status: 200, note: 'code not on this campaign' };
  const paise = Math.round(Number(order.current_total_price ?? order.total_price ?? 0) * 100) || 0;
  const r = await env.DB.prepare('INSERT INTO attributed_orders (source, order_id, deal_id, campaign_id, code, amount_paise, currency) VALUES (?,?,?,?,?,?,?) ON CONFLICT DO NOTHING')
    .bind('shopify', orderId, deal.id, campaignId, codes[0], paise, String(order.currency || 'INR').slice(0, 3)).run();
  if (!r.meta?.changes) return { status: 200, note: 'already counted' };
  await env.DB.prepare('UPDATE creator_deals SET orders = COALESCE(orders,0) + 1, sales_value = COALESCE(sales_value,0) + ? WHERE id=?').bind(Math.round(paise / 100), deal.id).run();
  return { status: 200, note: 'counted' };
}
