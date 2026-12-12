// GET /api/v1/deals — deal progress and results (for client dashboards, Zapier, sheets).
import { env } from "@/lib/net/env";
import { authorize, json, clampLimit } from "@/lib/net/apikeys";

export const dynamic = "force-dynamic";

export async function GET(req) {
  const a = await authorize(req);
  if (!a.ok) return json({ error: a.error }, a.status);
  const u = new URL(req.url);
  const limit = clampLimit(u.searchParams.get("limit"));
  const campaign = String(u.searchParams.get("campaign_id") || "").slice(0, 60) || null;
  const rows = (await env.DB.prepare(
    `SELECT d.id, d.campaign_id, c.handle AS creator_handle, d.brand, d.deliverable, d.stage, d.pay_status, d.fee, d.go_live_date, d.live_at, d.post_url,
       d.expected_views, d.actual_views, d.likes, d.comments, d.clicks, d.orders, d.sales_value, d.disclosure, d.tracked_at, d.updated_at
     FROM creator_deals d LEFT JOIN creators c ON c.id = d.creator_id WHERE (?::text IS NULL OR d.campaign_id = ?) ORDER BY d.updated_at DESC LIMIT ?`
  ).bind(campaign, campaign, limit).all()).results ?? [];
  return json({ data: rows, limit });
}
