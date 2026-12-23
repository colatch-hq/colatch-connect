// A vendor's private page: their registration link and their own creators only. No phone numbers or emails.
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import PublicShell from "../../../_ui/PublicShell";
import { PageHeader, Card, DataTable, Cell, KpiStrip, Section, FilterChips, FilterBar } from "@/components/ui";
import Pager, { pageHref } from "@/components/ui/Pager";
import { MassStyle, StagePill, when } from "@/components/mass/parts";
import { CopyLink } from "@/components/mass/Client";
import { vendorByPortal, listCreators, vendorBoard, STAGES, stageLabel } from "@/lib/net/mass";

export async function generateMetadata({ params }) {
  if (!(await vendorByPortal(params.token))) notFound();
  return { title: "Vendor page", robots: { index: false, follow: false }, referrer: "no-referrer" };
}

export default async function Page({ params, searchParams }) {
  const v = await vendorByPortal(params.token);
  if (!v) notFound();
  const path = `/mc/vendor/${params.token}`;
  const mine = (await vendorBoard(v.campaign_id, { all: true })).find((x) => x.id === v.id);
  const stage = STAGES.includes(searchParams?.stage) ? searchParams.stage : "";
  const p = await listCreators(v.campaign_id, { all: true }, { vendor: v.id, stage, page: searchParams?.page });
  return (
    <PublicShell mode="client" path="/mc/vendor" hero={<PageHeader variant="hero" title={v.title} sub={`${v.name} (${v.code}). Share your registration link. Every creator who registers on it is counted for you.`} />}>
      <MassStyle />
      <Card tone="gold"><h2 style={{ marginTop: 0 }}>Your registration link</h2>
        <p className="mc-pre" style={{ marginBottom: 12 }}>{`https://${headers().get("host")}/mc/join/${v.join_token}`}</p>
        <CopyLink path={`/mc/join/${v.join_token}`} label="Copy registration link" />
        {v.status !== "open" && <p className="hint">Registration is not open right now.</p>}
      </Card>
      <KpiStrip label="Your numbers" items={[
        { label: "Completed", value: mine.completed, foot: v.target ? `of your ${Number(v.target).toLocaleString("en-IN")} target` : undefined, featured: true },
        { label: "Registered", value: mine.registered }, { label: "Client approved", value: mine.approved },
        { label: "Duplicates refused", value: mine.duplicates, foot: "already registered by someone" },
      ]} />
      <Section title="Your creators">
        <FilterBar><FilterChips name="stage" label="Filter by status" current={stage} options={[{ value: "", label: "All" }, ...STAGES.filter((s) => (s !== "policy" || Number(v.needs_policy)) && (s !== "insurer" || Number(v.needs_insurer))).map((s) => ({ value: s, label: stageLabel(s, v) }))]} /></FilterBar>
        <DataTable caption="Your creators" rows={p.rows} empty={{ title: "No creators here yet.", body: "Share your registration link to get started." }} columns={[
          { key: "who", label: "Creator", render: (m) => <Cell title={m.name} sub={`${m.ref} · @${m.handle}`} /> },
          { key: "stage", label: "Status", primary: true, render: (m) => <StagePill stage={m.stage} k={m} /> },
          { key: "why", label: "Reason", render: (m) => (m.stage === "rejected" ? m.reject_reason : m.stage === "dropped" ? m.drop_reason : null) },
          { key: "at", label: "Registered", render: (m) => when(m.created_at) },
        ]} />
        <Pager p={p} noun={["creator", "creators"]} hrefFor={(n) => pageHref(searchParams, n, { path })} />
      </Section>
    </PublicShell>
  );
}
