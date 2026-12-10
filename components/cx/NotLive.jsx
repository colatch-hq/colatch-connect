// Pages for prototype features the app can't run on real data yet. Each one keeps the prototype's title and
// promise, then says plainly what it needs to go live (from the Go-live map). No sample numbers on real accounts.
// The Go-live map and Data sources pages are real: they are this registry, shown in full.
import { PageHead, Card, Kpis, Pill, Empty } from "./parts";
import { PAGES, FEATURES, locate } from "./nav";

const NEED_TONE = (n) => (n.startsWith("Nothing extra") ? "done" : n.startsWith("Meta") ? "soft" : n.startsWith("A signed") ? "gold" : "out");
const STATUS = { "Day one": ["done", "Day one"], "After its dependency": ["soft", "After its dependency"] };
const plain = (n) => n.replace(/^Nothing extra: /, "");

export function pageFor(role, key) {
  return PAGES[role]?.[key] || null;
}

function Needs({ needs }) {
  return <span className="cx-pills" style={{ marginTop: 0 }}>{needs.map((n) => <Pill key={n} tone={NEED_TONE(n)}>{n}</Pill>)}</span>;
}

/** The Go-live map: every prototype feature, what it needs, and whether it can go live on day one. */
export function GoLiveMap() {
  const all = Object.entries(FEATURES);
  const rows = all.filter(([, f]) => !f.extra);
  const extra = all.filter(([, f]) => f.extra);
  const day1 = rows.filter(([, f]) => f.status === "Day one").length;
  const meta = rows.filter(([, f]) => f.needs.some((n) => n.startsWith("Meta"))).length;
  const partner = rows.filter(([, f]) => f.needs.includes("A signed partner")).length;
  return <>
    <Kpis label="Go-live map" items={[
      { feat: true, label: "Features", value: rows.length, foot: "in the prototype", icon: "spark" },
      { label: "Ready on day one", value: day1, foot: "Colatch's own data", icon: "spark" },
      { label: "Need the Meta app", value: meta, foot: "one approval unlocks all", icon: "spark" },
      { label: "Need a partner", value: partner, foot: "payments, e-sign, data, store", icon: "spark" },
    ]} />
    <Card title="Feature by feature" flush>
      <div className="cx-tw"><table className="cx-dt cards">
        <thead><tr><th>Feature</th><th>Needs</th><th>Status</th></tr></thead>
        <tbody>{rows.map(([name, f]) => (
          <tr key={name}><td className="first"><b>{name}</b></td><td data-l="Needs"><Needs needs={f.needs} /></td><td><Pill tone={STATUS[f.status]?.[0] || "soft"}>{f.status}</Pill></td></tr>
        ))}</tbody>
      </table></div>
    </Card>
    <Card title="Other screens in the prototype" flush extra={<span className="cx-muted cx-small">Not on the map yet, same rule</span>}>
      <div className="cx-tw"><table className="cx-dt cards">
        <thead><tr><th>Screen</th><th>Needs</th><th>Status</th></tr></thead>
        <tbody>{extra.map(([name, f]) => (
          <tr key={name}><td className="first"><b>{name}</b></td><td data-l="Needs"><Needs needs={f.needs} /></td><td><Pill tone={STATUS[f.status]?.[0] || "soft"}>{f.status}</Pill></td></tr>
        ))}</tbody>
      </table></div>
    </Card>
  </>;
}

/** Data sources: the same registry grouped by the kind of source each feature depends on. */
export function DataSources() {
  const kinds = {};
  for (const [name, f] of Object.entries(FEATURES)) for (const n of f.needs) (kinds[n] ||= []).push(name);
  return (
    <Card title="Kinds of source">
      <div className="cx-list">{Object.entries(kinds).sort((a, b) => b[1].length - a[1].length).map(([k, list]) => (
        <div className="cx-li" key={k}><div className="cx-grow"><b>{plain(k)}</b><small>{list.join(" · ")}</small></div><span className="cx-amt">{list.length}</span></div>
      ))}</div>
    </Card>
  );
}

export default function NotLive({ role, slug }) {
  const p = pageFor(role, slug);
  if (!p) return null;
  const f = FEATURES[p.feature] || { needs: [], status: "After its dependency" };
  const { hub } = locate(role, slug);
  const real = (hub?.tabs || []).filter((t) => !t.href.includes("/f/"));
  if (slug === "go-live") return <><PageHead eyebrow={hub?.label} title={p.title} sub={p.sub} /><GoLiveMap /></>;
  if (slug === "data-sources") return <><PageHead eyebrow={hub?.label} title={p.title} sub={p.sub} /><DataSources /></>;
  return <>
    <PageHead eyebrow={hub?.label} title={p.title} sub={p.sub} />
    <div className="cx-grid">
      <div className="cx-stack">
        <Card title="Not live yet" extra={<Pill tone={STATUS[f.status]?.[0] || "soft"}>{f.status}</Pill>}>
          <p style={{ margin: "0 0 14px" }}>{f.status === "Day one"
            ? <>This runs on data Colatch already records, so it can go live without waiting on anyone. It isn't built in the app yet.</>
            : <>This goes live once what it depends on is in place. Until then there's nothing real to show here, so this page shows no numbers.</>}</p>
          <p className="cx-small cx-muted" style={{ margin: "0 0 8px" }}>What <b>{p.feature}</b> needs</p>
          <Needs needs={f.needs} />
        </Card>
      </div>
      <div className="cx-stack">
        {real.length > 0 && <Card title="Live today">
          <div className="cx-list">{real.map((t) => <a key={t.key} className="cx-li" href={t.href}><div className="cx-grow"><b>{t.label}</b></div><span className="cx-end" aria-hidden="true">›</span></a>)}</div>
        </Card>}
        {pageFor(role, "go-live") && <Card title="Every feature's path">
          <p className="cx-small cx-muted" style={{ margin: 0 }}>The Go-live map lists all {Object.values(FEATURES).filter((x) => !x.extra).length} features and exactly what each one needs.</p>
          <p style={{ margin: "10px 0 0" }}><a className="cx-link" href={`/${role}/f/go-live`}>Open the Go-live map →</a></p>
        </Card>}
      </div>
    </div>
  </>;
}
