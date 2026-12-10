// Money Flow, Invoices (payment records) and Results, from the payment ledger and the tracked deals.
import { PageHead, Kpis, Card, Pill, WhoCell, Li, Bars, ColChart, Empty } from "../parts";
import { inrFull, day } from "@/components/team/labels";
import { inrShort, monthSeries, LEDGER_LABEL } from "@/lib/net/dashboard";
import { scopeSql, scopedDeals, rows, dealHref, nameOf, num, PAY, PAY_TONE } from "./scope";

const rupees = (paise) => num(paise) / 100;
const ACTIVE = ["confirmed", "live", "paid"];

/** Ledger rows the viewer may see. A creator only sees payouts on their own deals. */
async function ledger(who) {
  const s = scopeSql(who);
  const kinds = who.role === "creator" ? "AND l.kind = 'creator_payout_sent'" : "";
  return rows(
    `SELECT l.id, l.at, l.kind, l.amount_paise, l.tds_paise, l.utr, l.method, l.note, l.deal_id, COALESCE(l.campaign_id, d.campaign_id) AS campaign_id,
       c.title AS camp, COALESCE(d.brand, c.client_company, c.brand) AS brand, c.share_token, cr.name, cr.handle, cr.profile_pic
     FROM finance_ledger l LEFT JOIN creator_deals d ON d.id = l.deal_id
     LEFT JOIN campaigns c ON c.id = COALESCE(l.campaign_id, d.campaign_id) LEFT JOIN creators cr ON cr.id = d.creator_id
     WHERE ${s.where} ${kinds} ORDER BY l.at DESC LIMIT 2000`, ...s.bind
  );
}

function payStages(deals) {
  const by = {};
  for (const d of deals) if (ACTIVE.includes(d.stage)) { const k = d.pay_status || "unfunded"; (by[k] ||= { n: 0, fee: 0 }); by[k].n++; by[k].fee += num(d.fee); }
  return ["unfunded", "funded", "released", "paid", "refunded"].filter((k) => by[k]).map((k) => ({ label: `${PAY[k]} (${by[k].n})`, n: by[k].fee, value: inrShort(by[k].fee) }));
}

function LedgerTable({ list, role }) {
  if (!list.length) return <Empty title="No payments recorded yet.">Every payment in and out shows here with its bank reference once it is recorded.</Empty>;
  return <div className="cx-tw"><table className="cx-dt cards">
    <thead><tr><th>Date</th><th>What</th><th>Campaign</th><th>Amount</th><th>Reference</th></tr></thead>
    <tbody>{list.map((l) => (
      <tr key={l.id}>
        <td className="first">{day(l.at)}</td>
        <td data-l="What"><Pill tone={l.kind === "brand_payment_received" ? "done" : l.kind === "brand_refund_sent" ? "bad" : l.kind === "creator_payout_sent" ? "gold" : "soft"}>{LEDGER_LABEL[l.kind] || l.kind}</Pill>{role !== "creator" && l.kind === "creator_payout_sent" && (l.name || l.handle) && <div className="cx-small cx-muted">{nameOf(l)}</div>}</td>
        <td data-l="Campaign">{l.deal_id && role !== "brand" ? <a href={dealHref(role, { id: l.deal_id, share_token: l.share_token })}>{l.camp || "Deal"}</a> : l.camp || "—"}<div className="cx-small cx-muted">{l.brand}</div></td>
        <td data-l="Amount"><b>{inrFull(rupees(l.amount_paise))}</b>{num(l.tds_paise) > 0 && <div className="cx-small cx-muted">TDS {inrFull(rupees(l.tds_paise))}</div>}</td>
        <td data-l="Reference" className="cx-small">{l.utr || "—"}{l.method && <div className="cx-muted">{l.method}</div>}</td>
      </tr>
    ))}</tbody>
  </table></div>;
}

/** Where the money is: paid in, held, paid out and refunded, plus deals by payment stage. */
export async function MoneyFlow({ who }) {
  const [list, deals] = await Promise.all([ledger(who), scopedDeals(who)]);
  const now = Date.now();
  const sum = (k) => list.filter((l) => l.kind === k).reduce((a, l) => a + rupees(l.amount_paise), 0);
  const stages = payStages(deals);
  const active = deals.filter((d) => ACTIVE.includes(d.stage));
  const feeBy = (k) => active.filter((d) => (d.pay_status || "unfunded") === k).reduce((a, d) => a + num(d.fee), 0);
  if (who.role === "creator") {
    const paidOut = sum("creator_payout_sent");
    const tds = list.reduce((a, l) => a + rupees(l.tds_paise), 0);
    const ser = monthSeries(list.map((l) => ({ at: l.at, amount: rupees(l.amount_paise) })), now, 12);
    return <>
      <PageHead title="Money Flow" sub="Where every rupee of your deals is: waiting for the brand, held safely by Colatch, approved, or in your bank." />
      <Kpis items={[
        { feat: true, label: "Held for you", value: inrShort(feeBy("funded") + feeBy("released")), foot: "brand has paid Colatch", title: inrFull(feeBy("funded") + feeBy("released")) },
        { label: "Waiting for the brand", value: inrShort(feeBy("unfunded")), foot: "deal agreed, not funded yet" },
        { label: "Paid to you", value: inrShort(paidOut), foot: `${list.length} ${list.length === 1 ? "payout" : "payouts"}`, title: inrFull(paidOut) },
        { label: "TDS deducted", value: inrShort(tds), foot: "claim it in your tax return" },
      ]} />
      <div className="cx-two">
        <Card title="Your deals by payment stage">{stages.length ? <Bars rows={stages} label="Deal fees by payment stage" /> : <Empty>No agreed deals yet.</Empty>}</Card>
        <Card title="Payouts by month"><ColChart data={ser.months.map((m) => ({ label: m.label, v: m.total }))} fmt={(v) => inrShort(v)} label="Payouts by month" empty="Payouts show here once you are paid." /></Card>
      </div>
      <Card title="Latest payouts" flush extra={<a className="cx-small" href="/creator/f/invoices">All payouts ›</a>}><LedgerTable list={list.slice(0, 25)} role="creator" /></Card>
    </>;
  }
  const paidIn = sum("brand_payment_received"), paidOut = sum("creator_payout_sent"), refunds = sum("brand_refund_sent"), adj = sum("adjustment");
  const held = paidIn - paidOut - refunds + adj;
  const ser = monthSeries(list.filter((l) => l.kind === "brand_payment_received").map((l) => ({ at: l.at, amount: rupees(l.amount_paise) })), now, 12);
  const out = monthSeries(list.filter((l) => l.kind === "creator_payout_sent").map((l) => ({ at: l.at, amount: rupees(l.amount_paise) })), now, 12);
  const brand = who.role === "brand";
  return <>
    <PageHead title="Money Flow" sub={brand ? "What you paid, what Colatch is holding for your creators, what has gone out to them and what came back." : "Every rupee through Colatch: paid in by brands, held, paid out to creators and refunded."} />
    <Kpis items={[
      { feat: true, label: brand ? "You paid" : "Paid in by brands", value: inrShort(paidIn), foot: `${list.filter((l) => l.kind === "brand_payment_received").length} payments`, title: inrFull(paidIn) },
      { label: "Held by Colatch", value: inrShort(held), foot: "paid in, not yet paid out", title: inrFull(held) },
      { label: "Paid to creators", value: inrShort(paidOut), foot: `${list.filter((l) => l.kind === "creator_payout_sent").length} payouts`, title: inrFull(paidOut) },
      { label: "Refunded", value: inrShort(refunds), foot: adj ? `adjustments ${inrFull(adj)}` : "back to brands", title: inrFull(refunds) },
    ]} />
    <Card title="How the money moved">
      <Bars label="Money movement" rows={[
        { label: brand ? "You paid" : "Brands paid in", n: paidIn, value: inrFull(paidIn) },
        { label: "Paid to creators", n: paidOut, value: inrFull(paidOut) },
        { label: "Held now", n: Math.max(0, held), value: inrFull(held) },
        { label: "Refunded", n: refunds, value: inrFull(refunds) },
      ]} />
    </Card>
    <div className="cx-two">
      <Card title={brand ? "Your payments by month" : "Paid in by month"}><ColChart data={ser.months.map((m, i) => ({ label: m.label, v: m.total }))} fmt={(v) => inrShort(v)} label="Paid in by month" empty="Payments show here once brands pay." /></Card>
      <Card title="Paid to creators by month"><ColChart data={out.months.map((m) => ({ label: m.label, v: m.total }))} fmt={(v) => inrShort(v)} label="Paid out by month" empty="Payouts show here once creators are paid." /></Card>
    </div>
    <Card title="Agreed deals by payment stage">{stages.length ? <Bars rows={stages} label="Deal fees by payment stage" /> : <Empty>No agreed deals yet.</Empty>}</Card>
    <Card title="Latest payments" flush extra={who.role === "team" ? <a className="cx-small" href="/team/finance">Full ledger ›</a> : <span className="cx-small cx-muted">Latest 25</span>}><LedgerTable list={list.slice(0, 25)} role={who.role} /></Card>
  </>;
}

/** Payment records: a brand's payments and refunds, or a creator's payouts with TDS. Receipts, not tax invoices. */
export async function Invoices({ who }) {
  const [list, deals] = await Promise.all([ledger(who), scopedDeals(who, "AND d.stage IN ('confirmed','live','paid')")]);
  if (who.role === "creator") {
    const gross = list.reduce((a, l) => a + rupees(l.amount_paise) + rupees(l.tds_paise), 0);
    const tds = list.reduce((a, l) => a + rupees(l.tds_paise), 0);
    const due = deals.filter((d) => ["funded", "released"].includes(d.pay_status));
    return <>
      <PageHead title="Invoices & payouts" sub="Every payout Colatch sent you, with the TDS deducted and the bank reference. Use it for your accounts and tax return." />
      <Kpis items={[
        { feat: true, label: "Paid to you", value: inrShort(gross - tds), foot: `${list.length} payouts`, title: inrFull(gross - tds) },
        { label: "Before TDS", value: inrShort(gross), title: inrFull(gross) },
        { label: "TDS deducted", value: inrShort(tds), foot: "shows in your Form 26AS" },
        { label: "Coming to you", value: inrShort(due.reduce((a, d) => a + num(d.fee), 0)), foot: `${due.length} funded ${due.length === 1 ? "deal" : "deals"}` },
      ]} />
      <Card title="Payouts" flush><LedgerTable list={list} role="creator" /></Card>
      <p className="cx-small cx-muted">GST tax invoices as PDF files are not generated yet. These records come straight from Colatch's payment ledger.</p>
    </>;
  }
  const pays = list.filter((l) => ["brand_payment_received", "brand_refund_sent"].includes(l.kind));
  const paid = pays.filter((l) => l.kind === "brand_payment_received").reduce((a, l) => a + rupees(l.amount_paise), 0);
  const refunds = pays.filter((l) => l.kind === "brand_refund_sent").reduce((a, l) => a + rupees(l.amount_paise), 0);
  const unfunded = deals.filter((d) => d.pay_status === "unfunded");
  return <>
    <PageHead title="Invoices & payments" sub="Every payment you made to Colatch and every refund, with bank references, plus what is still to fund." />
    <Kpis items={[
      { feat: true, label: "You paid", value: inrShort(paid), foot: `${pays.length - pays.filter((l) => l.kind === "brand_refund_sent").length} payments`, title: inrFull(paid) },
      { label: "Refunded to you", value: inrShort(refunds), title: inrFull(refunds) },
      { label: "Still to fund", value: inrShort(unfunded.reduce((a, d) => a + num(d.fee), 0)), foot: `${unfunded.length} agreed ${unfunded.length === 1 ? "deal" : "deals"}` },
      { label: "Campaigns paid for", value: new Set(pays.map((l) => l.campaign_id).filter(Boolean)).size },
    ]} />
    {unfunded.length > 0 && <Card title="To fund">
      <div className="cx-list">{unfunded.map((d) => (
        <Li key={d.id} href={dealHref(who.role, d)}><WhoCell name={nameOf(d)} sub={`${d.camp || "Campaign"} · ${d.deliverable || ""}`} photo={d.profile_pic} /><span className="cx-amt">{inrFull(d.fee)}</span></Li>
      ))}</div>
    </Card>}
    <Card title="Payments" flush><LedgerTable list={pays} role={who.role} /></Card>
    <p className="cx-small cx-muted">GST tax invoices as PDF files are not generated yet. These records come straight from Colatch's payment ledger.</p>
  </>;
}

/** What each campaign delivered: views against plan, engagement, clicks, orders, sales and cost per view. */
export async function Results({ who }) {
  const deals = await scopedDeals(who, "AND d.stage <> 'cancelled'");
  const by = new Map();
  for (const d of deals) {
    const k = d.campaign_id;
    if (!by.has(k)) by.set(k, { id: k, camp: d.camp, brand: d.brand, token: d.share_token, n: 0, live: 0, spend: 0, views: 0, exp: 0, eng: 0, clicks: 0, orders: 0, sales: 0 });
    const c = by.get(k);
    c.n++;
    if (["confirmed", "live", "paid"].includes(d.stage)) c.spend += num(d.fee);
    if (d.post_url || d.live_at || ["live", "paid"].includes(d.stage)) { c.live++; c.views += num(d.actual_views); c.exp += num(d.expected_views); }
    c.eng += num(d.likes) + num(d.comments); c.clicks += num(d.clicks); c.orders += num(d.orders); c.sales += num(d.sales_value);
  }
  const camps = [...by.values()].filter((c) => c.spend > 0 || c.live > 0).sort((a, b) => b.views - a.views);
  const t = camps.reduce((a, c) => ({ spend: a.spend + c.spend, views: a.views + c.views, exp: a.exp + c.exp, eng: a.eng + c.eng, clicks: a.clicks + c.clicks, orders: a.orders + c.orders, sales: a.sales + c.sales, live: a.live + c.live }), { spend: 0, views: 0, exp: 0, eng: 0, clicks: 0, orders: 0, sales: 0, live: 0 });
  const cpv = (s, v) => (v > 0 ? "₹" + (s / v).toFixed(2) : "—");
  const top = deals.filter((d) => num(d.actual_views) > 0).sort((a, b) => num(b.actual_views) - num(a.actual_views)).slice(0, 8);
  return <>
    <PageHead title="Results" sub="What your campaigns delivered, from the posts Colatch tracks: views against plan, engagement, clicks, orders and cost per view." />
    <Kpis items={[
      { feat: true, label: "Views", value: t.views.toLocaleString("en-IN"), foot: t.exp ? `${Math.round((t.views / t.exp) * 100)}% of the ${t.exp.toLocaleString("en-IN")} planned` : `${t.live} live posts` },
      { label: "Cost per view", value: cpv(t.spend, t.views), foot: `on ${inrShort(t.spend)} spent`, title: inrFull(t.spend) },
      { label: "Likes and comments", value: t.eng.toLocaleString("en-IN"), foot: t.views ? `${((t.eng / t.views) * 100).toFixed(1)}% engagement` : "—" },
      { label: "Orders", value: t.orders.toLocaleString("en-IN"), foot: t.sales ? `${inrShort(t.sales)} in sales · ${t.clicks.toLocaleString("en-IN")} clicks` : `${t.clicks.toLocaleString("en-IN")} link clicks` },
    ]} />
    <Card title="By campaign" flush>
      {camps.length ? <div className="cx-tw"><table className="cx-dt cards">
        <thead><tr><th>Campaign</th><th>Live posts</th><th>Views</th><th>vs plan</th><th>Spend</th><th>CPV</th><th>Clicks</th><th>Orders</th></tr></thead>
        <tbody>{camps.map((c) => (
          <tr key={c.id}>
            <td className="first"><b>{who.role === "brand" && c.token ? <a href={`/shortlist/${c.token}`}>{c.camp}</a> : who.role === "team" ? <a href={`/team/campaigns/${c.id}`}>{c.camp}</a> : c.camp}</b><div className="cx-small cx-muted">{c.brand}</div></td>
            <td data-l="Live posts">{c.live} of {c.n}</td>
            <td data-l="Views">{c.views.toLocaleString("en-IN")}</td>
            <td data-l="vs plan">{c.exp ? <Pill tone={c.views >= c.exp ? "done" : c.views >= c.exp * 0.7 ? "gold" : "out"}>{Math.round((c.views / c.exp) * 100)}%</Pill> : "—"}</td>
            <td data-l="Spend">{inrFull(c.spend)}</td>
            <td data-l="CPV">{cpv(c.spend, c.views)}</td>
            <td data-l="Clicks">{c.clicks.toLocaleString("en-IN")}</td>
            <td data-l="Orders">{c.orders.toLocaleString("en-IN")}{c.sales ? <div className="cx-small cx-muted">{inrShort(c.sales)}</div> : null}</td>
          </tr>
        ))}</tbody>
      </table></div> : <Empty title="No results yet.">Results show here once creators' posts go live.</Empty>}
    </Card>
    {top.length > 0 && <Card title="Top posts">
      <div className="cx-list">{top.map((d) => (
        <Li key={d.id} href={dealHref(who.role, d)}><WhoCell name={nameOf(d)} sub={`${d.camp || ""} · ${d.deliverable || ""}`} photo={d.profile_pic} /><span className="cx-end"><span className="cx-small cx-muted">{cpv(num(d.fee), num(d.actual_views))} CPV</span><span className="cx-amt">{num(d.actual_views).toLocaleString("en-IN")} views</span></span></Li>
      ))}</div>
    </Card>}
  </>;
}
