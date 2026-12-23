// CSV of the creators this person may see, with the same filters as the page. Every download is logged.
import { NextResponse } from "next/server";
import { parse } from "@/lib/net/fit";
import { currentTeam } from "@/lib/net/creatorAuth";
import { can, audit } from "@/lib/net/security";
import { getCampaign, listCreators, scopeFor, stageLabel, stepName, approverName, profileLink } from "@/lib/net/mass";

export const dynamic = "force-dynamic";
// Quote every cell and neutralise spreadsheet formulas (=, +, -, @ at the start).
const cell = (v) => { let s = v == null ? "" : String(v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
const iso = (t) => (t ? new Date(t).toISOString().slice(0, 16).replace("T", " ") : "");

export async function GET(req, { params }) {
  const me = await currentTeam().catch(() => null);
  if (!me) return NextResponse.redirect(new URL("/team/login", req.url), 303);
  if (!can(me.role, "shortlist") && !can(me.role, "finance")) return new NextResponse("Your role can't export creators.", { status: 403 });
  const k = await getCampaign(params.id);
  if (!k) return new NextResponse("Not found", { status: 404 });
  const u = new URL(req.url).searchParams;
  const { rows } = await listCreators(k.id, scopeFor(me), { stage: u.get("stage") || "", vendor: u.get("vendor") || "", q: u.get("q") || "", fit: u.get("fit") || "", size: 20000 });
  const qs = parse(k.questions, []);
  const head = ["Creator ID", "Name", "Mobile", "Email", "Platform", "Profile", "Followers", "Topic", "City", "State", "Language", "Followers mostly in", "Reach by", "Vendor", "Stage", "Reason", `${stepName(k)}: reference`, "Draft", `${approverName(k)} approval`, "Live post", "Views", "Likes", "Comments", "Ad label", "Measured (UTC)", "Payout (Rs)", "Payout reference", "Registered (UTC)", "Completed (UTC)", "Fit", "Doesn't match", ...qs.map((q) => q.label)];
  const lines = [head.map(cell).join(",")].concat(rows.map((m) => [m.ref, m.name, m.phone, m.email, m.platform, profileLink(m.platform, m.handle), m.followers, m.category, m.city, m.state, m.language, m.audience_place, m.contact_by, `${m.vendor_code} ${m.vendor_name}`, stageLabel(m.stage, k), m.reject_reason || m.drop_reason, m.policy_ref, m.draft_url, m.insurer_ref, m.live_url, m.views, m.likes, m.comments, { ok: "Found", missing: "Not found" }[m.disclosure] || "", iso(m.found_at), (Number(k.payout_paise) / 100).toFixed(0), m.paid_ref, iso(m.created_at), iso(m.completed_at), { yes: "Fits", check: "Check", no: "Doesn't fit" }[m.fit] || "", m.misses, ...qs.map((q) => parse(m.answers, {})[q.id])].map(cell).join(",")));
  await audit({ kind: "team", id: me.id }, "mass.export", "mass_campaign", k.id, { rows: rows.length, stage: u.get("stage") || null });
  return new NextResponse("\uFEFF" + lines.join("\r\n"), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="colatch-creators-${new Date().toISOString().slice(0, 10)}.csv"`, "Cache-Control": "no-store" } });
}
