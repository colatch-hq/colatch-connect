// Intelligence pages from deal history: Account health, Relationship Graph and Campaign DNA (Campaign Memory).
import { PageHead, Kpis, Card, Pill, WhoCell, Li, Bars, Empty } from "../parts";
import { inrFull, day } from "@/components/team/labels";
import { inrShort, ageText } from "@/lib/net/dashboard";
import { scopedDeals, rows, nameOf, num, when } from "./scope";

const DAY = 864e5;
const OK = ["confirmed", "live", "paid"];

/** Brand accounts and creators, each with the signals that say an account needs attention. */
export async function AccountHealth() {
  const now = Date.now();
  const [brands, deals, disputes, ratings] = await Promise.all([
    rows(`SELECT b.id, b.name, b.company, b.email_verified_at, b.disabled_at, b.last_login_at, b.created_at,
            (SELECT COUNT(*) FROM campaigns c WHERE c.brand_account_id = b.id) AS camps FROM brand_accounts b ORDER BY b.created_at DESC LIMIT 500`),
    scopedDeals({ role: "team" }),
    rows("SELECT deal_id, status FROM disputes"),
    rows("SELECT deal_id, by_side, stars FROM ratings"),
  ]);
  const openDisp = new Set(disputes.filter((x) => x.status === "open").map((x) => x.deal_id));
  const rate = {}; for (const r of ratings) (rate[r.deal_id] ||= []).push(r);
  const today = now - (now % DAY);
  const late = (d) => d.stage === "confirmed" && !d.post_url && when(d.go_live_date) != null && when(d.go_live_date) < today;
  const brandRows = brands.map((b) => {
    const ds = deals.filter((d) => d.brand_account_id === b.id);
    const act = ds.filter((d) => OK.includes(d.stage));
    const unfunded = act.filter((d) => d.pay_status === "unfunded" && d.stage === "confirmed");
    const disp = ds.filter((d) => openDisp.has(d.id)).length;
    const stars = ds.flatMap((d) => (rate[d.id] || []).filter((r) => r.by_side === "creator").map((r) => num(r.stars)));
    const avg = stars.length ? stars.reduce((a, x) => a + x, 0) / stars.length : null;
    const seen = when(b.last_login_at);
    const quiet = seen == null || now - seen > 30 * DAY;
    const flags = [];
    if (b.disabled_at) flags.push("Disabled");
    if (disp) flags.push(`${disp} open ${disp === 1 ? "dispute" : "disputes"}`);
    if (unfunded.length) flags.push(`${unfunded.length} unfunded`);
    if (avg != null && avg < 3.5) flags.push(`rated ${avg.toFixed(1)}★`);
    if (quiet && act.length) flags.push("no login in 30 days");
    if (!b.email_verified_at && num(b.camps)) flags.push("email not verified");
    const tone = b.disabled_at || disp || (avg != null && avg < 3) ? "bad" : flags.length ? "gold" : "done";
    return { ...b, n: ds.length, act: act.length, spend: act.reduce((a, d) => a + num(d.fee), 0), avg, seen, flags, tone };
  }).filter((b) => b.flags.length || num(b.camps) || b.n).sort((a, b) => ({ bad: 0, gold: 1, done: 2 }[a.tone] - { bad: 0, gold: 1, done: 2 }[b.tone]) || b.spend - a.spend);
  const byCreator = new Map();
  for (const d of deals) {
    if (!d.creator_id) continue;
    if (!byCreator.has(d.creator_id)) byCreator.set(d.creator_id, { id: d.creator_id, name: nameOf(d), handle: d.handle, photo: d.profile_pic, n: 0, done: 0, late: 0, cancelled: 0, disp: 0, stars: [] });
    const c = byCreator.get(d.creator_id);
    c.n++; if (["live", "paid"].includes(d.stage)) c.done++; if (late(d)) c.late++; if (d.stage === "cancelled") c.cancelled++; if (openDisp.has(d.id)) c.disp++;
    for (const r of rate[d.id] || []) if (r.by_side === "brand") c.stars.push(num(r.stars));
  }
  const creators = [...byCreator.values()].map((c) => {
    const avg = c.stars.length ? c.stars.reduce((a, x) => a + x, 0) / c.stars.length : null;
    const flags = [];
    if (c.late) flags.push(`${c.late} late ${c.late === 1 ? "post" : "posts"}`);
    if (c.disp) flags.push(`${c.disp} open ${c.disp === 1 ? "dispute" : "disputes"}`);
    if (c.cancelled >= 2) flags.push(`${c.cancelled} cancelled`);
    if (avg != null && avg < 3.5) flags.push(`rated ${avg.toFixed(1)}★`);
    return { ...c, avg, flags, tone: c.disp || (avg != null && avg < 3) ? "bad" : flags.length ? "gold" : "done" };
  }).filter((c) => c.flags.length).sort((a, b) => b.flags.length - a.flags.length || b.late - a.late);
  const watch = brandRows.filter((b) => b.tone !== "done");
  return <>
    <PageHead title="Account health" sub="Brands and creators that need a nudge: unfunded deals, open disputes, late posts, low ratings and accounts that went quiet." />
    <Kpis items={[
      { feat: true, label: "Active brand accounts", value: brandRows.length, foot: `${brands.length} accounts in all, ${brandRows.filter((b) => b.act).length} with agreed deals` },
      { label: "Brands to watch", value: watch.length, foot: `${brandRows.filter((b) => b.tone === "bad").length} at risk` },
      { label: "Creators to watch", value: creators.length, foot: "late, disputed or low-rated" },
      { label: "Open disputes", value: openDisp.size, foot: "across all deals", href: "/team/disputes" },
    ]} />
    <Card title="Brand accounts" flush>
      {brandRows.length ? <div className="cx-tw"><table className="cx-dt cards">
        <thead><tr><th>Brand</th><th>Health</th><th>Campaigns</th><th>Agreed deals</th><th>Spend</th><th>Creator rating</th><th>Last seen</th></tr></thead>
        <tbody>{brandRows.map((b) => (
          <tr key={b.id}>
            <td className="first"><WhoCell name={b.company || b.name || "Brand"} sub={b.company && b.name ? b.name : null} square /></td>
            <td data-l="Health"><Pill tone={b.tone}>{b.tone === "done" ? "Healthy" : b.tone === "bad" ? "At risk" : "Watch"}</Pill>{b.flags.length > 0 && <div className="cx-small cx-muted">{b.flags.join(" · ")}</div>}</td>
            <td data-l="Campaigns">{num(b.camps)}</td>
            <td data-l="Agreed deals">{b.act}</td>
            <td data-l="Spend">{inrFull(b.spend)}</td>
            <td data-l="Creator rating">{b.avg != null ? `${b.avg.toFixed(1)}★` : "—"}</td>
            <td data-l="Last seen">{b.seen ? `${ageText(b.seen, now)} ago` : "Never"}</td>
          </tr>
        ))}</tbody>
      </table></div> : <Empty>No brand accounts yet.</Empty>}
    </Card>
    <Card title="Creators to watch">
      {creators.length ? <div className="cx-list">{creators.slice(0, 30).map((c) => (
        <Li key={c.id} href={`/team/creators/${c.id}`}><WhoCell name={c.name} sub={`${c.done} delivered of ${c.n}${c.avg != null ? ` · ${c.avg.toFixed(1)}★ from brands` : ""}`} photo={c.photo} /><span className="cx-end"><span className="cx-small cx-muted">{c.flags.join(" · ")}</span><Pill tone={c.tone}>{c.tone === "bad" ? "At risk" : "Watch"}</Pill></span></Li>
      ))}</div> : <Empty>Every creator is on time, with no open disputes or low ratings.</Empty>}
    </Card>
  </>;
}

/** Who has worked with whom: brands and creators joined by deals, repeat pairs and the busiest connectors. */
export async function RelationshipGraph() {
  const deals = (await scopedDeals({ role: "team" })).filter((d) => OK.includes(d.stage) && d.creator_id);
  const pairs = new Map(), brands = new Map(), creators = new Map();
  for (const d of deals) {
    const b = d.brand || "Brand", k = `${b}|${d.creator_id}`;
    if (!pairs.has(k)) pairs.set(k, { brand: b, cid: d.creator_id, name: nameOf(d), photo: d.profile_pic, n: 0, fee: 0, last: null });
    const p = pairs.get(k); p.n++; p.fee += num(d.fee); p.last = Math.max(p.last ?? 0, when(d.updated_at) ?? when(d.created_at) ?? 0);
    (brands.get(b) || brands.set(b, { name: b, cs: new Set(), fee: 0 }).get(b)).cs.add(d.creator_id); brands.get(b).fee += num(d.fee);
    (creators.get(d.creator_id) || creators.set(d.creator_id, { id: d.creator_id, name: nameOf(d), photo: d.profile_pic, bs: new Set(), fee: 0 }).get(d.creator_id)).bs.add(b);
    creators.get(d.creator_id).fee += num(d.fee);
  }
  const P = [...pairs.values()], repeat = P.filter((p) => p.n > 1).sort((a, b) => b.n - a.n || b.fee - a.fee);
  const topB = [...brands.values()].sort((a, b) => b.cs.size - a.cs.size || b.fee - a.fee).slice(0, 8);
  const topC = [...creators.values()].sort((a, b) => b.bs.size - a.bs.size || b.fee - a.fee).slice(0, 10);
  // The graph: the busiest brands on the left, the busiest creators on the right, a line per pair (thicker for repeat work).
  const W = 1000, H = Math.max(220, Math.max(topB.length, topC.length) * 34 + 20);
  const yB = (i) => 20 + (i + 0.5) * ((H - 40) / Math.max(1, topB.length)), yC = (i) => 20 + (i + 0.5) * ((H - 40) / Math.max(1, topC.length));
  const lines = P.map((p) => ({ p, bi: topB.findIndex((b) => b.name === p.brand), ci: topC.findIndex((c) => c.id === p.cid) })).filter((x) => x.bi >= 0 && x.ci >= 0);
  const short = (s, n = 22) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
  return <>
    <PageHead title="Relationship Graph" sub="Who has worked with whom on Colatch. Repeat pairs are the relationships worth protecting and pitching again." />
    <Kpis items={[
      { feat: true, label: "Connections", value: P.length, foot: "brand and creator pairs with an agreed deal" },
      { label: "Repeat pairs", value: repeat.length, foot: P.length ? `${Math.round((repeat.length / P.length) * 100)}% came back for more` : "—" },
      { label: "Brands", value: brands.size, foot: "with at least one agreed deal" },
      { label: "Creators", value: creators.size, foot: `${[...creators.values()].filter((c) => c.bs.size > 1).length} work with 2+ brands` },
    ]} />
    <Card title="Top brands and creators">
      {lines.length ? <div className="cx-chart"><svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Brands linked to the creators they worked with">
        {lines.map(({ p, bi, ci }, i) => <path key={i} d={`M300 ${yB(bi)} C 500 ${yB(bi)}, 500 ${yC(ci)}, 700 ${yC(ci)}`} fill="none" stroke={p.n > 1 ? "var(--bar-hi)" : "var(--bar)"} strokeWidth={Math.min(6, 1 + p.n)} opacity={p.n > 1 ? 0.9 : 0.55}><title>{`${p.brand} × ${p.name}: ${p.n} ${p.n === 1 ? "deal" : "deals"}`}</title></path>)}
        {topB.map((b, i) => <g key={b.name}><circle cx="300" cy={yB(i)} r="5" fill="var(--accent)" /><text x="288" y={yB(i) + 4} textAnchor="end" style={{ fill: "var(--ink)", fontSize: 13 }}>{short(b.name)}</text></g>)}
        {topC.map((c, i) => <g key={c.id}><circle cx="700" cy={yC(i)} r="5" fill="var(--bar-hi)" /><text x="712" y={yC(i) + 4} style={{ fill: "var(--ink)", fontSize: 13 }}>{short(c.name)}</text></g>)}
      </svg><div className="cx-legend"><span style={{ "--k": "var(--bar-hi)" }}>Repeat work</span><span style={{ "--k": "var(--bar)" }}>One deal</span></div></div> : <Empty title="No connections yet.">The graph fills in as brands and creators agree deals.</Empty>}
    </Card>
    <div className="cx-two">
      <Card title="Repeat pairs">
        {repeat.length ? <div className="cx-list">{repeat.slice(0, 15).map((p) => (
          <Li key={p.brand + p.cid} href={`/team/creators/${p.cid}`}><WhoCell name={p.name} sub={`with ${p.brand}${p.last ? ` · last ${day(new Date(p.last))}` : ""}`} photo={p.photo} /><span className="cx-end"><span className="cx-small cx-muted">{inrShort(p.fee)}</span><Pill tone="solid">{p.n} deals</Pill></span></Li>
        ))}</div> : <Empty>No brand has booked the same creator twice yet.</Empty>}
      </Card>
      <Card title="Creators who work with the most brands">
        {topC.length ? <Bars label="Brands per creator" rows={topC.map((c) => ({ label: short(c.name, 24), n: c.bs.size, value: `${c.bs.size} · ${inrShort(c.fee)}` }))} /> : <Empty>No agreed deals yet.</Empty>}
      </Card>
    </div>
  </>;
}

/** What worked before: delivered deals grouped by creator niche and size, with views against plan and cost per view. */
export async function CampaignDNA({ who }) {
  const brand = who.role === "brand";
  const done = (await scopedDeals(who, "AND d.stage IN ('live','paid')")).filter((d) => num(d.actual_views) > 0);
  const group = (keyOf) => {
    const m = new Map();
    for (const d of done) {
      const k = keyOf(d) || "Other";
      if (!m.has(k)) m.set(k, { k, n: 0, views: 0, exp: 0, fee: 0, eng: 0, orders: 0 });
      const g = m.get(k); g.n++; g.views += num(d.actual_views); g.exp += num(d.expected_views); g.fee += num(d.fee); g.eng += num(d.likes) + num(d.comments); g.orders += num(d.orders);
    }
    return [...m.values()].map((g) => ({ ...g, cpv: g.views ? g.fee / g.views : null, hit: g.exp ? g.views / g.exp : null, er: g.views ? g.eng / g.views : null })).sort((a, b) => b.n - a.n);
  };
  const cap = (s) => String(s || "").replace(/[_-]+/g, " ").replace(/^\w/, (c) => c.toUpperCase());
  const size = (f) => { f = num(f); return !f ? "Unknown size" : f < 1e4 ? "Nano (under 10K)" : f < 1e5 ? "Micro (10K–100K)" : f < 5e5 ? "Mid (100K–500K)" : f < 1e6 ? "Macro (500K–1M)" : "Mega (1M+)"; };
  const niches = group((d) => cap(String(d.niche || d.camp_niche || "").split(/[,;|]/)[0].trim()));
  const sizes = group((d) => size(d.followers));
  const formats = group((d) => cap(String(d.deliverable || "").split(/[,;(]/)[0].trim()));
  const ranked = niches.filter((g) => g.cpv != null && g.n >= 2).sort((a, b) => a.cpv - b.cpv);
  const best = ranked[0], beat = niches.filter((g) => g.hit != null && g.n >= 2).sort((a, b) => b.hit - a.hit)[0];
  const tv = done.reduce((a, d) => a + num(d.actual_views), 0), tf = done.reduce((a, d) => a + num(d.fee), 0);
  const cpv = (x) => (x == null ? "—" : "₹" + x.toFixed(2));
  const Table = ({ title, list }) => (
    <Card title={title} flush>
      {list.length ? <div className="cx-tw"><table className="cx-dt cards">
        <thead><tr><th>{title.replace(/^By /, "").replace(/^\w/, (c) => c.toUpperCase())}</th><th>Deals</th><th>Views</th><th>vs plan</th><th>CPV</th><th>Engagement</th></tr></thead>
        <tbody>{list.slice(0, 12).map((g) => (
          <tr key={g.k}><td className="first"><b>{g.k}</b></td><td data-l="Deals">{g.n}</td><td data-l="Views">{g.views.toLocaleString("en-IN")}</td>
            <td data-l="vs plan">{g.hit != null ? <Pill tone={g.hit >= 1 ? "done" : g.hit >= 0.7 ? "gold" : "out"}>{Math.round(g.hit * 100)}%</Pill> : "—"}</td>
            <td data-l="CPV">{cpv(g.cpv)}</td><td data-l="Engagement">{g.er != null ? (g.er * 100).toFixed(1) + "%" : "—"}</td></tr>
        ))}</tbody>
      </table></div> : <Empty>Nothing delivered yet.</Empty>}
    </Card>
  );
  return <>
    <PageHead title={brand ? "Campaign Memory" : "Campaign DNA"} sub={brand ? "What worked in your past campaigns, so the next brief starts from evidence: which kinds of creators and formats beat their plan, and at what cost per view." : "What worked across every delivered deal: which niches, creator sizes and formats beat their plan, and at what cost per view."} />
    <Kpis items={[
      { feat: true, label: "Delivered deals", value: done.length, foot: "live posts with tracked views" },
      { label: "Cost per view", value: tv ? cpv(tf / tv) : "—", foot: `${inrShort(tf)} for ${tv.toLocaleString("en-IN")} views`, title: inrFull(tf) },
      { label: "Cheapest niche", value: best ? best.k : "—", foot: best ? `${cpv(best.cpv)} per view over ${best.n} deals` : "needs 2+ deals in a niche" },
      { label: "Beat the plan most", value: beat ? beat.k : "—", foot: beat ? `${Math.round(beat.hit * 100)}% of planned views` : "needs planned views" },
    ]} />
    <Table title="By niche" list={niches} />
    <div className="cx-two"><Table title="By creator size" list={sizes} /><Table title="By format" list={formats} /></div>
    {brand && <p className="cx-small cx-muted">Built only from your own campaigns. <a href="/brief">Start a brief</a> with what worked.</p>}
  </>;
}
