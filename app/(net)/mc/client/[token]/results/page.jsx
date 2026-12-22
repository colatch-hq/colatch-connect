// The client's results report. Only measured numbers; no creator contact details, payouts or vendor costs.
import { notFound } from "next/navigation";
import PublicShell from "../../../../_ui/PublicShell";
import { PageHeader, DataTable, Cell, Section, KpiStrip } from "@/components/ui";
import { MassStyle, when } from "@/components/mass/parts";
import { campaignByClient } from "@/lib/net/mass";
import { results } from "@/lib/net/massResults";

export async function generateMetadata({ params }) {
  if (!(await campaignByClient(params.token))) notFound();
  return { title: "Campaign results", robots: { index: false, follow: false }, referrer: "no-referrer" };
}
const n = (x) => Number(x).toLocaleString("en-IN");
export default async function Page({ params }) {
  const k = await campaignByClient(params.token);
  if (!k) notFound();
  const r = await results(k.id);
  const flow = [["Registered", r.registered], ["Approved by you", r.approved], ["Posted", r.posted], ["Post checked by Colatch", r.checked], ["Completed", r.completed]];
  const labels = r.labelled + r.unlabelled;
  return (
    <PublicShell mode="client" path="/mc/client" hero={<PageHeader variant="hero" eyebrow={k.client || "Campaign results"} title={k.title} sub={`Results from ${k.starts_on} to ${k.ends_on}`}
      meta={[{ label: "Completed", value: n(r.completed) }, { label: "Target", value: n(k.target) }, { label: "Views", value: r.with_views ? n(r.views) : "Not measured yet" }]} />}>
      <MassStyle />
      <KpiStrip items={[
        { label: "Views", ...(r.with_views ? { value: r.views, foot: `from ${n(r.with_views)} posts`, featured: true } : { empty: "Not measured yet" }) },
        { label: "Likes", ...(r.measured ? { value: r.likes } : { empty: "Not measured yet" }) },
        { label: "Comments", ...(r.measured ? { value: r.comments } : { empty: "Not measured yet" }) },
        { label: "Typical post", ...(r.median != null ? { value: r.median, foot: "views, the middle one" } : { empty: "Not measured yet" }) },
      ]} />
      <Section title="Delivery"><DataTable caption="Delivery" rows={flow.map(([label, v]) => ({ label, v }))} columns={[{ key: "label", label: "Step" }, { key: "v", label: "Creators", num: true, primary: true, render: (x) => n(x.v) }]} /></Section>
      <Section title="Most viewed posts"><DataTable caption="Most viewed posts" rows={r.top} empty={{ title: "No views yet.", body: "Posts are read about a day, a week and a month after they go live." }} columns={[
        { key: "who", label: "Creator", render: (m) => <Cell title={m.name} sub={`@${m.handle}`} /> }, { key: "views", label: "Views", num: true, primary: true, render: (m) => n(m.views) },
        { key: "likes", label: "Likes", num: true, render: (m) => (m.likes == null ? "Hidden" : n(m.likes)) }, { key: "comments", label: "Comments", num: true, render: (m) => (m.comments == null ? "—" : n(m.comments)) },
        { key: "live_url", label: "Post", render: (m) => <a className="link" href={m.live_url} target="_blank" rel="noopener noreferrer nofollow">Open ↗</a> }]} /></Section>
      <p className="hint">{n(r.measured)} of {n(r.checked)} checked posts are measured{r.last_at ? `, last on ${when(r.last_at)}` : ""}. {r.checked > r.measured ? "Posts we couldn't read are left out of the totals, not counted as zero. " : ""}Numbers come from Instagram and YouTube. Instagram gives views for Reels only.{labels ? ` An ad label was found in the caption of ${n(r.labelled)} of ${n(labels)} posts.` : ""}</p>
      <p><a className="btn" href={`/mc/client/${encodeURIComponent(params.token)}`}>Back to creators</a></p>
    </PublicShell>
  );
}
