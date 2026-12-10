// Inbox, Content and Calendar on real data: deal messages, drafts and posts, and the dates on each deal.
import { PageHead, Kpis, Card, Pill, WhoCell, Av, Li, DateBox, Empty, HubTabs } from "../parts";
import { day } from "@/components/team/labels";
import { ageText, shortDay, istDayStart } from "@/lib/net/dashboard";
import { scopeSql, scopedDeals, rows, dealHref, nameOf, when, num, DRAFT, DRAFT_TONE, STAGE } from "./scope";

const SENDER = { creator: "Creator", brand: "Brand", team: "Colatch" };
const clip = (s, n = 110) => { const t = String(s || "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1) + "…" : t; };
const safeUrl = (u) => (/^https?:\/\//i.test(String(u || "")) ? String(u) : null);
const DAY = 864e5;

function tabs(base, f, list) {
  return <HubTabs label="Filter" tabs={list.map(([k, label]) => ({ href: k ? `${base}?f=${k}` : base, label, on: (f || "") === k }))} />;
}

/** Every deal thread the viewer can see, newest first, with unread counts for this reader. */
export async function Inbox({ who, reader, base, f }) {
  const s = scopeSql(who);
  // A brand reads and writes as the campaign (its shortlist page), so its reader id is the deal's campaign id.
  const perCamp = who.role === "brand";
  const rid = perCamp ? "CAST(c.id AS TEXT)" : "?";
  const idBind = perCamp ? [] : [String(reader.id)];
  const mine = `(m.sender_kind = ? AND COALESCE(m.sender_id, '') = ${rid})`;
  const threads = await rows(
    `SELECT m.deal_id, COUNT(*) AS total, MAX(m.created_at) AS last_at,
       SUM(CASE WHEN NOT ${mine} AND (r.last_read_at IS NULL OR m.created_at > r.last_read_at) THEN 1 ELSE 0 END) AS unread
     FROM deal_messages m JOIN creator_deals d ON d.id = m.deal_id JOIN campaigns c ON c.id = d.campaign_id
     LEFT JOIN deal_reads r ON r.deal_id = m.deal_id AND r.reader_kind = ? AND r.reader_id = ${rid}
     WHERE ${s.where} GROUP BY m.deal_id ORDER BY MAX(m.created_at) DESC LIMIT 300`,
    reader.kind, ...idBind, reader.kind, ...idBind, ...s.bind
  );
  const ids = threads.map((t) => t.deal_id);
  const last = ids.length ? await rows(
    `SELECT * FROM (SELECT m.deal_id, m.body, m.sender_kind, m.sender_id, m.created_at,
       row_number() OVER (PARTITION BY m.deal_id ORDER BY m.created_at DESC, m.id DESC) AS rn
       FROM deal_messages m WHERE m.deal_id IN (${ids.map(() => "?").join(",")})) x WHERE rn = 1`, ...ids) : [];
  const lastBy = Object.fromEntries(last.map((m) => [m.deal_id, m]));
  const deals = Object.fromEntries((ids.length ? await scopedDeals(who, `AND d.id IN (${ids.map(() => "?").join(",")})`, ...ids) : []).map((d) => [d.id, d]));
  const now = Date.now();
  const all = threads.filter((t) => deals[t.deal_id]).map((t) => {
    const m = lastBy[t.deal_id] || {};
    const fromMe = m.sender_kind === reader.kind && String(m.sender_id ?? "") === String(perCamp ? deals[t.deal_id].campaign_id : reader.id);
    return { ...t, unread: num(t.unread), total: num(t.total), d: deals[t.deal_id], m, fromMe, t: when(t.last_at) };
  });
  const unread = all.filter((x) => x.unread > 0);
  const waiting = all.filter((x) => !x.fromMe && x.m.sender_kind && x.m.sender_kind !== reader.kind);
  const week = all.filter((x) => x.t && now - x.t < 7 * DAY).length;
  const shown = f === "unread" ? unread : f === "waiting" ? waiting : all;
  return <>
    <PageHead title="Inbox" sub="Every deal conversation in one place. Phone numbers, emails and payment ids are hidden automatically so deals stay on Colatch." />
    <Kpis items={[
      { feat: true, label: "Conversations", value: all.length, foot: "deals with messages", icon: "inbox" },
      { label: "Unread", value: unread.reduce((a, x) => a + x.unread, 0), foot: `in ${unread.length} ${unread.length === 1 ? "thread" : "threads"}`, icon: "inbox" },
      { label: "Waiting on you", value: waiting.length, foot: "last message from the other side", icon: "spark" },
      { label: "Active this week", value: week, foot: "threads with a new message", icon: "spark" },
    ]} />
    {tabs(base, f, [["", "All"], ["unread", `Unread (${unread.length})`], ["waiting", `Waiting on you (${waiting.length})`]])}
    <Card title={f === "unread" ? "Unread" : f === "waiting" ? "Waiting on you" : "All conversations"}>
      {shown.length ? <div className="cx-list">{shown.map((x) => {
        const d = x.d;
        const who2 = who.role === "creator" ? { name: d.brand || "Brand", sub: d.camp || "Campaign", square: true } : { name: nameOf(d), sub: `${d.brand || "Brand"}, ${d.camp || "campaign"}`, photo: d.profile_pic };
        const by = x.fromMe ? "You" : SENDER[x.m.sender_kind] || "";
        return (
          <Li key={x.deal_id} href={dealHref(who.role, d)}>
            <Av name={who2.name} photo={who2.photo} square={who2.square} seed={who2.name} />
            <div className="cx-grow"><b>{who2.name}<span className="cx-muted" style={{ fontWeight: 400 }}> · {who2.sub}</span></b><small>{by ? `${by}: ` : ""}{clip(x.m.body)}</small></div>
            <span className="cx-end">{x.unread > 0 && <Pill tone="solid">{x.unread} new</Pill>}<span className="cx-small cx-muted">{ageText(x.t, now)}</span></span>
          </Li>
        );
      })}</div> : <Empty title={all.length ? "Nothing in this view." : "No messages yet."}>{all.length ? "Switch to All to see every thread." : "Messages start inside a deal. Open a deal and write the first one."}</Empty>}
    </Card>
  </>;
}

/** Drafts waiting for review and posts that are live, with their numbers. */
export async function Content({ who, base, f }) {
  const deals = (await scopedDeals(who, "AND d.stage <> 'cancelled' AND (d.draft_url IS NOT NULL OR d.post_url IS NOT NULL OR d.draft_status <> 'none')"));
  const review = deals.filter((d) => d.draft_status === "submitted");
  const changes = deals.filter((d) => d.draft_status === "changes");
  const live = deals.filter((d) => d.post_url);
  const views = live.reduce((a, d) => a + num(d.actual_views), 0);
  const eng = live.reduce((a, d) => a + num(d.likes) + num(d.comments), 0);
  const shown = f === "review" ? review : f === "live" ? live : deals;
  const role = who.role;
  return <>
    <PageHead title={role === "brand" ? "Content & drafts" : "Content"} sub={role === "brand" ? "Drafts creators sent you to approve, and the posts that are live, with their numbers." : "Every draft and live post across all campaigns. Open one to approve, ask for changes or log results."} />
    <Kpis items={[
      { feat: true, label: "Drafts to review", value: review.length, foot: review.length ? `oldest ${ageText(Math.min(...review.map((d) => when(d.draft_submitted_at) ?? Date.now())), Date.now())} ago` : "nothing waiting", icon: "spark" },
      { label: "Changes asked", value: changes.length, foot: "back with the creator", icon: "spark" },
      { label: "Live posts", value: live.length, foot: `${deals.length} pieces of content in all`, icon: "spark" },
      { label: "Views on live posts", value: views.toLocaleString("en-IN"), foot: `${eng.toLocaleString("en-IN")} likes and comments`, icon: "spark" },
    ]} />
    {tabs(base, f, [["", `All (${deals.length})`], ["review", `To review (${review.length})`], ["live", `Live (${live.length})`]])}
    <Card title="Content" flush>
      {shown.length ? <div className="cx-tw"><table className="cx-dt cards">
        <thead><tr><th>Creator</th><th>Campaign</th><th>Draft</th><th>Post</th><th>Views</th><th>Go-live</th></tr></thead>
        <tbody>{shown.map((d) => (
          <tr key={d.id}>
            <td className="first"><a href={dealHref(role, d)}><WhoCell name={nameOf(d)} sub={d.deliverable || ""} photo={d.profile_pic} /></a></td>
            <td data-l="Campaign">{d.camp || "—"}<div className="cx-small cx-muted">{d.brand}</div></td>
            <td data-l="Draft">{safeUrl(d.draft_url) ? <a href={safeUrl(d.draft_url)} target="_blank" rel="noopener noreferrer"><Pill tone={DRAFT_TONE[d.draft_status] || "soft"}>{DRAFT[d.draft_status] || d.draft_status}</Pill></a> : <Pill tone={DRAFT_TONE[d.draft_status] || "soft"}>{DRAFT[d.draft_status] || d.draft_status}</Pill>}</td>
            <td data-l="Post">{safeUrl(d.post_url) ? <a href={safeUrl(d.post_url)} target="_blank" rel="noopener noreferrer">View post ↗</a> : <span className="cx-muted">Not live</span>}</td>
            <td data-l="Views">{d.post_url ? num(d.actual_views).toLocaleString("en-IN") : "—"}</td>
            <td data-l="Go-live">{d.go_live_date ? day(d.go_live_date) : "—"}</td>
          </tr>
        ))}</tbody>
      </table></div> : <Empty title="No content here yet.">Drafts and posts show here once creators send them.</Empty>}
    </Card>
  </>;
}

/** The creator's dates: go-live days, draft due days, auto-approvals and shoots, from their own deals. */
export async function Calendar({ who }) {
  const deals = await scopedDeals(who, "AND d.stage <> 'cancelled'");
  const now = Date.now(), today = istDayStart(now);
  const ev = [];
  const seenShoot = new Set();
  for (const d of deals) {
    const brand = d.brand || "Brand", href = dealHref("creator", d);
    const g = when(d.go_live_date);
    if (g && !d.post_url) {
      ev.push({ t: g, kind: "Go live", tone: "solid", title: `${brand} · post goes live`, sub: d.deliverable || d.camp, href });
      if (["none", "changes"].includes(d.draft_status)) ev.push({ t: g - 2 * DAY, kind: "Draft due", tone: "gold", title: `Send your draft to ${brand}`, sub: "2 days before go-live", href });
    }
    const a = when(d.auto_approve_at);
    if (a && d.draft_status === "submitted") ev.push({ t: a, kind: "Auto-approve", tone: "soft", title: `${brand} draft approves itself`, sub: "if the brand doesn't review it first", href });
    const s = when(d.shoot_date);
    if (s && !seenShoot.has(d.campaign_id)) { seenShoot.add(d.campaign_id); ev.push({ t: s, kind: "Shoot", tone: "out", title: `Shoot · ${d.camp || brand}`, sub: brand, href }); }
    const p = when(d.paid_at);
    if (p) ev.push({ t: p, kind: "Paid", tone: "done", title: `${brand} payout sent`, sub: d.deliverable || d.camp, href });
  }
  ev.sort((a, b) => a.t - b.t);
  const late = ev.filter((e) => e.t < today && (e.kind === "Go live" || e.kind === "Draft due"));
  const next = ev.filter((e) => e.t >= today && e.t < today + 60 * DAY);
  const past = ev.filter((e) => e.t < today && e.t >= today - 30 * DAY && !late.includes(e)).reverse();
  const week = next.filter((e) => e.t < today + 7 * DAY).length;
  const group = (list) => { const m = new Map(); for (const e of list) { const k = istDayStart(e.t); (m.get(k) || m.set(k, []).get(k)).push(e); } return [...m.entries()]; };
  const List = ({ list, empty }) => list.length ? <div className="cx-list">{group(list).map(([k, es]) => es.map((e, i) => (
    <Li key={k + "-" + i} href={e.href}>{i === 0 ? <DateBox t={k} /> : <span className="cx-datebox" aria-hidden="true" style={{ visibility: "hidden" }}><b>0</b></span>}
      <div className="cx-grow"><b>{e.title}</b><small>{shortDay(k)} · {e.sub}</small></div><span className="cx-end"><Pill tone={e.tone}>{e.kind}</Pill></span></Li>
  )))}</div> : <Empty>{empty}</Empty>;
  return <>
    <PageHead title="Calendar" sub="Every date on your deals: when drafts are due, when posts go live and when you were paid." />
    <Kpis items={[
      { feat: true, label: "This week", value: week, foot: "dates in the next 7 days", icon: "cal" },
      { label: "Next 60 days", value: next.length, foot: "go-lives, drafts and shoots", icon: "cal" },
      { label: "Overdue", value: late.length, foot: late.length ? "a post or draft is past its date" : "you're on time", icon: "spark" },
      { label: "Active deals", value: deals.filter((d) => !["paid"].includes(d.stage)).length, foot: `${STAGE.confirmed.toLowerCase()} or live`, icon: "spark" },
    ]} />
    {late.length > 0 && <Card title="Overdue"><List list={late} /></Card>}
    <div className="cx-two">
      <Card title="Coming up"><List list={next} empty="Nothing in the next 60 days. Dates show here once a brand confirms a go-live day." /></Card>
      <Card title="Last 30 days"><List list={past} empty="Nothing in the last 30 days." /></Card>
    </div>
  </>;
}
