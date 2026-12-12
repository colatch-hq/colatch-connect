// GET /api/v1/campaigns — campaigns with their status and counts.
import { env } from "@/lib/net/env";
import { authorize, json, clampLimit } from "@/lib/net/apikeys";

export const dynamic = "force-dynamic";

export async function GET(req) {
  const a = await authorize(req);
  if (!a.ok) return json({ error: a.error }, a.status);
  const u = new URL(req.url);
  const limit = clampLimit(u.searchParams.get("limit"));
  const status = String(u.searchParams.get("status") || "").replace(/[^a-z_]/g, "") || null;
  const rows = (await env.DB.prepare(
    `SELECT k.id, k.slug, k.title, k.brand, k.status, k.city, k.niche, k.languages, k.created_at,
       (SELECT COUNT(*) FROM campaign_applications x WHERE x.campaign_id = k.id) AS applications,
       (SELECT COUNT(*) FROM creator_deals d WHERE d.campaign_id = k.id) AS deals
     FROM campaigns k WHERE (?::text IS NULL OR k.status = ?) ORDER BY k.created_at DESC LIMIT ?`
  ).bind(status, status, limit).all()).results ?? [];
  return json({ data: rows, limit });
}
