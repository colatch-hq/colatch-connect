// Read-only data helpers shared by the v29 home screens. Every query fails soft to an empty list,
// so a missing table or a slow query hides one card instead of breaking the page.

const first = (d) => String(d.cname || d.chandle || "Creator").trim().split(/\s+/)[0];
const brandOf = (d) => d.brand || "The brand";

// One plain sentence per deal event; kinds not listed here are left out of the feed.
const PHRASE = {
  draft: (d) => [`${first(d)} sent a draft to ${brandOf(d)}`, "draft"],
  approved: (d) => [`${brandOf(d)} approved ${first(d)}'s draft`, "approved"],
  changes: (d) => [`${brandOf(d)} asked ${first(d)} for changes`, "changes"],
  live: (d) => [`${first(d)}'s post went live for ${brandOf(d)}`, "live"],
  live_link: (d) => [`${first(d)}'s post went live for ${brandOf(d)}`, "live"],
  funded: (d) => [`${brandOf(d)} paid for ${first(d)}'s deal`, "money"],
  paid: (d, inr) => [`Payout${d.fee ? ` of ${inr(Number(d.fee))}` : ""} released to ${first(d)}`, "money"],
  sow: (d) => [`${first(d)} accepted the terms with ${brandOf(d)}`, "new"],
  signoff: (d) => [`${brandOf(d)} signed off ${first(d)}'s results`, "approved"],
};

/**
 * Latest deal events as feed rows: { t, text, sub, kind, href }.
 * scope: { creatorId } | { campaignIds } | {} (everything, team only). hrefFor(dealRow) builds the link.
 */
export async function recentActivity(env, { scope = {}, limit = 6, inr = String, hrefFor = () => null } = {}) {
  const where = [];
  const bind = [];
  if (scope.creatorId) { where.push("d.creator_id = ?"); bind.push(scope.creatorId); }
  if (scope.campaignIds) {
    if (!scope.campaignIds.length) return [];
    where.push(`d.campaign_id IN (${scope.campaignIds.map(() => "?").join(",")})`); bind.push(...scope.campaignIds);
  }
  const kinds = Object.keys(PHRASE);
  const sql = `SELECT e.kind, e.created_at::text AS at, d.id AS deal_id, d.brand, d.fee, d.campaign_id, c.name AS cname, c.handle AS chandle, k.title AS ktitle
    FROM deal_events e JOIN creator_deals d ON d.id = e.deal_id LEFT JOIN creators c ON c.id = d.creator_id LEFT JOIN campaigns k ON k.id = d.campaign_id
    WHERE e.kind IN (${kinds.map(() => "?").join(",")}) ${where.length ? "AND " + where.join(" AND ") : ""}
    ORDER BY e.created_at DESC LIMIT ${Math.min(50, Math.max(1, limit * 2))}`;
  const rows = (await env.DB.prepare(sql).bind(...kinds, ...bind).all().catch(() => ({ results: [] }))).results ?? [];
  const out = [];
  const seen = new Set();
  for (const r of rows) {
    const [text, kind] = PHRASE[r.kind](r, inr);
    const k = `${r.deal_id}|${kind}`; // the same step twice on one deal (live + live_link) shows once
    if (seen.has(k)) continue;
    seen.add(k);
    const t = Date.parse(String(r.at).replace(" ", "T").replace(/([+-]\d\d)$/, "$1:00"));
    out.push({ t, text, kind, sub: [Number.isFinite(t) ? dayLabel(t) : null, r.ktitle].filter(Boolean).join(" · "), href: hrefFor(r) });
    if (out.length >= limit) break;
  }
  return out;
}

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "18 Nov 2026" in Indian time. */
export function dayLabel(t) {
  const d = new Date(Number(t) + 5.5 * 36e5);
  return `${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
/** "18 Nov" in Indian time. */
export function shortLabel(t) {
  const d = new Date(Number(t) + 5.5 * 36e5);
  return `${d.getUTCDate()} ${MON[d.getUTCMonth()]}`;
}
export const monthName = (t) => MON[new Date(Number(t) + 5.5 * 36e5).getUTCMonth()];
