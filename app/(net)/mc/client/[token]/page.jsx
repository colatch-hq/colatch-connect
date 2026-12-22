// The client's approval page: approve or reject many creators at once. Contact details are never shown here.
import { notFound, redirect } from "next/navigation";
import PublicShell from "../../../_ui/PublicShell";
import Flash, { flashUrl } from "../../../_ui/flash";
import { PageHeader, DataTable, Cell, Section, FilterChips, FilterBar } from "@/components/ui";
import Pager, { pageHref } from "@/components/ui/Pager";
import { MassStyle, StagePill, people } from "@/components/mass/parts";
import { PickAll } from "@/components/mass/Client";
import { campaignByClient, clientStep, listCreators, stageCounts, profileLink, MassError } from "@/lib/net/mass";
import { sendSoon } from "@/lib/net/massSend";
import { compact } from "@/lib/net/creators";
import { logError } from "@/lib/net/security";

export async function generateMetadata({ params }) {
  if (!(await campaignByClient(params.token))) notFound();
  return { title: "Approve creators", robots: { index: false, follow: false }, referrer: "no-referrer" };
}

async function decide(fd) {
  "use server";
  const token = String(fd.get("t") ?? "");
  const k = await campaignByClient(token);
  if (!k) notFound();
  const here = `/mc/client/${encodeURIComponent(token)}`;
  const step = String(fd.get("step") ?? "");
  let r;
  try { r = await clientStep(k.id, step, fd.getAll("ids"), fd.get("reason")); }
  catch (e) {
    if (!(e instanceof MassError)) await logError("mass.client", e, { campaign: k.id });
    redirect(flashUrl(here, "err", e instanceof MassError ? e.message : "Something went wrong and nothing was saved. Try again."));
  }
  sendSoon();
  redirect(flashUrl(here, "ok", `${people(r.changed)} ${step === "approve" ? "approved" : "rejected"}.${r.skipped ? ` ${r.skipped} skipped because they were already decided.` : ""}`));
}

const SHOW = [["client", "Waiting for you"], ["approved", "Approved"], ["rejected", "Rejected"]];
export default async function Page({ params, searchParams }) {
  const k = await campaignByClient(params.token);
  if (!k) notFound();
  const all = { all: true };
  const c = await stageCounts(k.id, all);
  const show = SHOW.some(([s]) => s === searchParams?.show) ? searchParams.show : "client";
  const p = await listCreators(k.id, all, { show, page: searchParams?.page, size: 100 });
  const approved = await listCreators(k.id, all, { show: "approved", size: 1 });
  const canDecide = show === "client" && k.status !== "closed" && p.total > 0;
  return (
    <PublicShell mode="client" path="/mc/client" hero={<PageHeader variant="hero" eyebrow={k.client || "Client approval"} title={k.title}
      sub="Open a profile to check it, tick the creators you want, then approve them together."
      meta={[{ label: "Waiting for you", value: c.client }, { label: "Approved", value: approved.total }, { label: "Completed", value: c.completed + c.paid }]} />}>
      <MassStyle />
      <Flash sp={searchParams} />
      <Section title="Creators">
        <FilterBar><FilterChips name="show" label="Filter creators" current={show} options={SHOW.map(([value, label]) => ({ value, label, count: value === "client" ? c.client : value === "approved" ? approved.total : undefined }))} /></FilterBar>
        {canDecide && <form id="mc-decide" action={decide} className="mc-bulk">
          <input type="hidden" name="t" value={params.token} />
          <PickAll form="mc-decide" />
          <input name="reason" maxLength={300} placeholder="Reason (needed to reject)" aria-label="Reason, needed to reject" />
          <button className="btn plum" name="step" value="approve">Approve selected</button>
          <button className="btn" name="step" value="decline">Reject selected</button>
        </form>}
        <DataTable caption="Creators" rows={p.rows} empty={{ title: show === "client" ? "Nothing is waiting for you." : "No creators here yet.", body: show === "client" ? "The Colatch team sends the next batch here after checking the profiles." : undefined }} columns={[
          ...(canDecide ? [{ key: "tick", label: "Select", render: (m) => <label className="mc-tick"><input type="checkbox" name="ids" value={m.id} form="mc-decide" aria-label={`Select ${m.name}`} /> <Cell title={m.name} sub={m.ref} /></label> }] : [{ key: "who", label: "Creator", render: (m) => <Cell title={m.name} sub={m.ref} /> }]),
          { key: "profile", label: "Profile", primary: true, render: (m) => <a className="link" href={profileLink(m.platform, m.handle)} target="_blank" rel="noopener noreferrer nofollow">@{m.handle} ↗</a> },
          { key: "followers", label: "Followers", num: true, render: (m) => compact(m.followers) },
          { key: "category", label: "Topic" },
          { key: "city", label: "City", render: (m) => [m.city, m.state].filter(Boolean).join(", ") },
          { key: "language", label: "Language" },
          ...(show !== "client" ? [{ key: "stage", label: "Status", render: (m) => <StagePill stage={m.stage} /> }] : []),
          ...(show === "rejected" ? [{ key: "reject_reason", label: "Reason" }] : []),
        ]} />
        <Pager p={p} noun={["creator", "creators"]} hrefFor={(n) => pageHref(searchParams, n, { path: `/mc/client/${params.token}` })} />
      </Section>
      <p className="hint">Follower counts are given by the creators. This link is private: anyone who has it can approve creators.</p>
    </PublicShell>
  );
}
