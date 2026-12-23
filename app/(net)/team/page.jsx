import { nextMove } from "@/lib/net/moves";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import TeamShell from "../_ui/TeamShell";
import Flash, { flashUrl } from "../_ui/flash";
import { requireTeam } from "./_guard";
import { env } from "@/lib/net/env";
import { newToken } from "@/lib/net/tokens";
import { audit } from "@/lib/net/security";
import { formatIST } from "@/lib/net/brief";
import { DEMO_INSERTS, DEMO_DELETES } from "./demo";
import { inrFull } from "@/components/team/labels";
import { loadDashboard, monthSeries, stageGroups, buildEvents, buildNeeds, greeting, longDay, inrShort, istDayStart } from "@/lib/net/dashboard";
import { reminderCfg } from "@/lib/net/jobs";
import { PageHead, Kpis, Card, Pill, WhoCell, Li, DateBox, Bars, ColChart, Empty, FeedIcon } from "@/components/cx/parts";
import { recentActivity, shortLabel } from "@/components/cx/data";
import { compact } from "@/lib/net/creators";
import VoiceAsk from "@/components/cx/VoiceAsk";

export const metadata = { title: "Dashboard", robots: { index: false, follow: false } };

async function loadDemo() {
  "use server";
  // Demo rows live in the same database as real data, so only an owner can load or remove them.
  const me = await requireTeam("owner");
  // A fresh shortlist token each time, so no demo link is guessable from the source code.
  const token = newToken() + newToken();
  for (const s of DEMO_DELETES) await env.DB.prepare(s).run();
  for (const s of DEMO_INSERTS) await env.DB.prepare(s.replaceAll("__DEMO_TOKEN__", token)).run();
  await audit({ kind: "team", id: me.email }, "demo.load", null, null, null);
  redirect(flashUrl("/team", "ok", "Demo data loaded: one campaign, four creators, three deals. Everything is named DEMO."));
}

async function removeDemo() {
  "use server";
  const me = await requireTeam("owner");
  for (const s of DEMO_DELETES) await env.DB.prepare(s).run();
  await audit({ kind: "team", id: me.email }, "demo.remove", null, null, null);
  redirect(flashUrl("/team", "ok", "Demo data removed."));
}

export default async function Page({ searchParams }) {
  const me = await requireTeam();
  const one = async (sql, ...b) => (await env.DB.prepare(sql).bind(...b).first().catch(() => null)) ?? {};
  const many = async (sql, ...b) => (await env.DB.prepare(sql).bind(...b).all().catch(() => ({ results: [] }))).results ?? [];
  // Start of this calendar month in Indian time, as a UTC instant (1 Nov 00:00 IST = 31 Oct 18:30 UTC).
  const ist = new Date(Date.now() + 5.5 * 36e5);
  const monthStart = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), 1) - 5.5 * 36e5).toISOString();
  const now = Date.now();

  // None of these needs another's answer, so they all run at the same time.
  const kQ = one(`SELECT
      (SELECT COUNT(*) FROM campaigns WHERE status='open') open_n,
      (SELECT COUNT(*) FROM campaigns WHERE status='pending') pending_n,
      (SELECT COUNT(*) FROM campaign_applications WHERE created_at >= datetime('now','-7 days')) apps_week,
      (SELECT COUNT(*) FROM creator_deals WHERE stage='live') live_n,
      (SELECT COUNT(*) FROM creators WHERE status <> 'blacklisted') creators_n,
      (SELECT COUNT(*) FROM creator_accounts) accounts_n,
      (SELECT COALESCE(SUM(amount_paise),0) FROM finance_ledger WHERE kind='creator_payout_sent' AND at >= ?::timestamptz) paid_month_paise,
      (SELECT COUNT(*) FROM creators WHERE id LIKE 'demo-%') demo_n,
      (SELECT COUNT(*) FROM bypass_reports WHERE status='open') reports_n`, monthStart);
  const waitingQ = many(`SELECT k.id, k.title, k.brand, k.client_company, k.shortlist_due, k.status, k.created_at,
      (SELECT COUNT(*) FROM campaign_applications a WHERE a.campaign_id=k.id AND a.status IN ('shortlisted','accepted')) sl
    FROM campaigns k WHERE k.status IN ('pending','open') ORDER BY COALESCE(k.shortlist_due, k.created_at) ASC LIMIT 40`);
  const newAppsQ = many(`SELECT k.id, k.title, COUNT(*) n, MIN(a.created_at) oldest FROM campaign_applications a JOIN campaigns k ON k.id=a.campaign_id
    WHERE a.status='new' GROUP BY k.id, k.title ORDER BY COUNT(*) DESC LIMIT 10`);
  const openDealsQ = many(`SELECT d.*, c.name, c.handle FROM creator_deals d JOIN creators c ON c.id=d.creator_id
    WHERE d.stage NOT IN ('cancelled','dropped') AND d.pay_status NOT IN ('paid','refunded') ORDER BY d.updated_at ASC LIMIT 300`);
  const teamQ = many("SELECT name, email, role FROM team_users ORDER BY created_at");
  const pitchReqsQ = many(`SELECT k.id, k.title, k.client_company, k.budget_total, k.shortlist_due, p.requests FROM campaigns k
    LEFT JOIN creator_pitches p ON p.id=k.pitch_id WHERE k.source='pitch' AND k.status='pending' ORDER BY k.created_at DESC LIMIT 10`);
  const dashQ = loadDashboard(env.DB, now);
  const earnersQ = many(`SELECT c.id, c.name, c.handle, c.niche, c.profile_pic, c.verified, SUM(d.fee) AS total
    FROM creator_deals d JOIN creators c ON c.id=d.creator_id WHERE d.pay_status='paid' AND d.fee > 0
    GROUP BY c.id, c.name, c.handle, c.niche, c.profile_pic, c.verified ORDER BY SUM(d.fee) DESC LIMIT 5`);
  const postsQ = many(`SELECT d.id, d.brand, d.deliverable, d.actual_views, c.name, c.handle, c.profile_pic, c.verified, k.title AS ktitle
    FROM creator_deals d JOIN creators c ON c.id=d.creator_id LEFT JOIN campaigns k ON k.id=d.campaign_id
    WHERE d.actual_views > 0 AND d.live_at IS NOT NULL AND d.live_at >= datetime('now','-45 days') ORDER BY d.actual_views DESC LIMIT 4`);
  const feedQ = recentActivity(env, { limit: 6, inr: inrShort, hrefFor: (r) => `/team/deals/${r.deal_id}` });
  const [k, waiting, newApps, openDeals, team, pitchReqs, dash, earners, posts, feed] = await Promise.all([kQ, waitingQ, newAppsQ, openDealsQ, teamQ, pitchReqsQ, dashQ, earnersQ, postsQ, feedQ]);


  // Briefs that still owe the client a shortlist (oldest promise first).
  const owed = waiting.filter((w) => !w.sl);

  // Deal lists come from the deal state machine (lib/net/moves.ts): each open deal sits under its next step.
  const byStep = (...steps) => openDeals.filter((d) => { const m = nextMove(d); return m && steps.includes(m.step); });
  const toPay = byStep("approve_payout", "record_payout");
  const toVerify = byStep("verify_live");
  const drafts = byStep("approve_draft");
  const unfunded = byStep("record_funding").filter((d) => d.sow_accepted_at);

  const h = headers();
  const origin = `${h.get("x-forwarded-proto") || "https"}://${h.get("host")}`;

  // Dashboard aggregates (read-only) and the pure shapes built from them.
  const fees = monthSeries(dash.booked, now, 12);
  const moves = openDeals.map((d) => nextMove(d));
  const groups = stageGroups(moves);
  const dayStart = istDayStart(now);
  const week = buildEvents({ openDeals, toPay, drafts, owed, shoots: dash.shoots, from: dayStart, to: dayStart + 7 * 864e5, now, draftDueDays: reminderCfg().draftDueDays });
  const needs = buildNeeds({ toPay, toVerify, unfunded, drafts, newApps, owed, pitchReqs, now, fmt: formatIST });
  const first = String(me.name || "").trim().split(/\s+/)[0] || String(me.email || "").split(/[@._-]/)[0].replace(/^./, (c) => c.toUpperCase()) || "there";

  // v29 home extras (read-only): money in motion, top earners, best posts and the activity feed.
  const motion = openDeals.reduce((a, d) => a + (Number(d.fee) || 0), 0);
  const thisMonth = fees.months[11], lastMonth = fees.months[10];
  const oldestDraft = needs.filter((n) => n.type === "draft" && n.since).sort((a, b) => a.since - b.since)[0];
  const TASK = { payout: (n) => (n.action === "Send" ? "Send payout" : "Release payout"), verify: () => "Verify live post", unpaid: () => "Chase payment", draft: () => "Review draft", applicants: () => "Review applicants", late: () => "Send shortlist", owed: () => "Send shortlist", pitch: () => "Confirm pitch" };
  const STAGE = { payout: ["solid", "Live"], verify: ["solid", "Live"], unpaid: ["gold", "Brand to pay"], draft: ["gold", "Draft submitted"], applicants: ["out", "Applicants"], late: ["bad", "Shortlist late"], owed: ["out", "Shortlisting"], pitch: ["soft", "Pitch request"] };
  const DEAL_NEED = new Set(["payout", "verify", "unpaid", "draft"]);
  const shown = needs.slice(0, 8);
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const isOwner = me.role === "owner";

  return (
    <TeamShell active="home" email={me.email} role={me.role} name={me.name}>
      <Flash sp={searchParams} />
      {Number(k.reports_n) > 0 && (
        <div className="note bad">
          <b>{plural(Number(k.reports_n), "open off-platform report", "open off-platform reports")}.</b> Someone says they were asked to deal outside Colatch. <a className="cx-link" href="/team/reports">Review reports</a>
        </div>
      )}
      <PageHead eyebrow={longDay(now)}
        title={needs.length ? `${greeting(now)}, ${first}. <b>${plural(needs.length, "thing needs", "things need")}</b> the team today.` : `${greeting(now)}, ${first}. <b>Nothing needs you right now.</b>`}
        sub={needs.length ? "Most urgent first: money, then drafts, shortlists and payouts owed today. Tap a row to open it." : "No payouts, drafts or shortlists are waiting. New briefs and deals show up here as they come in."}
        actions={<><a className="cx-btn gold" href="/team/campaigns#new">New brief</a><a className="cx-btn" href="/team/creators#add">Add creator</a></>} />

      <VoiceAsk action="/team/creators" label="Find creators: say or type who you need" button="Find"
        placeholder="Find creators: fitness guys in Mumbai, Hindi, 50k to 2 lakh" />

      <Card id="needs" title="Needs the team today" flush extra={<span className="cx-muted cx-small">{needs.length ? `${needs.length} open · most urgent first` : "All clear"}</span>}>
        {shown.length ? (
          <div className="cx-tw">
            <table className="cx-dt cards">
              <thead><tr><th>Task</th><th>For</th><th>Since</th><th>Stage</th><th aria-label="Open" /></tr></thead>
              <tbody>{shown.map((n) => {
                const [who, brand] = String(n.what).split(" × ");
                const isDeal = DEAL_NEED.has(n.type);
                const [tone, stage] = STAGE[n.type] || ["soft", n.label];
                return (
                  <tr key={n.key} className="go" title={n.next}>
                    <td className="first"><a className="cx-rowlink" href={n.whatHref}><b>{(TASK[n.type] || (() => n.label))(n)}</b></a></td>
                    <td>{isDeal ? <WhoCell name={who} seed={who} sub={[n.amount ? inrShort(n.amount) : null, brand].filter(Boolean).join(" · ")} /> : <WhoCell name={n.what} square seed={n.what} sub={n.next} />}</td>
                    <td className="cx-num" data-l="Since">{n.since ? shortLabel(n.since) : "—"}</td>
                    <td><Pill tone={tone}>{stage}</Pill></td>
                    <td className="chev" aria-hidden="true">›</td>
                  </tr>
                );
              })}</tbody>
            </table>
            {needs.length > shown.length && <p className="cx-small cx-muted" style={{ margin: "10px 12px 2px" }}>{needs.length - shown.length} more in <a className="cx-link" href="/team/crm">Deals</a> and <a className="cx-link" href="/team/campaigns">Campaigns</a>.</p>}
          </div>
        ) : <Empty title="Nothing needs the team right now.">Payouts, drafts, unpaid brands and shortlists owed land here, most urgent first.</Empty>}
      </Card>

      <Kpis label="The desk at a glance" items={[
        { feat: true, label: "Money in motion", value: inrShort(motion), title: inrFull(motion), foot: plural(openDeals.length, "open deal", "open deals"), href: "/team/crm" },
        { label: `Fees booked, ${thisMonth.label}`, value: inrShort(thisMonth.total), title: inrFull(thisMonth.total), chip: `vs ${inrShort(lastMonth.total)} in ${lastMonth.label}`, href: "/team/finance" },
        { label: "Drafts to review", value: drafts.length, foot: oldestDraft ? `oldest since ${shortLabel(oldestDraft.since)}` : "none waiting", href: "/team/crm" },
        { label: "Live posts", value: Number(k.live_n ?? 0), foot: `${plural(Number(k.open_n ?? 0), "open brief", "open briefs")} · ${Number(k.creators_n ?? 0)} creators`, href: "/team/campaigns" },
      ]} />

      <div className="cx-grid">
        <div className="cx-stack">

          <div className="cx-two">
            <Card title="Fees booked by month">
              <ColChart data={fees.months.slice(-6).map((m, i, a) => ({ label: m.label, v: m.total, cur: i === a.length - 1 }))} fmt={inrShort} label="Creator fees booked per month, terms accepted" />
              <p className="cx-small cx-muted" style={{ margin: "6px 0 0" }}>Dark bar is this month so far. Creator fees on deals whose terms were accepted.</p>
            </Card>
            <Card title="Best posts, last 45 days">
              {posts.length ? <div className="cx-list">{posts.map((p) => (
                <Li key={p.id} href={`/team/deals/${p.id}`}>
                  <WhoCell name={p.name || "@" + p.handle} photo={p.profile_pic} verified={!!p.verified} sub={`${p.brand || "Brand"} × ${String(p.name || p.handle).split(" ")[0]}: ${p.ktitle || p.deliverable || "post"}`} />
                  <span className="cx-amt">{compact(p.actual_views)}</span>
                </Li>
              ))}</div> : <Empty title="No posts tracked yet.">Views show here once a live post's numbers are recorded on its deal.</Empty>}
            </Card>
          </div>
          <div className="cx-two">
            <Card title="Deals by stage">
              <Bars label="Open deals by stage" rows={groups.map((g) => ({ label: g.label, n: g.n }))} />
            </Card>
            <Card title="Coming up">
              {week.length ? <div className="cx-list">{week.slice(0, 5).map((e, i) => (
                <Li key={i} href={e.href}><DateBox t={e.t} /><div className="cx-grow"><b>{e.title}</b><small>{e.sub}</small></div></Li>
              ))}</div> : <Empty title="Nothing dated in the next 7 days.">Go-live dates, draft deadlines, shoots and shortlist deadlines appear here.</Empty>}
            </Card>
          </div>
          <Card title="Latest activity">
            {feed.length ? <div className="cx-feed">{feed.map((f, i) => (
              <Li key={i} href={f.href}><FeedIcon kind={f.kind} /><div className="cx-grow"><b>{f.text}</b><small>{f.sub}</small></div></Li>
            ))}</div> : <Empty title="No deal activity yet.">Drafts, approvals, posts going live and payouts appear here as they happen.</Empty>}
          </Card>
        </div>

        <div className="cx-stack">
          <Card title="Top earners via Colatch">
            {earners.length ? <div className="cx-list">{earners.map((c, i) => (
              <Li key={c.id} href={`/team/creators/${c.id}`}>
                <span className="cx-rank">{i + 1}</span>
                <WhoCell name={c.name || "@" + c.handle} photo={c.profile_pic} verified={!!c.verified} sub={c.niche ? String(c.niche).split(",").map((x) => x.trim().replace(/^./, (ch) => ch.toUpperCase())).slice(0, 2).join(" · ") : "@" + c.handle} />
                <span className="cx-amt" title={inrFull(Number(c.total))}>{inrShort(Number(c.total))}</span>
              </Li>
            ))}</div> : <Empty title="No payouts yet.">Creators paid through Colatch are ranked here by what they've earned.</Empty>}
          </Card>
          <Card title="Team" extra={<a className="cx-link cx-small" href="/team/members">Manage</a>}>
            <div className="cx-list">{team.map((t) => (
              <Li key={t.email}><WhoCell name={t.name || t.email} seed={t.email} sub={t.role} /></Li>
            ))}</div>
            <p className="cx-small" style={{ margin: "12px 0 4px" }}>Brands post a brief: <code>{origin}/brief</code></p>
            <p className="cx-small" style={{ margin: 0 }}>Creators join free: <code>{origin}/join</code></p>
            {isOwner && <details className="cx-more" style={{ marginTop: 12 }}><summary>Demo data</summary>
              <p className="cx-small cx-muted" style={{ margin: "4px 0 8px" }}>Demo data: one festive campaign with four creators and three deals, all named DEMO, so you can click through every screen.</p>
              <div className="cx-acts">
                <form action={loadDemo}><button className="cx-btn sm">{k.demo_n ? "Reload demo data" : "Load demo data"}</button></form>
                {k.demo_n > 0 && <form action={removeDemo}><button className="cx-btn sm">Remove demo data</button></form>}
                {k.demo_n > 0 && <a className="cx-btn sm" href="/team/campaigns/demo-camp-1">Open demo campaign</a>}
              </div>
            </details>}
          </Card>
        </div>
      </div>
    </TeamShell>
  );
}
