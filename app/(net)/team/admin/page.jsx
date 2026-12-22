// Admin hub, Settings tab: the platform's rules and the admin pages that already exist, in one place.
import TeamShell from "../../_ui/TeamShell";
import { requireTeam } from "../_guard";
import { env } from "@/lib/net/env";
import { feePct } from "@/lib/net/deal";
import { PageHead, Card, Pill } from "@/components/cx/parts";

export const metadata = { title: "Admin", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const ROLE_HELP = [
  ["Owner", "Everything, including team members and money"],
  ["Admin", "Runs campaigns, creators and deals; manages members"],
  ["Finance", "Records payments and payouts; exports the ledger"],
  ["Shortlister", "Builds shortlists and reviews applicants"],
  ["Viewer", "Sees everything, changes nothing"],
];

export default async function Page() {
  const me = await requireTeam();
  const members = Number((await env.DB.prepare("SELECT COUNT(*) n FROM team_users WHERE disabled_at IS NULL").first().catch(() => null))?.n ?? 0);
  const pct = Number(feePct(env));
  const links = [
    ["/team/members", "Team members", `${members} active ${members === 1 ? "login" : "logins"}`],
    ["/team/admin/ai", "AI key (ChatGPT)", "The AI key for creator search and briefs (owners and admins)"],
    ["/team/integrations", "Integrations", "Connections, API keys and webhooks"],
    ["/team/admin/invoicing", "Invoicing", "Colatch's GSTIN, address and UPI on tax invoices"],
    ["/team/invoices", "Invoices", "Every GST tax invoice issued"],
    ["/team/notifications", "Notifications", "Every email the platform sent"],
    ["/team/audit", "Audit log", "Every decision, who made it and when"],
    ["/team/system", "System health", "Scheduled jobs, database and outbox"],
    ["/team/referrals", "Affiliate program", "Referral codes and rewards"],
    ["/team/settings", "My settings", "Your password and sessions"],
  ];
  return (
    <TeamShell active="admin" email={me.email} role={me.role}>
      <PageHead eyebrow="Admin" title="Platform rules <b>and rates</b>." sub="Commission rates live here, not in code. Signed deals keep the rates they were signed at." />
      <div className="cx-grid">
        <div className="cx-stack">
          <Card title="Commission rates">
            <div className="cx-list">
              <div className="cx-li"><div className="cx-grow"><b>Colatch fee, default</b><small>Charged to the brand on each creator fee. Set by the COLATCH_FEE_PCT setting (15% if unset).</small></div><span className="cx-amt">{Number.isFinite(pct) ? `${pct}%` : "—"}</span></div>
              <div className="cx-li"><div className="cx-grow"><b>Per-deal rules</b><small>Loyalty, repeat and rush rates are still in code. Moving them here is the next Money Flow step.</small></div><span className="cx-end"><Pill tone="out">Not live yet</Pill></span></div>
            </div>
          </Card>
          <Card title="Who can do what">
            <div className="cx-list">{ROLE_HELP.map(([r, d]) => <div key={r} className="cx-li"><div className="cx-grow"><b>{r}</b><small>{d}</small></div></div>)}</div>
          </Card>
          <Card title="Countries and currencies">
            <div className="cx-list">
              <div className="cx-li"><div className="cx-grow"><b>India · INR</b><small>GST 18% on Colatch fees, TDS on creator payouts</small></div><span className="cx-end"><Pill tone="done">Live</Pill></span></div>
              <div className="cx-li"><div className="cx-grow"><b>Other countries</b><small>The Money Flow engine handles 29 currencies; the app itself is INR-only for now.</small></div><span className="cx-end"><Pill tone="out">Not live yet</Pill></span></div>
            </div>
          </Card>
        </div>
        <div className="cx-stack">
          <Card title="Admin pages">
            <div className="cx-list">{links.map(([href, t, d]) => <a key={href} className="cx-li" href={href}><div className="cx-grow"><b>{t}</b><small>{d}</small></div><span className="cx-end" aria-hidden="true">›</span></a>)}</div>
          </Card>
          <Card title="Relationship managers">
            <p className="cx-small cx-muted" style={{ margin: 0 }}>The RM role and workspace come after Team, Brand and Creator, once previews have their own database.</p>
          </Card>
        </div>
      </div>
    </TeamShell>
  );
}
