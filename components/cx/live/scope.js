// Shared, role-scoped data for the pages that used to say "Not live yet". Everything here reads existing tables:
// the team sees every deal, a brand sees deals on its own campaigns (campaigns.brand_account_id), a creator sees
// their own deals (creator_deals.creator_id). Every query is read-only and fails soft to an empty list.
import { env } from "@/lib/net/env";
import { parseWhen } from "@/lib/net/dashboard";

/** who: { role: "team"|"brand"|"creator", id } */
export function scopeSql(who) {
  if (who.role === "brand") return { where: "c.brand_account_id = ?", bind: [who.id] };
  if (who.role === "creator") return { where: "d.creator_id = ?", bind: [who.id] };
  return { where: "1 = 1", bind: [] };
}

export async function rows(sql, ...bind) {
  return (await env.DB.prepare(sql).bind(...bind).all().catch(() => null))?.results ?? [];
}
export async function one(sql, ...bind) {
  return (await env.DB.prepare(sql).bind(...bind).first().catch(() => null)) ?? null;
}

const DEAL_COLS = `d.id, d.creator_id, d.campaign_id, d.deliverable, d.stage, d.fee, d.expected_views, d.actual_views, d.post_url,
  d.go_live_date, d.live_at, d.pay_status, d.paid_at, d.draft_url, d.draft_status, d.draft_submitted_at, d.auto_approve_at,
  d.clicks, d.orders, d.likes, d.comments, d.sales_value, d.market_rate, d.tds_amount, d.utr, d.created_at, d.updated_at,
  COALESCE(d.brand, c.client_company, c.brand) AS brand, c.title AS camp, c.share_token, c.deadline, c.shoot_date, c.niche AS camp_niche,
  c.brand_account_id, cr.name, cr.handle, cr.profile_pic, cr.niche, cr.followers, cr.tier, cr.city`;

/** Every deal the viewer may see, newest first, with campaign and creator fields joined. */
export async function scopedDeals(who, extra = "", ...bind) {
  const s = scopeSql(who);
  return rows(
    `SELECT ${DEAL_COLS} FROM creator_deals d JOIN campaigns c ON c.id = d.campaign_id LEFT JOIN creators cr ON cr.id = d.creator_id
     WHERE ${s.where} ${extra} ORDER BY d.updated_at DESC NULLS LAST, d.created_at DESC LIMIT 1000`,
    ...s.bind, ...bind
  );
}

/** Where each role opens a deal. A brand works a deal on its campaign's shortlist page. */
export function dealHref(role, d) {
  if (role === "team") return `/team/deals/${d.id}`;
  if (role === "creator") return `/creator/deals/${d.id}`;
  return d.share_token ? `/shortlist/${d.share_token}#deal-${d.id}` : "/brand?view=campaigns";
}

export const nameOf = (d) => d.name || (d.handle ? "@" + d.handle : "Creator");
export const when = (v) => parseWhen(v)?.t ?? null;
export const num = (v) => Number(v) || 0;
export const LIVE_STAGES = ["live", "paid"];
export const STAGE = { shortlisted: "Shortlisted", negotiating: "Negotiating", confirmed: "Confirmed", live: "Live", paid: "Paid", cancelled: "Cancelled" };
export const PAY = { unfunded: "Not funded", funded: "Funded, held", released: "Approved", paid: "Paid", refunded: "Refunded" };
export const PAY_TONE = { unfunded: "out", funded: "gold", released: "soft", paid: "done", refunded: "bad" };
export const DRAFT = { none: "Not sent", submitted: "Waiting review", changes: "Changes asked", approved: "Approved" };
export const DRAFT_TONE = { none: "out", submitted: "gold", changes: "bad", approved: "done" };
