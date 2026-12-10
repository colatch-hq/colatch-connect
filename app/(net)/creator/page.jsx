import { redirect } from "next/navigation";
import { ClaimNote } from "@/app/(net)/join/_claim.js";
import PublicShell from "../_ui/PublicShell";
import { env } from "@/lib/net/env";
import { currentCreator } from "@/lib/net/creatorAuth";
import { match, profileGaps } from "@/lib/net/match";
import { requirementChips, daysLeft, rewardLine } from "@/lib/net/campaign";
import { compact } from "@/lib/net/creators";
import { blindBrand } from "@/lib/net/guard";
import { colatchScore } from "@/lib/net/score";
import { inrShort, monthSeries, parseWhen } from "@/lib/net/dashboard";
import { istDay, tierProgress } from "@/components/creator/Parts";
import { PageHead, Kpis, Card, Pill, Av, Needs, Li, DateBox, ColChart, HubTabs, Empty, FeedIcon } from "@/components/cx/parts";
import { recentActivity } from "@/components/cx/data";
import { brandTrust, isFeatured } from "@/lib/net/trust";
import { nextMove, isMine } from "@/lib/net/moves";
import { dealState, APP_LABEL } from "../_ui/dealState";

export const metadata = { title: "Your opportunities", robots: { index: false } };

export default async function Page({ searchParams }) {
  const me = await currentCreator();
  if (!me) redirect("/creator/login");
  // A pending profile claim sees none of that creator's data, and writes nothing.
  if (me.claimPending) return <PublicShell creatorName={me.creator.name || me.creator.handle} path="/creator"><ClaimNote status="pending" /></PublicShell>;
  const c = me.creator;
  const today = new Date().toISOString().slice(0, 10);
  // published_at: when the team last published the brief (campaigns has no column for it, so it comes from the audit log).
  const camps = (await env.DB.prepare("SELECT k.*, (SELECT MAX(a.at) FROM audit_log a WHERE a.entity='campaign' AND a.entity_id=k.id AND a.action IN ('campaign.approve','campaign.publish','campaign.reopen')) AS published_at FROM campaigns k WHERE k.status='open' AND k.is_open=1 AND (k.deadline IS NULL OR k.deadline >= ?) ORDER BY k.created_at DESC LIMIT 300").bind(today).all()).results ?? [];
  const appRows = (await env.DB.prepare("SELECT campaign_id, match_score, status FROM campaign_applications WHERE (creator_id=? OR handle=?) AND status <> 'withdrawn'").bind(c.id, c.handle).all()).results ?? [];
  const applied = new Set(appRows.map((r) => r.campaign_id));
  // The chip on a brief card shows where that application or deal stands now, with the same labels as My deals.
  const appStatus = new Map(appRows.map((r) => [r.campaign_id, r.status]));
  const dealByCampaign = new Map();
  for (const d of ((await env.DB.prepare("SELECT campaign_id, stage, pay_status, sow_accepted_at, draft_status, live_at, post_url FROM creator_deals WHERE creator_id=? AND stage <> 'dropped' ORDER BY updated_at ASC").bind(c.id).all().catch(() => ({ results: [] }))).results ?? [])) {
    if (d.campaign_id && (d.stage !== "cancelled" || !dealByCampaign.has(d.campaign_id))) dealByCampaign.set(d.campaign_id, d);
  }
  const briefState = (id) => dealByCampaign.has(id) ? dealState(dealByCampaign.get(id)) : appStatus.get(id) === "new" ? ["Applied", "good"] : APP_LABEL[appStatus.get(id)] || ["Applied", "good"];
  // Once applied, show the score saved with the application, the same one the brand and the team see.
  const savedScore = new Map(appRows.filter((r) => r.match_score != null).map((r) => [r.campaign_id, Number(r.match_score)]));
  const revealed = new Set(((await env.DB.prepare("SELECT campaign_id FROM creator_deals WHERE creator_id=? AND sow_accepted_at IS NOT NULL").bind(c.id).all()).results ?? []).map((r) => r.campaign_id));
  const brandLabel = (k) => (revealed.has(k.id) ? k.brand || blindBrand(k) : blindBrand(k));
  const sc = await colatchScore(env, c.id);
  // Icon early access: for 24 hours after a brief is published it is shown only to Icon creators (and to anyone
  // already in it). The window starts at publish time, not creation: every brief is created 'pending' and published
  // later. Without a recorded publish time the window can't be placed, so the brief is open to everyone.
  const isFresh = (k) => { const t = k.published_at ? new Date(k.published_at).getTime() : NaN; return Number.isFinite(t) && Date.now() - t < 24 * 36e5; };
  const early = sc.tier === "Icon" ? [] : camps.filter((k) => isFresh(k) && !applied.has(k.id) && match(c, k).eligible);
  const visible = sc.tier === "Icon" ? camps : camps.filter((k) => !isFresh(k) || applied.has(k.id));
  const scored = visible.map((k) => ({ k, m: match(c, k) }));
  // Featured briefs (a paid 7-day slot) sit on top; the rest by match score.
  const mine = scored.filter((x) => x.m.eligible).sort((a, b) => (isFeatured(b.k) ? 1 : 0) - (isFeatured(a.k) ? 1 : 0) || b.m.score - a.m.score);
  const trustById = new Map(await Promise.all(mine.slice(0, 40).map(async ({ k }) => [k.id, await brandTrust(env, k).catch(() => null)])));
  // briefs hidden only because the profile is missing something — the creator can unlock these
  const unlockable = scored.filter((x) => !x.m.eligible && x.m.blockers.every((b) => b.startsWith("Add your")));
  const gaps = profileGaps(c);
  const welcome = searchParams?.welcome;
  const countdown = (d) => { const n = daysLeft(d); return n == null ? "" : n <= 0 ? "Last day" : n === 1 ? "1 day left" : n + " days left"; };
  const first = (c.name || c.handle).split(" ")[0];

  // The call sheet: every live deal, sorted by whose move it is (worked out by the deal state machine).
  const deals = (await env.DB.prepare("SELECT * FROM creator_deals WHERE creator_id=? AND stage <> 'cancelled' AND pay_status NOT IN ('paid','refunded') ORDER BY updated_at DESC LIMIT 30").bind(c.id).all()).results ?? [];
  const moves = deals.map((d) => ({ d, m: nextMove(d) })).filter((x) => x.m);
  const myMoves = moves.filter((x) => isMine(x.m, "creator"));
  const waiting = moves.filter((x) => !isMine(x.m, "creator"));
  // With no deal waiting on them, the creator's move is the best brief they haven't applied to, or a profile gap.
  const pendingApps = ((await env.DB.prepare("SELECT a.status, k.title, k.slug, k.id FROM campaign_applications a JOIN campaigns k ON k.id=a.campaign_id WHERE a.creator_id=? AND a.status IN ('new','shortlisted') ORDER BY a.created_at DESC LIMIT 5").bind(c.id).all()).results ?? []);

  const nextBrief = mine.find((x) => !applied.has(x.k.id)) || null;

  // Read-only figures for the desk (each wrapped so a failure never breaks the page).
  const ist = new Date(Date.now() + 5.5 * 36e5);
  const monthStart = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), 1) - 5.5 * 36e5).toISOString();
  const allDeals = (await env.DB.prepare("SELECT id, stage, pay_status, live_at, sow_accepted_at, fee FROM creator_deals WHERE creator_id=? AND stage <> 'dropped'").bind(c.id).all().catch(() => ({ results: [] }))).results ?? [];
  const paidMonth = Number((await env.DB.prepare("SELECT COALESCE(SUM(l.amount_paise),0) s FROM finance_ledger l JOIN creator_deals d ON d.id=l.deal_id WHERE d.creator_id=? AND l.kind='creator_payout_sent' AND l.at >= ?::timestamptz").bind(c.id, monthStart).first().catch(() => null))?.s ?? 0) / 100;
  const openDeal = (d) => d.stage !== "cancelled" && d.pay_status !== "refunded" && d.pay_status !== "paid";
  const due = allDeals.filter((d) => openDeal(d) && d.fee && (d.pay_status === "funded" || d.pay_status === "released")).reduce((s, d) => s + Number(d.fee || 0), 0);
  const agreed = allDeals.filter((d) => openDeal(d) && d.fee && d.pay_status === "unfunded" && d.sow_accepted_at).reduce((s, d) => s + Number(d.fee || 0), 0);
  const nSelected = appRows.filter((r) => r.status === "accepted").length;
  const nLive = allDeals.filter((d) => openDeal(d) && d.live_at).length;
  const nPaid = allDeals.filter((d) => d.pay_status === "paid").length;
  const monthName = ist.toLocaleDateString("en-GB", { month: "long", timeZone: "UTC" });
  const showAll = searchParams?.briefs === "all";
  const PAGE = 12;
  const shown = showAll ? mine : mine.slice(0, PAGE);
  const tags = (() => { const sk = (c.skills || "").split(",").map((s) => s.trim()).filter(Boolean); return sk.length > 1 ? sk.filter((s) => s.toLowerCase() !== "creator") : sk; })().map((s) => s.charAt(0).toUpperCase() + s.slice(1));

  // v29 figures: paid in the last six months (ledger payouts), and what open deals still owe.
  const sixAgo = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth() - 5, 1) - 5.5 * 36e5).toISOString();
  const payouts = ((await env.DB.prepare("SELECT l.at::text AS at, l.amount_paise FROM finance_ledger l JOIN creator_deals d ON d.id=l.deal_id WHERE d.creator_id=? AND l.kind='creator_payout_sent' AND l.at >= ?::timestamptz").bind(c.id, sixAgo).all().catch(() => ({ results: [] }))).results ?? []);
  const paidSeries = monthSeries(payouts.map((r) => ({ at: r.at, amount: Number(r.amount_paise || 0) / 100 })), Date.now(), 6);
  const earned6 = paidSeries.total;
  const onWay = due + agreed;
  const views = (await env.DB.prepare("SELECT AVG(actual_views) v FROM creator_deals WHERE creator_id=? AND actual_views > 0").bind(c.id).first().catch(() => null))?.v;
  const tp = tierProgress(sc);

  // Stories: brands this creator is working with, newest first, ringed in gold when it's their move.
  const myMoveIds = new Set(myMoves.map((x) => x.d.id));
  const stories = deals.slice(0, 10).map((d) => ({ id: d.id, brand: revealed.has(d.campaign_id) ? d.brand || "Brand" : "Brand", state: dealState(d)[0], on: myMoveIds.has(d.id) }));

  // Coming up: go-live dates on open deals, and deadlines on briefs applied to.
  const nowT = Date.now();
  const soon = [
    ...deals.filter((d) => !d.live_at && !d.post_url).map((d) => ({ w: parseWhen(d.go_live_date), title: `Goes live · ${d.brand || "Brand"}`, sub: d.deliverable || "Post due", href: `/creator/deals/${d.id}` })),
    ...camps.filter((k) => applied.has(k.id) && !dealByCampaign.has(k.id)).map((k) => ({ w: parseWhen(k.deadline), title: `Brief closes · ${k.title}`, sub: brandLabel(k), href: `/creator/o/${k.slug}` })),
  ].filter((e) => e.w && e.w.t >= nowT - 864e5).sort((a, b) => a.w.t - b.w.t).slice(0, 4);
  const feed = await recentActivity(env, { scope: { creatorId: c.id }, limit: 5, inr: inrShort, hrefFor: (r) => `/creator/deals/${r.deal_id}` });

  const view = searchParams?.view === "foryou" ? "foryou" : "home";
  const needs = [
    ...myMoves.slice(0, 3).map(({ d, m }) => ({ title: m.forCreator, sub: `${d.brand || "Brand"} · ${d.deliverable || "Deal"}`, href: `/creator/deals/${d.id}` })),
    ...(nextBrief ? [{ title: `Apply: ${nextBrief.k.title}`, sub: `${nextBrief.m.score}/100 match · ${rewardLine(nextBrief.k)}`, href: `/creator/o/${nextBrief.k.slug}` }] : []),
    ...(gaps.length ? [{ title: "Finish your profile", sub: `Missing: ${gaps.slice(0, 3).join(", ")}${unlockable.length ? ` · unlocks ${unlockable.length} more` : ""}`, href: "/creator/profile" }] : []),
  ].slice(0, 4);

  const briefCards = (list) => (
    <div className="cx-list">
      {list.map(({ k, m }) => {
        const score = savedScore.get(k.id) ?? m.score;
        const tr = trustById.get(k.id);
        return (
          <Li key={k.id} href={`/creator/o/${k.slug}`} className="cx-brief">
            <Av name={brandLabel(k)} square seed={k.id} />
            <div className="cx-grow">
              <b>{k.title}</b>
              <small>{[brandLabel(k), rewardLine(k), countdown(k.deadline), tr?.funded ? "Brand has paid ✓" : null].filter(Boolean).join(" · ")}</small>
              <span className="cx-pills">
                {isFeatured(k) && <Pill tone="gold">Featured</Pill>}
                {sc.tier === "Icon" && isFresh(k) && <Pill tone="gold">Early</Pill>}
                {applied.has(k.id) && (() => { const [st] = briefState(k.id); return <Pill tone="done">{st}</Pill>; })()}
                {tr?.verified && <Pill tone="out">Verified brand</Pill>}
                {m.reasons.slice(0, 2).map((r) => <Pill key={r} tone="soft">{r}</Pill>)}
              </span>
            </div>
            <span className="cx-end"><span className="cx-match" title="Match score">{score}</span>{!applied.has(k.id) && <span className="cx-btn sm pri">Apply</span>}</span>
          </Li>
        );
      })}
    </div>
  );

  return (
    <PublicShell creatorName={c.name || c.handle} path={view === "foryou" ? "/creator?view=foryou" : "/creator"} moves={myMoves.length}
      user={{ name: c.name || "@" + c.handle, sub: `${sc.tier} · @${c.handle}`, photo: c.profile_pic || null }}
      counts={{ deals: myMoves.length, briefs: mine.filter((x) => !applied.has(x.k.id)).length }}
      crumbs={[{ label: "Home", href: "/creator" }, ...(view === "foryou" ? [{ label: "Opportunities" }] : [])].map((x, i, a) => i === a.length - 1 ? { label: x.label } : x)}>
      <HubTabs label="Home views" tabs={[{ href: "/creator", label: "Your move", on: view === "home" }, { href: "/creator?view=foryou", label: "For you", on: view === "foryou" }]} />

      <PageHead eyebrow={`${welcome ? "Welcome to Colatch" : `Hi ${first}`} · ${istDay(new Date())}`}
        title={earned6 > 0 ? `You've earned <b>${inrShort(earned6)}</b> in six months.` : mine.length ? `${mine.length} ${mine.length === 1 ? "brief fits" : "briefs fit"} <b>you, ${first}.</b>` : "Your matches land <b>here.</b>"}
        sub={onWay > 0 ? `<b>${inrShort(onWay)}</b> more is on its way from open deals.` : "Briefs where you meet what the brand asked for: talent, size, city and language. You decide what to apply for."}
        actions={<>
          {c.handle && <a className="cx-btn" href={`/m/${c.handle}`}>My media kit</a>}
          {myMoves[0] ? <a className="cx-btn gold" href={`/creator/deals/${myMoves[0].d.id}`}>Open your next deal</a>
            : nextBrief ? <a className="cx-btn gold" href={`/creator/o/${nextBrief.k.slug}`}>See your best match</a>
            : <a className="cx-btn gold" href="/creator/pitch">Pitch an idea</a>}
        </>} />

      {view === "home" && stories.length > 0 && (
        <nav className="cx-stories" aria-label="Your brands">
          {stories.map((s) => (
            <a key={s.id} className="cx-story" href={`/creator/deals/${s.id}`}>
              <span className={s.on ? "cx-ring on" : "cx-ring"}><Av name={s.brand} square seed={s.id} /></span>
              <b>{s.brand}</b><small>{s.state}</small>
            </a>
          ))}
        </nav>
      )}

      {view === "home" && <Needs items={needs} empty="No deal needs your action and you've applied to every brief that fits. New briefs come in every week." />}

      <Kpis label="Your deals at a glance" items={[
        { feat: true, label: "On the way", value: inrShort(onWay), foot: due ? `${inrShort(due)} due${agreed ? ` · ${inrShort(agreed)} agreed` : ""}` : agreed ? "agreed, waiting for brand payment" : "nothing due right now", href: "/creator/earnings" },
        { label: "Campaigns done", value: nPaid, foot: `${nLive} live · ${nSelected} selected`, href: "/creator/applications" },
        { label: "Colatch Score", value: sc.score, chip: sc.tier, foot: tp.nxt ? `${tp.gap} points to ${tp.nxt.tier}` : "Top tier", href: "/creator/score", icon: "score" },
        { label: "Avg views per post", value: views ? compact(Math.round(Number(views))) : "—", foot: views ? "across your posts with Colatch" : "shows after your first post", href: "/creator/earnings", icon: "eye" },
      ]} />

      {early.length > 0 && (
        <div className="note info"><b>{early.length} more {early.length === 1 ? "brief is" : "briefs are"} open to Icon creators first.</b> {early.length === 1 ? "It opens" : "They open"} to you within 24 hours. <a className="cx-link" href="/creator/score">How to get there →</a></div>
      )}

      <div className="cx-grid">
        <div className="cx-stack">
          {view === "home" && (
            <Card id="sheet-mine" title="Your move" extra={<span className="cx-muted cx-small">{myMoves.length + waiting.length + pendingApps.length ? `${myMoves.length} on you · ${waiting.length + pendingApps.length} waiting on others` : "All clear"}</span>}>
              {myMoves.length + waiting.length + pendingApps.length ? <div className="cx-list">
                {myMoves.map(({ d, m }) => <Li key={d.id} href={`/creator/deals/${d.id}`}><Av name={d.brand || "Brand"} square seed={d.id} /><div className="cx-grow"><b>{m.forCreator}</b><small>{`${d.brand || "Brand"} · ${d.deliverable || "Deal"}`}</small></div><span className="cx-end"><Pill tone="gold">Your move</Pill></span></Li>)}
                {waiting.map(({ d, m }) => <Li key={d.id} href={`/creator/deals/${d.id}`}><Av name={d.brand || "Brand"} square seed={d.id} /><div className="cx-grow"><b>{m.forCreator}</b><small>{`${d.brand || "Brand"} · ${d.deliverable || "Deal"}`}</small></div><span className="cx-end"><Pill tone="soft">Waiting</Pill></span></Li>)}
                {pendingApps.map((a) => <Li key={a.id} href={`/creator/o/${a.slug}`}><Av name={a.title} square seed={a.id} /><div className="cx-grow"><b>{a.status === "shortlisted" ? "Shortlisted: the brand decides next" : "Applied: Colatch is reviewing"}</b><small>{a.title}</small></div><span className="cx-end"><Pill tone="soft">Waiting</Pill></span></Li>)}
              </div> : <Empty title="Nothing waiting on you." action={<a className="cx-btn sm" href="/creator/applications">See my deals</a>}>No deal needs your action. New briefs come in every week.</Empty>}
            </Card>
          )}

          <Card id="briefs" title="Briefs that fit you" extra={<a className="cx-link cx-small" href="/creator?view=foryou">{mine.length ? `See all ${mine.length}` : "Edit what I do"}</a>}>
            {mine.length ? briefCards(view === "foryou" ? shown : mine.slice(0, 4))
              : <Empty title="No open brief fits you right now." action={<a className="cx-btn sm" href="/creator/profile">Improve my profile</a>}>New briefs come in every week. A complete profile with your best reels helps you rank higher.</Empty>}
            {view === "foryou" && mine.length > PAGE && <p style={{ margin: "12px 0 0" }}>{showAll ? <a className="cx-btn sm" href="/creator?view=foryou#briefs">Show the top {PAGE}</a> : <a className="cx-btn sm" href="/creator?view=foryou&briefs=all#briefs">Show all {mine.length} briefs</a>}</p>}
          </Card>

          {view === "foryou" && unlockable.length > 0 && (
            <Card id="unlock" title="Unlock by completing your profile" extra={<a className="cx-link cx-small" href="/creator/profile">Update profile</a>}>
              <div className="cx-list">{unlockable.slice(0, 5).map(({ k, m }) => (
                <Li key={k.id}><Av name={brandLabel(k)} square seed={k.id} /><div className="cx-grow"><b>{k.title}</b><small>{brandLabel(k)}</small>
                  <span className="cx-pills">{m.blockers.map((b) => <Pill key={b} tone="bad">{b}</Pill>)}{requirementChips(k).slice(0, 3).map((r) => <Pill key={"r" + r} tone="soft">{r}</Pill>)}</span></div></Li>
              ))}</div>
            </Card>
          )}

          {view === "home" && (
            <Card title="Paid by month" extra={<span className="cx-muted cx-small">Last six months</span>}>
              <ColChart data={paidSeries.months.map((m, i, a) => ({ label: m.label, v: m.total, v2: i === a.length - 1 ? onWay : 0, cur: i === a.length - 1 }))} fmt={inrShort} label="Payouts to you per month, with money still on the way this month"
                legend={[{ label: "Paid", color: "var(--bar-hi)" }, { label: "On the way", color: "var(--bar-soft)" }]} />
            </Card>
          )}
        </div>

        <div className="cx-stack">
          <Card title="Colatch Score" extra={<Pill tone="gold">{sc.tier}</Pill>}>
            <div className="cx-score"><b>{sc.score}</b><small>/ 100</small></div>
            {tp.nxt ? <>
              <div className="cx-prog" role="progressbar" aria-valuemin={tp.cur.min} aria-valuemax={tp.nxt.min} aria-valuenow={sc.score} aria-label={`Progress to ${tp.nxt.tier}`}><i style={{ width: `${tp.pct}%` }} /></div>
              <p className="cx-small cx-muted" style={{ margin: "8px 0 0" }}>{sc.next?.need || <><b>{tp.gap} {tp.gap === 1 ? "point" : "points"}</b> to {tp.nxt.tier}.</>}</p>
            </> : <p className="cx-small cx-muted" style={{ margin: "8px 0 0" }}>Top tier. Every brand sees you first.</p>}
            <p style={{ margin: "12px 0 0" }}><a className="cx-link" href="/creator/score">See how to grow it →</a></p>
          </Card>
          <Card title="Coming up">
            {soon.length ? <div className="cx-list">{soon.map((e, i) => (
              <Li key={i} href={e.href}><DateBox t={e.w.t} /><div className="cx-grow"><b>{e.title}</b><small>{e.sub}</small></div></Li>
            ))}</div> : <Empty title="Nothing dated yet.">Go-live dates and brief deadlines appear here.</Empty>}
          </Card>
          <Card title="Latest activity">
            {feed.length ? <div className="cx-feed">{feed.map((f, i) => (
              <Li key={i} href={f.href}><FeedIcon kind={f.kind} /><div className="cx-grow"><b>{f.text}</b><small>{f.sub}</small></div></Li>
            ))}</div> : <Empty title="No activity yet.">Drafts, approvals, posts going live and payouts appear here.</Empty>}
          </Card>
          <Card title="Your profile" extra={<a className="cx-link cx-small" href="/creator/profile">Edit</a>}>
            {tags.length || c.city || c.followers
              ? <span className="cx-pills">{[...tags, ...(c.city ? [c.city] : []), ...(c.followers ? [`${compact(c.followers)} followers`] : [])].slice(0, 8).map((t) => <Pill key={t} tone="soft">{t}</Pill>)}</span>
              : <p className="cx-small cx-muted" style={{ margin: 0 }}>Add what you do, your city and followers to see more briefs.</p>}
          </Card>
        </div>
      </div>
    </PublicShell>
  );
}
