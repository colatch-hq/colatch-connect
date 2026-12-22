import { redirect } from "next/navigation";
import TeamShell from "../../_ui/TeamShell";
import Flash, { flashUrl } from "../../_ui/flash";
import { PageHeader, Section, DataTable, Cell, Pill, Grid, AsideCard } from "@/components/ui";
import { MassStyle, STATUS } from "@/components/mass/parts";
import { listCampaigns, createCampaign, MassError } from "@/lib/net/mass";
import { audit, can } from "@/lib/net/security";
import { requireTeam } from "../_guard";

export const metadata = { title: "Mass campaigns", robots: { index: false, follow: false } };
const BACK = "/team/mass";

async function create(fd) {
  "use server";
  const me = await requireTeam("team", BACK);
  let id;
  try { id = await createCampaign(Object.fromEntries(fd), me.id); }
  catch (e) { if (!(e instanceof MassError)) throw e; redirect(flashUrl(BACK, "err", e.message)); }
  await audit({ kind: "team", id: me.id }, "mass.created", "mass_campaign", id);
  redirect(flashUrl(`${BACK}/${id}?tab=vendors`, "ok", "Campaign created. Add your vendors next."));
}

export default async function Page({ searchParams }) {
  const me = await requireTeam();
  const rows = can(me.role, "shortlist") || can(me.role, "finance") ? await listCampaigns() : [];
  const form = can(me.role, "team") && (
    <AsideCard title="New mass campaign" id="new">
      <form action={create} className="mc-form">
        <div className="fld"><label htmlFor="mk-title">Campaign name</label><input id="mk-title" name="title" required maxLength={120} /></div>
        <div className="fld"><label htmlFor="mk-client">Client</label><input id="mk-client" name="client" maxLength={120} /></div>
        <div className="fld"><label htmlFor="mk-brief">Brief for creators</label><textarea id="mk-brief" name="brief" rows={4} maxLength={4000} /><p className="hint">Creators see this on the registration page.</p></div>
        <div className="fld"><label htmlFor="mk-target">Creators to complete</label><input id="mk-target" name="target" inputMode="numeric" required placeholder="5000" /></div>
        <div className="fld"><label htmlFor="mk-week">Weekly goal</label><input id="mk-week" name="weekly_target" inputMode="numeric" placeholder="1250" /></div>
        <div className="fld"><label htmlFor="mk-start">Starts</label><input id="mk-start" name="starts_on" type="date" required /></div>
        <div className="fld"><label htmlFor="mk-end">Ends</label><input id="mk-end" name="ends_on" type="date" required /></div>
        <div className="fld"><label htmlFor="mk-pay">Payout per creator (₹)</label><input id="mk-pay" name="payout" inputMode="numeric" placeholder="0" /></div>
        <div>
          <label className="mc-check"><input type="checkbox" name="needs_draft" defaultChecked /> <span>Check a draft before posting</span></label>
        </div>
        <div className="fld"><label htmlFor="mk-step">Extra step before content (optional)</label><input id="mk-step" name="step" maxLength={60} list="mk-steps" placeholder="Product delivered" aria-describedby="mk-step-h" />
          <datalist id="mk-steps">{["Product delivered", "App installed", "Store visited", "Agreement signed", "Insurance policy", "Training done"].map((x) => <option key={x} value={x} />)}</datalist>
          <p className="hint" id="mk-step-h">Something each creator must finish before they post. Leave empty if there is none.</p></div>
        <div className="fld"><label htmlFor="mk-appr">Who else must approve drafts? (optional)</label><input id="mk-appr" name="approver" maxLength={60} placeholder="Legal team, brand's agency, insurer" /><p className="hint">Creators can post only after they say yes.</p></div>
        <div>
          <label className="mc-check"><input type="checkbox" name="step_gate" /> <span>Lock the extra step and payouts until a written legal clearance is recorded. Always on for insurance, loans and investments.</span></label>
        </div>
        <button className="btn-foil">Create campaign</button>
      </form>
    </AsideCard>
  );
  return (
    <TeamShell active="mass" email={me.email} role={me.role}>
      <MassStyle />
      <PageHeader eyebrow="Marketplace" title="Mass campaigns" sub="Thousands of creators in one campaign, sourced by vendors and approved by the client in bulk." />
      <Flash sp={searchParams} />
      <Grid aside={form || null}>
        <Section title="Campaigns">
          <DataTable caption="Mass campaigns" rows={rows} rowHref={(k) => `${BACK}/${k.id}`} empty={{ title: "No mass campaigns yet.", body: can(me.role, "team") ? "Create the first one with the form on this page." : "An owner or admin creates them." }} columns={[
            { key: "title", label: "Campaign", render: (k) => <Cell title={k.title} sub={`${k.client ? `${k.client} · ` : ""}${k.starts_on} to ${k.ends_on}`} /> },
            { key: "status", label: "Status", primary: true, render: (k) => <Pill tone={STATUS[k.status][0]}>{STATUS[k.status][1]}</Pill> },
            ...(can(me.role, "team") || can(me.role, "finance") ? [
              { key: "registered", label: "Registered", num: true, render: (k) => Number(k.registered).toLocaleString("en-IN") },
              { key: "completed", label: "Completed", num: true, render: (k) => `${Number(k.completed).toLocaleString("en-IN")} of ${Number(k.target).toLocaleString("en-IN")}` },
            ] : []),
          ]} />
        </Section>
      </Grid>
    </TeamShell>
  );
}
