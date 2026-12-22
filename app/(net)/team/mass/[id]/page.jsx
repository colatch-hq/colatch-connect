import { notFound, redirect } from "next/navigation";
import TeamShell from "../../../_ui/TeamShell";
import Flash, { flashUrl } from "../../../_ui/flash";
import { PageHeader, KpiStrip, Section, Card, DataTable, Cell, Pill, FilterBar, FilterChips, InlineState, Grid } from "@/components/ui";
import Pager, { pageHref } from "@/components/ui/Pager";
import { MassStyle, StagePill, STATUS, rs, when, people } from "@/components/mass/parts";
import { PickAll, CopyLink } from "@/components/mass/Client";
import SubmitButton from "@/components/cx/SubmitButton";
import * as M from "@/lib/net/mass";
import { measureDue, measureSoon, results } from "@/lib/net/massResults";
import { sendSoon } from "@/lib/net/massSend";
import { headers } from "next/headers";
import { env } from "@/lib/net/env";
import { compact } from "@/lib/net/creators";
import { audit, can } from "@/lib/net/security";
import { emailConfig } from "@/lib/net/notify";
import { requireTeam } from "../../_guard";

export const maxDuration = 60;
export const metadata = { title: "Mass campaign", robots: { index: false, follow: false } };
const TABS = [["overview", "Overview"], ["creators", "Creators"], ["vendors", "Vendors"], ["results", "Results"], ["money", "Money"], ["setup", "Setup"]];

/** One place for every team action: checks the role, runs it, writes the audit log, returns with a message. */
async function act(fd) {
  "use server";
  const id = String(fd.get("id") ?? "");
  const what = String(fd.get("what") ?? "");
  const back = String(fd.get("back") ?? "");
  const here = back.startsWith(`/team/mass/${id}?`) && !/[\r\n\\]/.test(back) ? back : `/team/mass/${encodeURIComponent(id)}`;
  const perm = { step: "view", measure: "shortlist", policies: "shortlist", funds: "finance", payouts: "finance", pay_vendor: "finance" }[what] || "team";
  const me = await requireTeam(perm, here);
  if (!(await M.getCampaign(id))) notFound();
  let msg = "Saved.", detail = {};
  const bad = (r) => (r.bad.length ? ` Couldn't read ${r.bad.length} line${r.bad.length === 1 ? "" : "s"}, starting with "${r.bad[0]}".` : "");
  const skipped = (r, why) => (r.skipped ? ` ${r.skipped} skipped: ${why}.` : "");
  try {
    if (what === "step") {
      const step = String(fd.get("step") ?? "");
      const r = await M.teamStep(id, step, fd.getAll("ids"), fd.get("reason"), me);
      msg = `${M.TEAM_STEPS[step].label}: ${people(r.changed)}.${skipped(r, "not at that step, or not one of your vendors")}${r.completed ? ` ${r.completed} now completed.` : ""}`;
      detail = { step, changed: r.changed, skipped: r.skipped };
    } else if (what === "measure") {
      const r = await measureDue(id);
      if (r.off && !r.ok) throw new M.MassError(r.off);
      msg = r.ok + r.failed + r.left ? `${r.ok} post${r.ok === 1 ? "" : "s"} measured.${r.failed ? ` ${r.failed} could not be read; the reasons are below.` : ""}${r.left ? ` ${r.left} left. ${r.off || "Press again to continue."}` : ""}` : "Every post is up to date.";
      detail = { ok: r.ok, failed: r.failed };
    } else if (what === "policies") {
      const r = await M.policiesIssued(id, fd.get("rows"), me);
      msg = `Policy issued: ${people(r.changed)}.${skipped(r, "unknown ID, not approved yet, or already issued")}${bad(r)}`;
      detail = { changed: r.changed };
    } else if (what === "payouts") {
      const r = await M.recordPayouts(id, fd.get("rows"), me);
      msg = `Paid: ${people(r.changed)}.${skipped(r, "unknown ID, not completed yet, or already paid")}${bad(r)}`;
      detail = { changed: r.changed };
    } else if (what === "funds") {
      const refund = fd.get("kind") === "refund";
      await M.addFunds(id, fd.get("amount"), fd.get("bank_ref"), me, refund ? "refund" : "in"); msg = refund ? "Refund to the client recorded." : "Client money recorded.";
      detail = { refund, rupees: String(fd.get("amount")).slice(0, 20) };
    } else if (what === "pay_vendor") {
      await M.payVendor(id, Object.fromEntries(fd), me); msg = "Vendor payment recorded."; detail = { vendor: fd.get("vendor"), rupees: String(fd.get("amount")).slice(0, 20) };
    } else if (what === "settings") {
      await M.saveSettings(id, Object.fromEntries(fd)); msg = "Settings saved.";
    } else if (what === "vendor") {
      const v = await M.addVendor(id, Object.fromEntries(fd)); msg = `${v.code} added. Send them their vendor page link.`;
      detail = { vendor: v.id };
    } else if (what === "vendor_save") {
      await M.updateVendor(id, String(fd.get("vendor") ?? ""), Object.fromEntries(fd)); detail = { vendor: fd.get("vendor") };
    } else if (what === "rotate") {
      await M.rotateLink(id, fd.get("vendor") ? String(fd.get("vendor")) : null); msg = "New link made. The old one has stopped working.";
      detail = { vendor: fd.get("vendor") || null };
    } else if (what === "status") {
      const s = String(fd.get("status") ?? ""); await M.setStatus(id, s); msg = s === "open" ? "Registration is open." : s === "paused" ? "Registration is paused. Creators already in can continue." : "Campaign closed.";
      detail = { status: s };
    } else if (what === "clearance") {
      await M.recordClearance(id, fd.get("ref"), me.id); msg = "Clearance recorded. Policy and payout steps are unlocked.";
      detail = { ref: String(fd.get("ref")).slice(0, 300) };
    } else redirect(here);
  } catch (e) {
    if (!(e instanceof M.MassError)) throw e;
    redirect(flashUrl(here, "err", e.message));
  }
  await audit({ kind: "team", id: me.id }, `mass.${what}`, "mass_campaign", id, detail);
  sendSoon();
  redirect(flashUrl(here, "ok", msg));
}

export default async function Page({ params, searchParams }) {
  const me = await requireTeam();
  const seeAll = can(me.role, "team") || can(me.role, "finance");
  if (!seeAll && !can(me.role, "shortlist")) redirect(flashUrl("/team/mass", "err", "Your role can't open campaign records."));
  const k = await M.getCampaign(params.id);
  if (!k) notFound();
  const scope = M.scopeFor(me);
  const tabs = TABS.filter(([t]) => (t === "money" ? seeAll : t === "setup" ? can(me.role, "team") : true));
  const tab = tabs.some(([t]) => t === searchParams?.tab) ? searchParams.tab : "overview";
  const path = `/team/mass/${k.id}`;
  const back = `${path}?${new URLSearchParams(Object.entries(searchParams || {}).filter(([x, v]) => !["ok", "err"].includes(x) && typeof v === "string")).toString() || `tab=${tab}`}`;
  const Hidden = ({ what, extra = {} }) => <>{Object.entries({ id: k.id, what, back, ...extra }).map(([n, v]) => <input key={n} type="hidden" name={n} value={v} />)}</>;
  const lock = M.lockedWhy(k);
  const View = { overview: Overview, creators: Creators, vendors: Vendors, results: Results, money: Money, setup: Setup }[tab];
  return (
    <TeamShell active="mass" email={me.email} role={me.role} crumbs={[{ href: "/team", label: "Home" }, { href: "/team/mass", label: "Mass campaigns" }, { label: k.title }]}>
      <MassStyle />
      <PageHeader eyebrow={k.client || "Mass campaign"} title={k.title} sub={`${k.client ? `${k.client} · ` : ""}${k.starts_on} to ${k.ends_on}${scope.all ? "" : " · showing your vendors only"}`} actions={<Pill tone={STATUS[k.status][0]}>{STATUS[k.status][1]}</Pill>} />
      <Flash sp={searchParams} />
      <FilterBar><FilterChips name="tab" label="Campaign sections" current={tab} hrefFor={(t) => `${path}?tab=${t}`} options={tabs.map(([value, label]) => ({ value, label }))} /></FilterBar>
      {lock && <InlineState label="Policy and payout steps are locked">{lock.replace("Locked until", "They open once")}</InlineState>}
      <View {...{ k, me, scope, sp: searchParams, path, Hidden, lock }} />
    </TeamShell>
  );
}

async function Overview({ k, scope, path }) {
  const [f, c, p, vs, net] = await Promise.all([M.funnel(k.id, scope), M.stageCounts(k.id, scope), M.pace(k, scope), M.vendorBoard(k.id, scope), scope.all ? env.DB.prepare("SELECT COUNT(*) n, COUNT(*) FILTER (WHERE network_at IS NOT NULL) net FROM mass_creators WHERE campaign_id = ? AND phone NOT LIKE 'deleted-%'").bind(k.id).first() : null]);
  const target = scope.all ? Number(k.target) : vs.reduce((a, v) => a + Number(v.target), 0);
  const left = Math.max(0, target - p.completed);
  const need = p.daysLeft ? Math.ceil((left / p.daysLeft) * 7) : left;
  const pct = target ? Math.min(100, (p.completed / target) * 100) : 0;
  const flow = M.STAGES.filter((s) => (s !== "policy" || Number(k.needs_policy)) && (!["draft", "draft_check"].includes(s) || Number(k.needs_draft)) && (s !== "insurer" || Number(k.needs_insurer)));
  const managers = Object.values(vs.reduce((o, v) => {
    const key = v.manager_id || "-";
    o[key] ||= { id: key, name: v.manager_id ? v.manager_name || v.manager_email : "No manager yet", vendors: 0, target: 0, registered: 0, approved: 0, completed: 0 };
    o[key].vendors++; for (const f of ["target", "registered", "approved", "completed"]) o[key][f] += Number(v[f]);
    return o;
  }, {}));
  const n = (x) => Number(x).toLocaleString("en-IN");
  return (<>
    <KpiStrip items={[
      { label: "Completed", value: p.completed, foot: `of ${n(target)}`, featured: true, spark: p.daily, sparkLabel: "Completed per day, last 14 days" },
      { label: "Last 7 days", value: p.week, foot: scope.all && Number(k.weekly_target) ? `weekly goal ${n(k.weekly_target)}` : "completed" },
      { label: "Needed per week", value: need, foot: `${p.daysLeft} days left` },
      { label: "At this pace", ...(left === 0 ? { value: "Done" } : p.week ? { value: Math.ceil(left / p.week), unit: "weeks", foot: "until the target" } : { empty: "No completions yet" }) },
    ]} />
    {net && Number(net.n) > 0 && <p className="hint" style={{ margin: 0 }}><b>{n(net.net)}</b> of {n(net.n)} creators also joined the Colatch creator network. <a className="link" href="/team/creators?net=1">See the network</a></p>}
    <Card><div className="mc-bar" role="img" aria-label={`${pct.toFixed(1)}% complete`}><i style={{ width: `${pct}%` }} /></div>
      <span className="hint">{pct.toFixed(1)}% complete · {n(p.registered)} registered</span></Card>
    {(p.slowCheck > 0 || p.slowClient > 0) && <InlineState label="Waiting more than 24 hours">{[p.slowCheck && `${people(p.slowCheck)} for a Colatch check`, p.slowClient && `${people(p.slowClient)} for the client`].filter(Boolean).join(", ")}.</InlineState>}
    <Section title="Where everyone is" sub="Tap a stage to work on it.">
      <ul className="mc-flow">{flow.map((s) => <li key={s}><a href={`${path}?tab=creators&stage=${s}`}><b>{n(c[s])}</b><span>{M.STAGE_LABEL[s]}</span></a></li>)}</ul>
    </Section>
    {f.registered > 0 && <Section title="How it's moving" sub="Days are the middle value, so a few stuck people don't hide the normal pace.">
      <DataTable caption="Conversion" rows={[["Profile passed our check", f.eligible, f.registered, f.d_check, "registering"], ["Approved by the client", f.approved, f.eligible, f.d_client, "our check"], ...(Number(k.needs_policy) ? [["Policy issued", f.issued, f.approved, f.d_policy, "client approval"]] : []), ["Posted", f.posted, Number(k.needs_policy) ? f.issued : f.approved, f.d_live, "client approval"], ["Completed", f.completed, f.posted, f.d_all, "registering"]].map(([label, a, b, d, from]) => ({ label, a, b, d, from }))} columns={[
        { key: "label", label: "Step" }, { key: "a", label: "Creators", num: true, render: (r) => (r.a == null ? "—" : n(r.a)) },
        { key: "rate", label: "Of the step before", num: true, primary: true, render: (r) => (r.b ? `${Math.round((r.a / r.b) * 100)}%` : "—") },
        { key: "d", label: "Typical days", num: true, render: (r) => (r.d == null ? "—" : <span title={`Counted from ${r.from}`}>{r.d < 10 ? r.d.toFixed(1) : Math.round(r.d)}</span>) }, { key: "from", label: "Counted from" }]} />
      <p className="hint">{Number(k.needs_draft) ? f.drafts ? `${Math.round((f.firstTime / f.drafts) * 100)}% of approved drafts were right the first time. ` : "No drafts approved yet. " : ""}{Math.round((f.rejected / f.registered) * 100)}% rejected, {Math.round((f.dropped / f.registered) * 100)}% dropped out.{f.needMore != null && scope.all ? ` At this rate, about ${n(f.needMore)} more registrations are needed to reach the target.` : ""}</p>
    </Section>}
    {scope.all && <Section title="By manager">
      <DataTable caption="By manager" rows={managers} empty={{ title: "No vendors yet." }} columns={[
        { key: "name", label: "Manager", render: (m) => <Cell title={m.name} sub={`${m.vendors} vendor${m.vendors === 1 ? "" : "s"}`} /> },
        { key: "completed", label: "Completed", num: true, primary: true, render: (m) => `${n(m.completed)} of ${n(m.target)}` },
        { key: "registered", label: "Registered", num: true, render: (m) => n(m.registered) }, { key: "approved", label: "Approved", num: true, render: (m) => n(m.approved) },
      ]} />
    </Section>}
  </>);
}

async function Results({ k, me, scope, path, Hidden }) {
  const r = await results(k.id, scope.all ? null : scope.managerId || "-");
  measureSoon(k.id);
  const n = (x) => Number(x).toLocaleString("en-IN");
  const cpv = r.views ? (Number(k.payout_paise) / 100) * r.with_views / r.views : null;
  return (<>
    <KpiStrip items={[
      { label: "Views", ...(r.with_views ? { value: r.views, foot: `from ${n(r.with_views)} posts`, featured: true } : { empty: "Not measured yet" }) },
      { label: "Likes and comments", ...(r.measured ? { value: r.likes + r.comments, foot: `${n(r.comments)} comments` } : { empty: "Not measured yet" }) },
      { label: "Typical post", ...(r.median != null ? { value: r.median, foot: "views, the middle one" } : { empty: "Not measured yet" }) },
      { label: "Creator payout per view", ...(cpv != null ? { value: `₹${cpv.toFixed(2)}`, foot: "excludes vendor and other costs" } : { empty: "Needs views" }) },
    ]} />
    <Card><div className="mc-links" style={{ justifyContent: "space-between" }}>
      <span><b>{n(r.measured)}</b> of {n(r.checked)} checked posts measured{r.last_at ? ` · last reading ${when(r.last_at)}` : ""}</span>
      <span className="mc-links">{(can(me.role, "shortlist") || can(me.role, "team")) && <form action={act}><Hidden what="measure" /><SubmitButton className="btn plum" busy="Reading posts…">Measure posts now</SubmitButton></form>}
        {scope.all && k.status !== "setup" && <a className="btn" href={`/mc/client/${k.client_token}/results`} target="_blank" rel="noreferrer">Client report ↗</a>}</span></div>
      <p className="hint" style={{ margin: "10px 0 0" }}>Each post is read about a day, a week and a month after it goes live. A post counts only when it is found on that creator's own account and Colatch has marked it correct. Instagram gives views for Reels only. Facebook posts can't be measured.</p></Card>
    <Section title="Most viewed"><DataTable caption="Most viewed posts" rows={r.top} empty={{ title: "No views yet.", body: "They show here after the first reading." }} columns={[
      { key: "who", label: "Creator", render: (m) => <Cell title={m.name} sub={`@${m.handle}`} /> }, { key: "views", label: "Views", num: true, primary: true, render: (m) => n(m.views) },
      { key: "likes", label: "Likes", num: true, render: (m) => (m.likes == null ? "Hidden" : n(m.likes)) }, { key: "comments", label: "Comments", num: true, render: (m) => (m.comments == null ? "—" : n(m.comments)) },
      { key: "live_url", label: "Post", render: (m) => <a className="link" href={m.live_url} target="_blank" rel="noopener noreferrer nofollow">Open ↗</a> }]} /></Section>
    <Section title="Needs a look" sub="No ad label in the caption, or the post couldn't be read. Open the post before acting: Instagram's own paid partnership label can't be seen here.">
      <DataTable caption="Posts to check" rows={r.trouble} rowHref={(m) => `${path}/creator/${m.id}`} empty={{ title: "Nothing to check." }} columns={[
        { key: "who", label: "Creator", render: (m) => <Cell title={m.name} sub={m.ref} /> }, { key: "why", label: "Why", primary: true, render: (m) => m.measure_note || "No ad label found in the caption" }]} /></Section>
  </>);
}

async function Creators({ k, me, scope, sp, path, Hidden, lock }) {
  const o = { stage: M.STAGES.includes(sp?.stage) ? sp.stage : "", vendor: typeof sp?.vendor === "string" ? sp.vendor : "", q: typeof sp?.q === "string" ? sp.q : "" };
  const [p, c, vs] = await Promise.all([M.listCreators(k.id, scope, { ...o, page: sp?.page, size: 100 }), M.stageCounts(k.id, scope), M.vendorBoard(k.id, scope)]);
  const edit = (can(me.role, "shortlist") || can(me.role, "finance")) && k.status !== "closed";
  // Only the actions that make sense for the chosen stage are offered.
  const FOR = { check: ["send", "reject", "drop"], client: ["drop"], policy: lock ? ["drop"] : ["policy_applied", "policy_failed", "drop"], draft: ["drop"], draft_check: ["draft_ok", "draft_changes", "drop"], insurer: ["insurer_ok", "insurer_changes", "drop"], post: ["drop"], live_check: ["live_ok", "live_bad", "drop"],
    completed: ["reel_down"], paid: ["issue", "payout_back"], rejected: ["undo_client", "undo_reject"], dropped: ["undo_drop"] };
  for (const s of ["policy", "draft", "post"]) FOR[s].push("undo_client");
  const steps = (o.stage ? FOR[o.stage] || [] : []).filter((s) => can(me.role, M.TEAM_STEPS[s].perm || "shortlist"));
  const q = new URLSearchParams({ tab: "creators", ...Object.fromEntries(Object.entries(o).filter(([, v]) => v)) });
  const site = `https://${headers().get("host")}`;
  const chip = (stage) => { const x = new URLSearchParams(q); x.delete("stage"); if (stage) x.set("stage", stage); return `${path}?${x}`; };
  return (
    <Section title="Creators" sub={edit && !o.stage ? "Pick a stage to act on many creators at once." : undefined} actions={<a className="btn sm" href={`${path}/export?${q}`}>Download CSV</a>}>
      <FilterBar><FilterChips name="stage" label="Filter by stage" current={o.stage} hrefFor={chip} options={[{ value: "", label: "All" }, ...M.STAGES.filter((s) => c[s] || s === o.stage).map((s) => ({ value: s, label: M.STAGE_LABEL[s], count: c[s] }))]} /></FilterBar>
      <form method="get" className="mc-bulk" role="search">
        <input type="hidden" name="tab" value="creators" />{o.stage && <input type="hidden" name="stage" value={o.stage} />}
        <input name="q" defaultValue={o.q} placeholder="Name, handle, ID or city" aria-label="Search creators" />
        <select name="vendor" defaultValue={o.vendor} aria-label="Vendor"><option value="">All vendors</option>{vs.map((v) => <option key={v.id} value={v.id}>{v.code} {v.name}</option>)}</select>
        <button className="btn">Search</button>
      </form>
      {edit && steps.length > 0 && p.total > 0 && <form id="mc-act" action={act} className="mc-bulk">
        <Hidden what="step" /><PickAll form="mc-act" />
        <select name="step" required defaultValue={steps[0]} aria-label="Action">{steps.map((s) => <option key={s} value={s}>{M.TEAM_STEPS[s].label}{M.TEAM_STEPS[s].needs ? " (needs a reason)" : ""}</option>)}</select>
        <input name="reason" maxLength={300} placeholder="Reason, if needed" aria-label="Reason, if needed" />
        <button className="btn plum">Apply to selected</button>
      </form>}
      {edit && o.stage === "policy" && !lock && <Card><details><summary>Paste the insurer's issued list</summary>
        <form action={act} className="mc-form" style={{ marginTop: 12 }}><Hidden what="policies" />
          <div className="fld"><label htmlFor="mc-pol">One line per creator: creator ID, reference number</label><textarea id="mc-pol" name="rows" rows={6} required placeholder={"CR-00012, POL-88231"} /><p className="hint">Only the reference number is stored. Don't paste policy documents or personal details.</p></div>
          <button className="btn plum">Mark as issued</button></form></details></Card>}
      <DataTable caption="Creators" rows={p.rows} scroll empty={{ title: "No creators here.", body: o.stage || o.q || o.vendor ? "Clear the filters to see everyone." : "They appear once vendors share their registration links." }} columns={[
        { key: "who", label: "Creator", render: (m) => <span className="mc-tick">{edit && steps.length > 0 && <input type="checkbox" name="ids" value={m.id} form="mc-act" aria-label={`Select ${m.name}`} />}<a className="link" href={`${path}/creator/${m.id}`}><Cell title={m.name} sub={m.ref} /></a></span> },
        { key: "stage", label: "Stage", primary: true, render: (m) => <><StagePill stage={m.stage} />{m.issue && <span className="hint"> Problem: {m.issue}</span>}</> },
        { key: "profile", label: "Profile", render: (m) => <a className="link" href={M.profileLink(m.platform, m.handle)} target="_blank" rel="noopener noreferrer nofollow">@{m.handle} ↗</a> },
        { key: "link", label: "Work", render: (m) => { const u = m.live_url || m.draft_url; return u ? <a className="link" href={u} target="_blank" rel="noopener noreferrer nofollow">{m.live_url ? "Live post" : "Draft"} ↗</a> : null; } },
        ...(edit ? [{ key: "wa", label: "Message", render: (m) => { const w = M.whatsappLink(m, k.title, site); return w ? <a className="btn sm" href={w} target="_blank" rel="noopener noreferrer">WhatsApp</a> : null; } }] : []),
        { key: "followers", label: "Followers", num: true, render: (m) => compact(m.followers) },
        { key: "city", label: "City" }, { key: "category", label: "Topic" }, { key: "vendor_code", label: "Vendor" },
        { key: "moved_at", label: "Last change", render: (m) => when(m.moved_at) },
      ]} />
      <Pager p={p} noun={["creator", "creators"]} hrefFor={(n) => pageHref({ ...sp, tab: "creators" }, n, { path })} />
    </Section>
  );
}

async function Vendors({ k, me, scope, Hidden }) {
  const admin = can(me.role, "team");
  const [vs, team] = await Promise.all([M.vendorBoard(k.id, scope), admin ? env.DB.prepare("SELECT id, name, email, role FROM team_users WHERE disabled_at IS NULL AND role IN ('owner','admin','shortlist') ORDER BY name").all().then((r) => r.results) : []]);
  const Managers = ({ id, value }) => <select id={id} name="manager_id" defaultValue={value || ""} aria-label="Manager"><option value="">No manager yet</option>{team.map((t) => <option key={t.id} value={t.id}>{t.name || t.email}</option>)}</select>;
  const pct = (a, b) => (Number(b) ? `${Math.round((Number(a) / Number(b)) * 100)}%` : "—");
  return (<>
    {admin && <Card><h2 style={{ marginTop: 0 }}>Add a vendor</h2>
      <form action={act} className="mc-bulk" style={{ border: 0, padding: 0 }}><Hidden what="vendor" />
        <input name="name" required maxLength={120} placeholder="Vendor name" aria-label="Vendor name" /><input name="email" type="email" placeholder="Email (optional)" aria-label="Vendor email" />
        <input name="target" inputMode="numeric" placeholder="Target, like 200" aria-label="Vendor target" /><Managers />
        <button className="btn plum">Add vendor</button></form></Card>}
    <Section title="Vendors" sub="Vendor page: private, for the vendor. Registration link: public, for creators.">
      <DataTable caption="Vendors" rows={vs} scroll empty={{ title: "No vendors yet." }} columns={[
        { key: "name", label: "Vendor", render: (v) => <Cell title={`${v.code} ${v.name}`} sub={Number(v.active) ? v.manager_name || v.manager_email || "No manager yet" : "Switched off"} /> },
        { key: "completed", label: "Completed", num: true, primary: true, render: (v) => `${v.completed} of ${v.target}` },
        { key: "registered", label: "Registered", num: true }, { key: "approved", label: "Approved", num: true, render: (v) => `${v.approved} (${pct(v.approved, v.registered)})` },
        { key: "rejected", label: "Rejected", num: true }, { key: "dropped", label: "Dropped", num: true }, { key: "duplicates", label: "Duplicates", num: true },
        { key: "links", label: "Links", render: (v) => <span className="mc-links"><CopyLink path={`/mc/vendor/${v.portal_token}`} label="Vendor page" /><CopyLink path={`/mc/join/${v.join_token}`} label="Registration" /></span> },
        ...(admin ? [{ key: "edit", label: "Edit", render: (v) => <details><summary>Edit</summary>
          <form action={act} className="mc-form mc-edit" style={{ minWidth: 220, marginTop: 10 }}><Hidden what="vendor_save" extra={{ vendor: v.id }} /><Managers value={v.manager_id} />
            <input name="target" inputMode="numeric" defaultValue={v.target} aria-label="Target" /><label className="mc-check"><input type="checkbox" name="active" defaultChecked={!!Number(v.active)} /> <span>Active</span></label><button className="btn sm">Save</button></form>
          <form action={act} style={{ marginTop: 8 }}><Hidden what="rotate" extra={{ vendor: v.id }} /><button className="btn sm">Replace vendor page link</button></form></details> }] : []),
      ]} />
    </Section>
  </>);
}

async function Money({ k, me, Hidden, lock, path }) {
  const [m, funds, vm] = await Promise.all([M.money(k), env.DB.prepare("SELECT * FROM mass_funds WHERE campaign_id = ? ORDER BY at DESC LIMIT 100").bind(k.id).all().then((r) => r.results), M.vendorMoney(k)]);
  const sum = (f) => vm.reduce((a, v) => a + Number(v[f]), 0);
  const agency = sum("approved") * Number(k.agency_fee_approved_paise) + sum("completed") * Number(k.agency_fee_completed_paise);
  const fin = can(me.role, "finance");
  const short = Math.max(0, m.dueAmount - m.balance);
  return (<>
    <KpiStrip items={[
      { label: "Balance for payouts", value: rs(m.balance), foot: `${rs(m.received)} received`, featured: true }, { label: "Paid to creators", value: rs(m.paidOut), foot: people(m.paid) },
      { label: "Due now", value: rs(m.dueAmount), foot: people(m.due) }, { label: "Still needed from client", value: rs(short), foot: short ? "before you can pay everyone due" : "nothing for payouts due now" },
    ]} />
    {fin && <Grid cols={2}>
      <Card><h2 style={{ marginTop: 0 }}>Money from the client</h2><form action={act} className="mc-form"><Hidden what="funds" />
        <div className="fld"><label htmlFor="mf-k">Type</label><select id="mf-k" name="kind"><option value="in">Received from the client</option><option value="refund">Refunded to the client</option></select></div>
        <div className="fld"><label htmlFor="mf-a">Amount (₹)</label><input id="mf-a" name="amount" inputMode="numeric" required /></div>
        <div className="fld"><label htmlFor="mf-r">Bank reference (UTR)</label><input id="mf-r" name="bank_ref" required maxLength={60} /></div><button className="btn plum">Record money</button></form></Card>
      <Card><h2 style={{ marginTop: 0 }}>Payouts made</h2>{lock ? <p className="hint">{lock}</p> : <form action={act} className="mc-form"><Hidden what="payouts" />
        <div className="fld"><label htmlFor="mf-p">One line per creator: creator ID, UTR</label><textarea id="mf-p" name="rows" rows={6} required placeholder={"CR-00012, UTR12345678"} />
          <p className="hint">Pay through your bank first, then paste its result here. <a className="link" href={`${path}/export?tab=creators&stage=completed`}>Download who is due</a></p></div><button className="btn plum">Record payouts</button></form>}</Card>
    </Grid>}
    <Section title="Fees" sub="Worked out from the amounts in Setup. Dropped creators don't count.">
      <KpiStrip label="Fees" items={[{ label: "Colatch has earned", value: rs(agency) }, { label: "Vendors have earned", value: rs(sum("earned")) }, { label: "Left for Colatch", value: rs(agency - sum("earned")), foot: "before staff, tools and tax", featured: true }, { label: "Owed to vendors now", value: rs(sum("due")) }]} />
      <DataTable caption="Vendor fees" rows={vm} empty={{ title: "No vendors yet." }} columns={[{ key: "name", label: "Vendor", render: (v) => `${v.code} ${v.name}` }, { key: "earned", label: "Earned", num: true, render: (v) => rs(v.earned) }, { key: "paid", label: "Paid", num: true, render: (v) => rs(v.paid) }, { key: "due", label: "Owed", num: true, primary: true, render: (v) => rs(v.due) }]} />
      {fin && vm.length > 0 && <Card><h2 style={{ marginTop: 0 }}>Record a vendor payment</h2><form action={act} className="mc-bulk" style={{ border: 0, padding: 0 }}><Hidden what="pay_vendor" />
        <select name="vendor" required aria-label="Vendor">{vm.map((v) => <option key={v.id} value={v.id}>{v.code} {v.name}</option>)}</select><input name="amount" inputMode="numeric" required placeholder="Amount (₹)" aria-label="Amount in rupees" />
        <input name="invoice_no" required maxLength={60} placeholder="Vendor's invoice number" aria-label="Vendor's invoice number" /><input name="bank_ref" required maxLength={60} placeholder="Bank reference (UTR)" aria-label="Bank reference" /><button className="btn plum">Record payment</button></form></Card>}
    </Section>
    <Section title="Received from the client"><DataTable caption="Money received" rows={funds} empty={{ title: "Nothing recorded yet." }} columns={[
      { key: "bank_ref", label: "Bank reference" }, { key: "amount", label: "Amount", num: true, primary: true, render: (f) => `${f.kind === "refund" ? "Refund " : ""}${rs(f.amount_paise)}` }, { key: "at", label: "Recorded", render: (f) => when(f.at) }]} /></Section>
  </>);
}

async function Setup({ k, Hidden }) {
  const mail = emailConfig();
  return (<>
    <Card><h2 style={{ marginTop: 0 }}>Registration</h2><p>{k.status === "setup" ? "Not open yet. Add vendors, then open it." : `Status: ${STATUS[k.status][1]}.`}</p>
      <span className="mc-links">{[["open", "Open registration"], ["paused", "Pause registration"], ["closed", "Close campaign"]].filter(([s]) => s !== k.status && !(k.status === "setup" && s !== "open")).map(([s, l]) => <form key={s} action={act}><Hidden what="status" extra={{ status: s }} /><button className={`btn ${s === "open" ? "plum" : ""}`}>{l}</button></form>)}</span></Card>
    <Card><h2 style={{ marginTop: 0 }}>Client approval page</h2><p className="hint">Anyone with this link can approve or reject creators. Send it only to the client's approver. All private links stop 30 days after the campaign is closed.</p>
      <span className="mc-links">{k.status !== "setup" && <CopyLink path={`/mc/client/${k.client_token}`} label="Copy client link" />}<form action={act}><Hidden what="rotate" /><button className="btn sm">Replace link</button></form></span>{k.status === "setup" && <p className="hint">It works once registration has opened.</p>}</Card>
    {!!Number(k.needs_policy) && <Card tone={k.clearance_at ? "paper" : "gold"}><h2 style={{ marginTop: 0 }}>Insurer and legal clearance</h2>
      {k.clearance_at ? <><p className="mc-pre">{k.clearance_ref}</p><p className="hint">Recorded {when(k.clearance_at)}.</p></> : <form action={act} className="mc-form"><Hidden what="clearance" />
        <p style={{ margin: 0 }}>Policy and payout steps stay locked until the insurer's compliance head and a lawyer have approved, in writing, how creators are paid.</p>
        <div className="fld"><label htmlFor="mc-clr">Who approved it, when, and where the letter is kept</label><textarea id="mc-clr" name="ref" rows={3} required minLength={8} maxLength={300} /></div><button className="btn plum">Record clearance</button></form>}</Card>}
    <Card><h2 style={{ marginTop: 0 }}>Campaign details and fees</h2><form action={act} className="mc-form"><Hidden what="settings" />
      {[["target", "Creators to complete", k.target], ["weekly_target", "Weekly goal", k.weekly_target], ["payout", "Payout per creator (₹)", k.payout_paise / 100], ["agency_a", "Colatch fee when the client approves (₹)", k.agency_fee_approved_paise / 100], ["agency_c", "Colatch fee when completed (₹)", k.agency_fee_completed_paise / 100], ["vendor_a", "Vendor fee when the client approves (₹)", k.vendor_fee_approved_paise / 100], ["vendor_c", "Vendor fee when completed (₹)", k.vendor_fee_completed_paise / 100]].map(([n, l, v]) => <div className="fld" key={n}><label htmlFor={`ms-${n}`}>{l}</label><input id={`ms-${n}`} name={n} inputMode="numeric" defaultValue={v} /></div>)}
      <div className="fld"><label htmlFor="ms-end">Ends</label><input id="ms-end" name="ends_on" type="date" required defaultValue={k.ends_on} /></div>
      <div className="fld"><label htmlFor="ms-ce">Client approver's email</label><input id="ms-ce" name="client_email" type="email" defaultValue={k.client_email || ""} /><p className="hint">They get an email when creators are waiting, at most once an hour.</p></div>
      <div className="fld"><label htmlFor="ms-b">Brief for creators</label><textarea id="ms-b" name="brief" rows={5} maxLength={4000} defaultValue={k.brief || ""} /></div><button className="btn plum">Save</button></form></Card>
    <Card><h2 style={{ marginTop: 0 }}>Messages</h2><p>{mail.ready ? "Email is on. Creators get updates and reminders." : `Email is not set up yet (missing ${mail.missing.join(", ")}). Messages wait in the outbox and go out once it is.`}</p><p className="hint">The WhatsApp button beside each creator opens a chat with the message already typed, and you press Send. Automatic WhatsApp needs a verified Meta business account and approved templates.</p></Card>
  </>);
}
