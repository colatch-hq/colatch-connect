import { redirect } from "next/navigation";
import PublicShell from "../_ui/PublicShell";
import Flash, { flashUrl } from "../_ui/flash";
import { env } from "@/lib/net/env";
import { currentBrand } from "@/lib/net/creatorAuth";
import { nextMove, isMine } from "@/lib/net/moves";
import { formatPaise } from "@/lib/net/dealflow";
import { audit } from "@/lib/net/security";
import { overLimit, clientIp } from "../reset/_lib";
import { sendBrandVerify } from "./_lib";
import { dayText } from "../_ui/dealState";
import { inrShort, monthSeries } from "@/lib/net/dashboard";
import { inrFull, day } from "@/components/team/labels";
import { PageHead, Kpis, Card, Pill, Av, WhoCell, Needs, Li, Bars, ColChart, HubTabs, Empty, FeedIcon } from "@/components/cx/parts";
import { recentActivity } from "@/components/cx/data";
import { feePct } from "@/lib/net/deal";
import { priceDeal } from "@/lib/net/pricing";
import { dealValue, sumValue } from "@/lib/net/value";

export const metadata = { title: "Brand home", robots: { index: false } };
export const dynamic = "force-dynamic";

const STATUS = { pending: "In review", rejected: "Not taken on", draft: "Draft", open: "Open", shortlisting: "Shortlisting", live: "Live", closed: "Closed", completed: "Completed", cancelled: "Cancelled" };
// Ledger times come back as Date (pg) or as text ("2026-11-14 05:00:00+00"); both become a Date here.
const when = (v) => (v instanceof Date ? v : new Date(String(v ?? "").replace(" ", "T").replace(/([+-]\d\d)$/, "$1:00")));
const LEDGER = { brand_payment_received: "Payment received", brand_refund_sent: "Refund sent" };

async function resend() {
  "use server";
  const me = await currentBrand();
  if (!me) redirect("/brand/login?next=/brand");
  if (me.verified) redirect(flashUrl("/brand", "ok", "Your email is already confirmed."));
  if ((await overLimit(`verify|brand:${me.id}`)) || (await overLimit(`verify|${clientIp()}`))) redirect(flashUrl("/brand", "err", "Too many requests. Try again in 15 minutes."));
  const status = await sendBrandVerify(me);
  await audit({ kind: "brand", id: me.id }, "brand.verify_requested", "brand_account", me.id, { email_status: status });
  redirect(flashUrl("/brand", status === "sent" ? "ok" : "err", status === "sent"
    ? `We sent a confirmation link to ${me.email}.`
    : "We couldn't send the email right now. Write to marketing@colatch.com from this address and the team will confirm it."));
}

export default async function Page({ searchParams }) {
  const me = await currentBrand();
  if (!me) redirect("/brand/login?next=/brand");

  // Only this account's campaigns. Nothing here is looked up by email or by brand name.
  const campaigns = (await env.DB.prepare(
    "SELECT id, title, brand, status, share_token, deadline, created_at, client_email, rush FROM campaigns WHERE brand_account_id=? ORDER BY created_at DESC LIMIT 200"
  ).bind(me.id).all()).results ?? [];
  const ids = campaigns.map((k) => k.id);
  const byId = Object.fromEntries(campaigns.map((k) => [k.id, k]));
  const marks = ids.map(() => "?").join(",");

  let apps = [], deals = [], ledger = [], entered = new Set();
  if (ids.length) {
    deals = (await env.DB.prepare(
      `SELECT d.*, c.name AS cname, c.handle AS chandle FROM creator_deals d LEFT JOIN creators c ON c.id=d.creator_id
       WHERE d.campaign_id IN (${marks}) AND d.stage NOT IN ('cancelled','dropped') ORDER BY d.updated_at DESC`
    ).bind(...ids).all()).results ?? [];
    const booked = new Set(deals.map((d) => d.application_id).filter(Boolean));
    const bookedCreator = new Set(deals.map((d) => `${d.campaign_id}|${d.creator_id}`));
    apps = ((await env.DB.prepare(
      `SELECT id, campaign_id, creator_id, name, handle FROM campaign_applications
       WHERE campaign_id IN (${marks}) AND status IN ('shortlisted','accepted') AND client_decision IS NULL`
    ).bind(...ids).all()).results ?? []).filter((a) => !booked.has(a.id) && !bookedCreator.has(`${a.campaign_id}|${a.creator_id}`));
    ledger = (await env.DB.prepare(
      `SELECT at, kind, campaign_id, amount_paise, utr FROM finance_ledger
       WHERE campaign_id IN (${marks}) AND kind IN ('brand_payment_received','brand_refund_sent') ORDER BY at DESC LIMIT 50`
    ).bind(...ids).all()).results ?? [];
    // Read-only: which deals already have a payment entered by Colatch finance, so deal status and ledger never read as a contradiction.
    // A campaign-level payment (no deal attached) covers that campaign's deals.
    const got = ((await env.DB.prepare(
      `SELECT DISTINCT deal_id, campaign_id FROM finance_ledger WHERE campaign_id IN (${marks}) AND kind='brand_payment_received'`
    ).bind(...ids).all().catch(() => ({ results: [] }))).results) ?? [];
    entered = new Set(got.map((r) => (r.deal_id ? r.deal_id : `k:${r.campaign_id}`)));
  }

  // Your move: creators to approve (one row per campaign) and anything the deal machine says is the brand's step.
  const decide = Object.entries(apps.reduce((m, a) => ((m[a.campaign_id] = (m[a.campaign_id] || 0) + 1), m), {}));
  const moves = deals.map((d) => ({ d, m: nextMove(d) })).filter((x) => x.m);
  const mine = moves.filter((x) => isMine(x.m, "brand"));
  const waiting = moves.filter((x) => !isMine(x.m, "brand"));
  const link = (cid) => byId[cid]?.share_token ? `/shortlist/${byId[cid].share_token}` : null;
  const mineCount = decide.length + mine.length;

  // KPI row, from the rows already loaded: only deals the brand has paid for count as booked or committed,
  // the same rule as the campaign receipt. Saved = each creator's market rate minus the fee agreed, never below zero.
  const paidFor = deals.filter((d) => ["funded", "released", "paid"].includes(d.pay_status));
  // Savings use the same rule as each campaign's value receipt (market rate + agency markup, at the fee this brand pays).
  const listPct = feePct(env);
  const prices = await Promise.all(paidFor.map((d) => priceDeal(env, d, byId[d.campaign_id] || {}).catch(() => null)));
  const value = sumValue(paidFor.map((d, i) => dealValue(env, d, prices[i]?.pct ?? listPct)));
  const notEntered = paidFor.filter((d) => !entered.has(d.id) && !entered.has(`k:${d.campaign_id}`));
  const kpi = {
    live: campaigns.filter((k) => ["open", "shortlisting", "live"].includes(k.status)).length,
    booked: new Set(paidFor.map((d) => d.creator_id)).size,
    spend: paidFor.reduce((a, d) => a + (Number(d.fee) || 0), 0),
    saved: value.saved,
  };
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

  // Read-only: payments recorded per month for this account's campaigns (12 IST months). A failure only hides the chart.
  const now = Date.now();
  const payRows = ids.length ? ((await env.DB.prepare(
    `SELECT at, amount_paise FROM finance_ledger WHERE campaign_id IN (${marks}) AND kind='brand_payment_received' AND at >= now() - interval '13 months'`
  ).bind(...ids).all().catch(() => ({ results: [] }))).results ?? []) : [];
  const pay = monthSeries(payRows.map((r) => ({ at: isNaN(when(r.at)) ? r.at : when(r.at).toISOString(), amount: Number(r.amount_paise || 0) / 100 })), now, 12);
  const byStatus = (list) => campaigns.filter((k) => list.includes(k.status)).length;
  const statusParts = [
    { label: "Briefing", n: byStatus(["draft", "pending", "shortlisting"]) },
    { label: "Open", n: byStatus(["open"]) },
    { label: "Live", n: byStatus(["live"]) },
    { label: "Done", n: byStatus(["closed", "completed", "cancelled", "rejected"]) },
  ];
  const perCamp = (cid) => ({ decide: apps.filter((a) => a.campaign_id === cid).length, booked: deals.filter((d) => d.campaign_id === cid).length });
  const PTONE = { open: "done", live: "solid", shortlisting: "soft", draft: "soft", pending: "soft", closed: "out", completed: "out", cancelled: "out", rejected: "out" };
  const name = String(me.name || "there").replace(/[<>&"]/g, "");
  const hour = Number(new Date(now).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", hour12: false }));
  const hello = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const today = new Date(now).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "short", year: "numeric" });

  const view = ["campaigns", "money"].includes(searchParams?.view) ? searchParams.view : "home";
  const nCreators = apps.length + mine.length;
  const feed = await recentActivity(env, { scope: { campaignIds: ids }, limit: 5, inr: inrShort, hrefFor: (r) => link(r.campaign_id) });
  const needs = [
    ...decide.map(([cid, n]) => ({ title: `${n} ${n === 1 ? "creator" : "creators"} to approve`, sub: byId[cid]?.title, href: link(cid) })),
    ...mine.map(({ d, m }) => ({ title: `${m.forBrand}: ${d.cname || (d.chandle ? "@" + d.chandle : "creator")}`, sub: byId[d.campaign_id]?.title, href: link(d.campaign_id) })),
  ];
  const campRow = (k) => {
    const c = perCamp(k.id);
    const href = k.share_token ? `/shortlist/${k.share_token}` : null;
    return (
      <tr key={k.id} className={href ? "go" : undefined}>
        <td className="first">{href ? <a className="cx-rowlink" href={href}><WhoCell name={k.title || k.brand} square seed={k.id} sub={k.created_at ? `Sent ${day(k.created_at)}` : k.brand} /></a> : <WhoCell name={k.title || k.brand} square seed={k.id} sub={k.created_at ? `Sent ${day(k.created_at)}` : k.brand} />}</td>
        <td><span className="cx-pills" style={{ marginTop: 0 }}><Pill tone={PTONE[k.status] || "soft"}>{STATUS[k.status] || k.status}</Pill>{c.decide > 0 && <Pill tone="gold">{c.decide} to approve</Pill>}</span></td>
        <td className="cx-num" data-l="Booked">{c.booked}</td>
        <td className="cx-num" data-l="Deadline">{k.deadline ? dayText(k.deadline) : "—"}</td>
        <td data-l="Links">{k.share_token ? <a className="cx-link" style={{ position: "relative", zIndex: 2 }} href={`/receipt/${k.share_token}`}>Receipt</a> : null}</td>
      </tr>
    );
  };
  const campTable = (rows) => rows.length ? (
    <div className="cx-tw"><table className="cx-dt cards">
      <caption className="cx-sr">Campaigns</caption>
      <thead><tr><th>Campaign</th><th>Status</th><th className="cx-num">Booked</th><th className="cx-num">Deadline</th><th><span className="cx-sr">Links</span></th></tr></thead>
      <tbody>{rows.map(campRow)}</tbody>
    </table></div>
  ) : me.verified
    ? <Empty title="No campaigns yet." action={<a className="cx-btn sm pri" href="/brief">Post your first brief</a>}>Post your first brief and we'll shortlist creators for you.</Empty>
    : <Empty title="No campaigns here yet." action={<a className="cx-btn sm" href="/brief">Post a new brief</a>}>Campaigns you sent from {me.email} appear here once your email is confirmed.</Empty>;
  const moneyNote = ledger.length
    ? `Payments and refunds confirmed by the Colatch finance team.${notEntered.length ? ` ${plural(notEntered.length, "paid deal isn't", "paid deals aren't")} entered yet.` : ""}`
    : notEntered.length ? `${plural(notEntered.length, "deal is", "deals are")} marked paid; the Colatch finance team hasn't entered ${notEntered.length === 1 ? "that payment" : "those payments"} here yet.` : "";

  return (
    <PublicShell mode="client" brandName={me.name || me.email} path={view === "home" ? "/brand" : `/brand?view=${view}`}
      user={{ name: me.company || me.name || me.email, sub: me.name && me.company ? me.name : "Brand account" }}
      counts={{ campaigns: kpi.live }}
      crumbs={view === "home" ? [{ label: "Home" }] : [{ label: "Home", href: "/brand" }, { label: view === "money" ? "Money" : "Campaigns" }]}>
      <HubTabs label="Brand views" tabs={[{ href: "/brand", label: "Brand home", on: view === "home" }, { href: "/brand?view=campaigns", label: "Campaigns", on: view === "campaigns" }, { href: "/brand?view=money", label: "Money", on: view === "money" }]} />

      <PageHead eyebrow={`${me.company || "Your brand"} · ${today}`}
        title={view === "money" ? "Every rupee, <b>on record.</b>" : view === "campaigns" ? `${plural(campaigns.length, "campaign", "campaigns")}, <b>${kpi.live} live.</b>`
          : nCreators ? `Welcome back. <b>${plural(nCreators, "creator", "creators")}</b> waiting on you.` : `${hello}, ${name}. <b>Nothing is waiting on you.</b>`}
        sub={view === "home" ? "Approve creators, review drafts and see every payment you've made, across all your campaigns." : view === "money" ? moneyNote || "Payments show here once the Colatch finance team confirms them." : "Open one to approve creators and follow every deal."}
        actions={<><a className="cx-btn" href="/pitches">Creator ideas</a><a className="cx-btn gold" href="/brief">Post a brief</a></>} />

      <Flash sp={searchParams} />
      {searchParams?.welcome && <div className="note good">Your account is ready.{searchParams?.mail === "off" ? " We couldn't send the confirmation email right now; use the button below to try again." : " Check your inbox for a link to confirm your email."}</div>}
      {!me.verified && (
        <form className="note info cx-verify" action={resend}>
          <span>Confirm your email to see campaigns sent from <b>{me.email}</b>.</span>
          <button className="cx-btn pri sm">Send confirmation link</button>
        </form>
      )}

      {view === "home" && <>
        <Needs items={needs.slice(0, 4)} empty="Nothing waiting on you. We'll email you when creators are ready to approve or a draft comes in." />
        <Kpis label="Your numbers" items={[
          { feat: true, label: "Spend committed", value: inrShort(kpi.spend), title: inrFull(kpi.spend), foot: notEntered.length ? `${plural(notEntered.length, "payment", "payments")} not yet entered by finance` : "creator fees on paid deals", href: "/brand?view=money" },
          { label: "Creators booked", value: kpi.booked, foot: paidFor.length ? `on ${plural(paidFor.length, "paid deal", "paid deals")}` : "none paid for yet", icon: "creators" },
          { label: "Campaigns live", value: kpi.live, foot: `${campaigns.length} in all`, href: "/brand?view=campaigns" },
          { label: "Kept in your pocket", value: inrShort(kpi.saved), title: inrFull(kpi.saved), foot: "vs market rates and agency markup", icon: "money" },
        ]} />
        <div className="cx-grid">
          <div className="cx-stack">
            <Card id="sheet-mine" title="Your move" extra={<span className="cx-muted cx-small">{mineCount ? `${mineCount} waiting on you` : "All clear"}</span>}>
              {needs.length ? <div className="cx-list">{needs.map((n, i) => (
                <Li key={i} href={n.href}><Av name={n.sub || "Campaign"} square seed={n.sub} /><div className="cx-grow"><b>{n.title}</b><small>{n.sub}</small></div><span className="cx-end"><span className="cx-btn sm">Review</span></span></Li>
              ))}</div> : <Empty title="Nothing waiting on you.">We'll email you when creators are ready to approve or a draft comes in.</Empty>}
            </Card>
            <Card id="h-campaigns" title="Campaigns" flush extra={<a className="cx-link cx-small" href="/brand?view=campaigns">See all {campaigns.length}</a>}>
              {campTable(campaigns.slice(0, 6))}
            </Card>
            {campaigns.length > 0 && (
              <Card title="Payments by month" extra={<span className="cx-muted cx-small">Last six months</span>}>
                <ColChart data={pay.months.slice(-6).map((m, i, a) => ({ label: m.label, v: m.total, cur: i === a.length - 1 }))} fmt={inrShort} label="Payments recorded per month" empty=" Payments show once the Colatch finance team confirms them." />
              </Card>
            )}
          </div>
          <div className="cx-stack">
            <Card title="Your campaigns">
              <Bars label="Campaigns by status" rows={statusParts} />
            </Card>
            {waiting.length > 0 && (
              <Card title="Waiting on others" extra={<span className="cx-muted cx-small">{waiting.length}</span>}>
                <div className="cx-list">{waiting.map(({ d, m }) => (
                  <Li key={d.id} href={link(d.campaign_id)}><WhoCell name={d.cname || (d.chandle ? "@" + d.chandle : "Creator")} seed={d.creator_id} sub={m.forBrand} /></Li>
                ))}</div>
              </Card>
            )}
            <Card title="Latest activity">
              {feed.length ? <div className="cx-feed">{feed.map((f, i) => (
                <Li key={i} href={f.href}><FeedIcon kind={f.kind} /><div className="cx-grow"><b>{f.text}</b><small>{f.sub}</small></div></Li>
              ))}</div> : <Empty title="No activity yet.">Drafts, approvals, posts going live and payments appear here.</Empty>}
            </Card>
            <Card title={me.company || me.name || "Your brand"} extra={<a className="cx-link cx-small" href="/brand/settings">Settings</a>}>
              <div className="cx-list">
                <Li><div className="cx-grow"><small>Email</small><b>{me.email}</b></div></Li>
                <Li><div className="cx-grow"><small>Status</small><b>{me.verified ? "Confirmed" : "Not confirmed yet"}</b></div></Li>
              </div>
              <p className="cx-small cx-muted" style={{ margin: "12px 0 0" }}>Need more creators? Describe it in your own words; a strategist sends a shortlist, usually within 2 working days. <a className="cx-link" href="/faq">How payments work</a></p>
            </Card>
          </div>
        </div>
      </>}

      {view === "campaigns" && (
        <Card id="h-campaigns" title="All campaigns" flush extra={<span className="cx-muted cx-small">Newest first</span>}>{campTable(campaigns)}</Card>
      )}

      {view === "money" && <>
        <Kpis label="Money" items={[
          { feat: true, label: "Spend committed", value: inrShort(kpi.spend), title: inrFull(kpi.spend), foot: "creator fees on paid deals" },
          { label: "Recorded, 12 months", value: inrShort(pay.total), title: inrFull(pay.total), foot: "confirmed by Colatch finance" },
          { label: "Not entered yet", value: notEntered.length, foot: "paid deals awaiting a bank match", icon: "clock" },
          { label: "Kept in your pocket", value: inrShort(kpi.saved), title: inrFull(kpi.saved), foot: "vs market rates and agency markup", icon: "money" },
        ]} />
        <Card title="Payments entered by Colatch finance" extra={<span className="cx-muted cx-small">12 months</span>}>
          <ColChart data={pay.months.map((m, i, a) => ({ label: m.label, v: m.total, cur: i === a.length - 1 }))} fmt={inrShort} label="Payments recorded per month" />
        </Card>
        <Card id="h-money" title="Money recorded" flush>
          {ledger.length ? <div className="cx-tw"><table className="cx-dt cards">
            <caption className="cx-sr">Money recorded</caption>
            <thead><tr><th>Date</th><th className="cx-num">Amount</th><th>Campaign</th><th>Bank ref</th></tr></thead>
            <tbody>{ledger.map((r, i) => (
              <tr key={i}>
                <td className="first"><b>{when(r.at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })}</b><br /><small className="cx-muted">{LEDGER[r.kind]}</small></td>
                <td className="cx-num" data-l="Amount">{`${r.kind === "brand_refund_sent" ? "−" : ""}${formatPaise(Number(r.amount_paise))}`}</td>
                <td data-l="Campaign">{byId[r.campaign_id]?.title || "—"}</td>
                <td data-l="Bank ref">{r.utr ? `…${String(r.utr).slice(-4)}` : "—"}</td>
              </tr>
            ))}</tbody>
          </table></div> : notEntered.length
            ? <Empty title="Payment not entered yet." action={<a className="cx-btn sm" href="/faq">How payments work</a>}>Your {plural(notEntered.length, "paid deal", "paid deals")} ({inrFull(kpi.spend)} in creator fees) will show here once Colatch finance matches the bank transfer.</Empty>
            : <Empty title="No payments recorded yet." action={<a className="cx-btn sm" href="/faq">How payments work</a>}>A payment shows here once the Colatch finance team confirms it arrived.</Empty>}
        </Card>
      </>}
    </PublicShell>
  );
}
