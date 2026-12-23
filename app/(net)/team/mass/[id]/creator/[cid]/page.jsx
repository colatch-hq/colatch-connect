import { notFound, redirect } from "next/navigation";
import TeamShell from "../../../../../_ui/TeamShell";
import Flash, { flashUrl } from "../../../../../_ui/flash";
import { PageHeader, Card, Section, DataTable, Grid } from "@/components/ui";
import { MassStyle, StagePill, when } from "@/components/mass/parts";
import { CopyLink } from "@/components/mass/Client";
import { getCampaign, getCreator, eventsFor, scopeFor, profileLink, whatsappLink, fixContact, eraseCreator, MassError } from "@/lib/net/mass";
import { sendSoon } from "@/lib/net/massSend";
import { can, audit } from "@/lib/net/security";
import { env } from "@/lib/net/env";
import { parse } from "@/lib/net/fit";
import { actionLabel, approverName, stepName } from "@/lib/net/mass";
import { headers } from "next/headers";
import { requireTeam } from "../../../../_guard";

export const metadata = { title: "Creator", robots: { index: false, follow: false } };
const SAID = { network_joined: "Joined the Colatch creator network", network_left: "Left the Colatch creator network", registered: "Registered", send: "Profile checked, sent to client", reject: "Rejected by Colatch", approve: "Approved by client", decline: "Rejected by client", draft_sent: "Draft sent", draft_ok: "Draft approved", draft_changes: "Changes asked for",  live_sent: "Live link sent", live_ok: "Live post checked", live_bad: "Live link sent back", completed: "Completed", paid: "Paid", drop: "Dropped out", undo_reject: "Our rejection undone", undo_client: "Sent back to the client", undo_drop: "Brought back", reel_down: "Reel removed, asked again", issue: "Problem after payment", payout_was: "Returned payout, bank reference", payout_back: "Payout returned by the bank", link_sent: "Private link sent again", left: "Left the campaign", erased: "Personal details deleted" };

async function change(fd) {
  "use server";
  const id = String(fd.get("id") ?? ""), cid = String(fd.get("cid") ?? ""), erase = fd.get("what") === "erase";
  const here = `/team/mass/${encodeURIComponent(id)}/creator/${encodeURIComponent(cid)}`;
  const me = await requireTeam(erase ? "team" : "shortlist", here);
  try { if (erase) { if (fd.get("sure") !== "on") throw new MassError("Tick the box to confirm."); await eraseCreator(id, cid, me); } else await fixContact(id, cid, Object.fromEntries(fd), me); }
  catch (e) { if (!(e instanceof MassError)) throw e; redirect(flashUrl(here, "err", e.message)); }
  await audit({ kind: "team", id: me.id }, erase ? "mass.erased" : "mass.contact_fixed", "mass_creator", cid);
  sendSoon();
  redirect(flashUrl(here, "ok", erase ? "Personal details deleted." : "Saved. Their private link is on its way by email."));
}

export default async function Page({ params, searchParams }) {
  const me = await requireTeam();
  if (!can(me.role, "shortlist") && !can(me.role, "finance")) redirect(flashUrl("/team/mass", "err", "Your role can't open campaign records."));
  const k = await getCampaign(params.id);
  const m = k && (await getCreator(k.id, params.cid, scopeFor(me)));
  if (!m) notFound();
  const ev = await eventsFor(m.id);
  const names = Object.fromEntries((await env.DB.prepare("SELECT id, name, email FROM team_users").all()).results.map((t) => [t.id, t.name || t.email]));
  const facts = [["Mobile", m.phone], ["Email", m.email], ["Followers", m.followers?.toLocaleString("en-IN")], ["Topic", m.category], ["City", [m.city, m.state].filter(Boolean).join(", ")], ["Language", m.language], ["Followers mostly in", m.audience_place], ["Best way to reach", m.contact_by], [`${approverName(k)}'s approval`, m.insurer_ref], ...parse(k.questions, []).map((q) => [q.label, parse(m.answers, {})[q.id]]), ["Doesn't match yet", m.misses], ["Vendor", `${m.vendor_code} ${m.vendor_name}`], ["Consent given", when(m.consent_at)], [`${stepName(k)}: reference`, m.policy_ref], ["Payout reference", m.paid_ref], ["Reason", m.reject_reason || m.drop_reason], ["Problem after payment", m.issue]].filter(([, v]) => v);
  return (
    <TeamShell active="mass" email={me.email} role={me.role} crumbs={[{ href: "/team/mass", label: "Mass campaigns" }, { href: `/team/mass/${k.id}?tab=creators`, label: k.title }, { label: m.ref }]}>
      <MassStyle />
      <PageHeader title={m.name} sub={m.ref} actions={<StagePill stage={m.stage} k={m} />} />
      <Flash sp={searchParams} />
      <Grid cols={2}>
        <Card><dl style={{ margin: 0, display: "grid", gap: 12 }}>{facts.map(([l, v]) => <div key={l}><dt className="hint">{l}</dt><dd style={{ margin: 0, overflowWrap: "anywhere" }}>{v}</dd></div>)}</dl></Card>
        <Card><span className="mc-links">
          <a className="btn sm" href={profileLink(m.platform, m.handle)} target="_blank" rel="noopener noreferrer nofollow">Profile ↗</a>
          {m.draft_url && <a className="btn sm" href={m.draft_url} target="_blank" rel="noopener noreferrer nofollow">Draft ↗</a>}
          {m.live_url && <a className="btn sm" href={m.live_url} target="_blank" rel="noopener noreferrer nofollow">Live post ↗</a>}
          {whatsappLink(m, k.title, "x") && <a className="btn sm" href={whatsappLink(m, k.title, `https://${headers().get("host")}`)} target="_blank" rel="noopener noreferrer">WhatsApp ↗</a>}
          {m.creator_id && <a className="btn sm" href={`/team/creators/${m.creator_id}`}>Connect profile</a>}
          <CopyLink path={`/mc/me/${m.token}`} label="Copy creator's page" /></span></Card>
      </Grid>
      {!String(m.phone).startsWith("deleted-") && <Grid cols={2}>
        {can(me.role, "shortlist") && <Card><details><summary>Correct contact details or send the link again</summary><form action={change} className="mc-form" style={{ marginTop: 12 }}>
          <input type="hidden" name="id" value={k.id} /><input type="hidden" name="cid" value={m.id} />
          {[["phone", "Mobile", m.phone], ["email", "Email", m.email], ["handle", "Handle", m.handle]].map(([n, l, v]) => <div className="fld" key={n}><label htmlFor={`mx-${n}`}>{l}</label><input id={`mx-${n}`} name={n} required defaultValue={v} /></div>)}<button className="btn plum">Save and send link</button></form></details></Card>}
        {can(me.role, "team") && !m.completed_at && !m.paid_at && <Card><details><summary>Delete personal details</summary><form action={change} className="mc-form" style={{ marginTop: 12 }}>
          <input type="hidden" name="id" value={k.id} /><input type="hidden" name="cid" value={m.id} /><input type="hidden" name="what" value="erase" />
          <label className="mc-check"><input type="checkbox" name="sure" required /> <span>The creator asked for this. It can't be undone.</span></label><button className="btn">Delete details</button></form></details></Card>}
      </Grid>}
      <Section title="History"><DataTable caption="History" rows={ev} columns={[
        { key: "action", label: "What happened", render: (e) => SAID[e.action] || actionLabel(e.action, k).replace(" (write who and when)", "") },
        { key: "who", label: "By", render: (e) => (e.actor_kind === "team" ? names[e.actor_id] || "Colatch team" : e.actor_kind === "client" ? `Client: ${e.actor_id}` : "Creator") },
        { key: "note", label: "Note" }, { key: "at", label: "When", primary: true, render: (e) => when(e.at) }]} /></Section>
    </TeamShell>
  );
}
