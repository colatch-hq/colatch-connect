// GET /api/v1/creators — read-only creator list for integrations. Never returns contact, UPI, PAN or address data.
import { env } from "@/lib/net/env";
import { authorize, json, clampLimit } from "@/lib/net/apikeys";

export const dynamic = "force-dynamic";

export async function GET(req) {
  const a = await authorize(req);
  if (!a.ok) return json({ error: a.error }, a.status);
  const u = new URL(req.url);
  const like = (k) => { const v = String(u.searchParams.get(k) || "").trim().slice(0, 60); return v ? `%${v.replace(/[%_\\]/g, (m) => "\\" + m)}%` : null; };
  const limit = clampLimit(u.searchParams.get("limit"));
  const offset = Math.max(0, Math.min(100000, Math.floor(Number(u.searchParams.get("offset")) || 0)));
  const min = Number(u.searchParams.get("min_followers")) || 0;
  const rows = (await env.DB.prepare(
    `SELECT id, handle, name, niche, city, language, gender, followers, engagement_rate, tier, verified, owner_verified, youtube_handle, youtube_subscribers, audience, audience_source, updated_at
     FROM creators WHERE status <> 'blacklisted'
       AND (?::text IS NULL OR niche ILIKE ?) AND (?::text IS NULL OR city ILIKE ?) AND (?::text IS NULL OR language ILIKE ?) AND COALESCE(followers,0) >= ?
     ORDER BY followers DESC NULLS LAST LIMIT ? OFFSET ?`
  ).bind(like("niche"), like("niche"), like("city"), like("city"), like("language"), like("language"), min, limit, offset).all()).results ?? [];
  return json({ data: rows, limit, offset });
}
