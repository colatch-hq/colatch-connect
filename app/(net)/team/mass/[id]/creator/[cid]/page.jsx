import { notFound, redirect } from "next/navigation";
import TeamShell from "../../../../../_ui/TeamShell";
import { flashUrl } from "../../../../../_ui/flash";
import { PageHeader, Card, Section, DataTable, Grid } from "@/components/ui";
import { MassStyle, StagePill, when } from "@/components/mass/parts";
import { CopyLink } from "@/components/mass/Client";
import { getCampaign, getCreator, eventsFor, scopeFor, profileLink } from "@/lib/net/mass";
import { can } from "@/lib/net/security";
import { env } from "@/lib/net/env";
import { requireTeam } from "../../../../_guard";

export const metadata = { title: "Creator", robots: { index: false, follow: false } };
const SAID = { registered: "Registered", send: "Profile checked, sent to client", reject: "Rejected by Colatch", approve: "Approved by client", decline: "Rejected by client", policy_applied: "Policy applied for", policy_issued: "Policy issued", policy_failed: "Policy not issued", draft_sent: "Draft sent", draft_ok: "Draft approved", draft_changes: "Changes asked for", live_sent: "Live link sent", live_ok: "Live post checked", live_bad: "Live link sent back", completed: "Completed", paid: "Paid", drop: "Dropped out" };

export default async function Page({ params }) {
  const me = await requireTeam();
  if (!can(me.role, "shortlist") && !can(me.role, "finance")) redirect(flashUrl("/team/mass", "err", "Your role can't open campaign records."));
  const k = await getCampaign(params.id);
  const m = k && (await getCreator(k.id, params.cid, scopeFor(me)));
  if (!m) notFound();
  const ev = await eventsFor(m.id);
  const names = Object.fromEntries((await env.DB.prepare("SELECT id, name, email FROM team_users").all()).results.map((t) => [t.id, t.name || t.email]));
  const facts = [["Mobile", m.phone], ["Email", m.email], ["Followers", m.followers?.toLocaleString("en-IN")], ["Topic", m.category], ["City", [m.city, m.state].filter(Boolean).join(", ")], ["Language", m.language], ["Vendor", `${m.vendor_code} ${m.vendor_name}`], ["Consent given", when(m.consent_at)], ["Policy reference", m.policy_ref], ["Payout reference", m.paid_ref], ["Reason", m.reject_reason || m.drop_reason]].filter(([, v]) => v);
  return (
    <TeamShell active="mass" email={me.email} role={me.role} crumbs={[{ href: "/team/mass", label: "Mass campaigns" }, { href: `/team/mass/${k.id}?tab=creators`, label: k.title }, { label: m.ref }]}>
      <MassStyle />
      <PageHeader title={m.name} sub={m.ref} actions={<StagePill stage={m.stage} />} />
      <Grid cols={2}>
        <Card><dl style={{ margin: 0, display: "grid", gap: 12 }}>{facts.map(([l, v]) => <div key={l}><dt className="hint">{l}</dt><dd style={{ margin: 0, overflowWrap: "anywhere" }}>{v}</dd></div>)}</dl></Card>
        <Card><span className="mc-links">
          <a className="btn sm" href={profileLink(m.platform, m.handle)} target="_blank" rel="noopener noreferrer nofollow">Profile ↗</a>
          {m.draft_url && <a className="btn sm" href={m.draft_url} target="_blank" rel="noopener noreferrer nofollow">Draft ↗</a>}
          {m.live_url && <a className="btn sm" href={m.live_url} target="_blank" rel="noopener noreferrer nofollow">Live post ↗</a>}
          <CopyLink path={`/mc/me/${m.token}`} label="Copy creator's page" /></span></Card>
      </Grid>
      <Section title="History"><DataTable caption="History" rows={ev} columns={[
        { key: "action", label: "What happened", render: (e) => SAID[e.action] || e.action },
        { key: "who", label: "By", render: (e) => (e.actor_kind === "team" ? names[e.actor_id] || "Colatch team" : e.actor_kind === "client" ? "Client" : "Creator") },
        { key: "note", label: "Note" }, { key: "at", label: "When", primary: true, render: (e) => when(e.at) }]} /></Section>
    </TeamShell>
  );
}
