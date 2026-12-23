import { redirect } from "next/navigation";
import TeamShell from "../../../_ui/TeamShell";
import { flashUrl } from "../../../_ui/flash";
import { requireTeam } from "../../_guard";
import { audit, can } from "@/lib/net/security";
import { env } from "@/lib/net/env";
import { lookupProfile, metaReady } from "@/lib/net/meta";
import { upsertFromInstagram, aiReview, compact, inr, erBand, tierFor, int, str, NICHES, CREATOR_STATUSES, DEAL_STAGES, STAGE_LABEL, creatorPlatforms } from "@/lib/net/creators";
import { SKILLS, list } from "@/lib/net/match";
import { appStatusLabel, creatorStatusLabel, day } from "@/components/team/labels";
import { dealStepName } from "@/components/team/dealStep";
import { formatAudience, audienceSourceLabel, audienceSummary } from "@/lib/net/audience";
import { findSimilar } from "@/lib/net/lookalike";
import { AudienceBars, PlatformList } from "../../../_ui/CreatorProfileFields";
import { inrShort } from "@/lib/net/dashboard";
import { growth } from "@/lib/net/metrics";
import { campaignRecord } from "@/lib/net/network";
import { DataTable, Grid, Section, Card, AsideCard, Pill, Avatar } from "@/components/ui";
import { ContactBar } from "@/components/cx/Contact";
import { phoneDigits, emailOf } from "@/lib/net/contact";

const SOURCE = { csv: "from a sheet", manual: "by hand", discovery: "from Discover creators", instagram: "from Instagram", campaign: "from a mass campaign", signup: "when they signed up" };

export const metadata = { title: "Creator", robots: { index: false, follow: false } };

async function act(fd) {
  "use server";
  const id = String(fd.get("id") ?? "");
  const action = String(fd.get("action") ?? "");
  const me = await requireTeam("shortlist", `/team/creators/${encodeURIComponent(id)}`);
  let msg = "", bad = false;
  try {
    if (action === "save") {
      const followers = int(fd.get("followers"));
      await env.DB.prepare(
        `UPDATE creators SET name=?, skills=?, niche=?, city=?, state=?, language=?, gender=?, followers=?, avg_views=?, engagement_rate=?,
         email=?, phone=?, rate_reel=?, rate_story=?, rate_post=?, status=?, tags=?, notes=?, portfolio_links=?, tier=?, updated_at=datetime('now') WHERE id=?`
      ).bind(str(fd.get("name")), fd.getAll("skills").map(String).join(", ") || null, fd.getAll("niche").map(String).join(", ") || null,
        str(fd.get("city")), str(fd.get("state")), str(fd.get("language")), str(fd.get("gender")), followers, int(fd.get("avg_views")),
        fd.get("engagement_rate") ? parseFloat(String(fd.get("engagement_rate"))) || null : null, str(fd.get("email")), str(fd.get("phone")),
        int(fd.get("rate_reel")), int(fd.get("rate_story")), int(fd.get("rate_post")), String(fd.get("status") || "new"), str(fd.get("tags")),
        str(fd.get("notes")), str(fd.get("portfolio_links")), tierFor(followers), id).run();
      msg = "Profile saved.";
    } else if (action === "contact") {
      // Quick add from the top of the profile: only the phone and email change, and only the ones filled in.
      const phone = str(fd.get("phone")), email = str(fd.get("email"));
      if (!phone && !email) throw new Error("Type a phone number or an email first.");
      if (phone && !phoneDigits(phone)) throw new Error("That phone number doesn't look right. Use 10 digits, or + and the country code.");
      if (email && !emailOf(email)) throw new Error("That email doesn't look right.");
      await env.DB.prepare("UPDATE creators SET phone = COALESCE(?, phone), email = COALESCE(?, email), updated_at = datetime('now') WHERE id = ?").bind(phone, email, id).run();
      await audit({ kind: "team", id: me.id }, "creator.contact_saved", "creator", id, { phone: Boolean(phone), email: Boolean(email) });
      msg = "Contact details saved.";
    } else if (action === "contacted") {
      // The team records that they reached out. Statuses further along are never moved back.
      await env.DB.prepare("UPDATE creators SET status = 'contacted', updated_at = datetime('now') WHERE id = ? AND COALESCE(status, 'new') IN ('new', 'shortlisted')").bind(id).run();
      await audit({ kind: "team", id: me.id }, "creator.contacted", "creator", id, { by: me.name || me.email });
      msg = "Marked as contacted today.";
    } else if (action === "refresh") {
      const row = await env.DB.prepare("SELECT handle FROM creators WHERE id=?").bind(id).first();
      if (row) { await upsertFromInstagram(env, await lookupProfile(env, row.handle)); await env.DB.prepare("UPDATE creators SET verified=1 WHERE id=?").bind(id).run(); }
      msg = "Refreshed from Instagram.";
    } else if (action === "review") {
      // The standalone AI reviewer page is not ported; the same review runs from here when Instagram is connected.
      const row = await env.DB.prepare("SELECT handle FROM creators WHERE id=?").bind(id).first();
      if (row) {
        const p = await lookupProfile(env, row.handle);
        const { review, engine } = await aiReview(env, p);
        await env.DB.prepare("UPDATE creators SET quality_score=?, verified=1 WHERE id=?").bind(review.score, id).run();
        await env.DB.prepare("INSERT INTO profile_reviews (id, creator_id, handle, score, summary, report_json, engine) VALUES (?,?,?,?,?,?,?)")
          .bind(crypto.randomUUID(), id, p.handle, review.score, review.summary, JSON.stringify(review), engine).run();
        msg = `Reviewed: ${review.score}/100. ${review.verdict}`;
      }
    } else if (action === "owner") {
      await env.DB.prepare("UPDATE creators SET owner_verified=1 WHERE id=?").bind(id).run();
      // Verifying ownership also clears a pending claim, so the account can see this creator's deals and payouts.
      const cl = await env.DB.prepare("UPDATE creator_accounts SET claim_status='own', claim_verified_by=? WHERE creator_id=? AND claim_status='pending'").bind(me.email, id).run();
      await audit({ kind: "team", id: me.email }, "creator.owner_verified", "creator", id, { claims_cleared: cl.meta?.changes || 0 });
      msg = cl.meta?.changes ? "Ownership verified. The creator's account can now see their deals." : "Ownership marked verified.";
    } else if (action === "audience_check" || action === "audience_uncheck") {
      // Marks the creator's self-reported split as checked against their Insights screenshot (or undoes it).
      const checked = action === "audience_check";
      const r = await env.DB.prepare("UPDATE creators SET audience_source = ? WHERE id = ? AND audience IS NOT NULL").bind(checked ? "team_checked" : "self_reported", id).run();
      if (!r.meta?.changes) throw new Error("This creator has no audience numbers to check yet.");
      await audit({ kind: "team", id: me.email }, checked ? "audience.checked" : "audience.unchecked", "creator", id);
      msg = checked ? "Audience marked as checked against the screenshot." : "Audience check removed. It shows as self-reported again.";
    } else if (action === "deal") {
      // A hand-made CRM deal starts in a pipeline stage; confirmed/live/paid only come from the deal steps.
      const stage = String(fd.get("stage") || "shortlisted");
      if (!["shortlisted", "contacted", "negotiating"].includes(stage)) throw new Error("New deals start as shortlisted, contacted or negotiating.");
      const fee = int(fd.get("fee"));
      if (fee != null && (fee < 0 || fee > 1e8)) throw new Error("Enter the fee in rupees.");
      const dealId = crypto.randomUUID();
      await env.DB.prepare("INSERT INTO creator_deals (id, creator_id, brand, deliverable, stage, fee, expected_views, go_live_date, notes) VALUES (?,?,?,?,?,?,?,?,?)")
        .bind(dealId, id, str(fd.get("brand")), str(fd.get("deliverable")), stage, fee,
          int(fd.get("expected_views")), str(fd.get("go_live_date")), str(fd.get("notes"))).run();
      await audit({ kind: "team", id: me.email }, "deal.create", "deal", dealId, { creator: id, manual: true });
      msg = "Added to the CRM.";
    }
  } catch (e) {
    bad = true;
    if (e?.code) { console.error("[team/creator]", action, e); msg = "Something went wrong, nothing was saved."; }
    else msg = e instanceof Error ? e.message : "Something went wrong.";
  }
  redirect(msg ? flashUrl(`/team/creators/${id}`, bad ? "err" : "ok", msg) : `/team/creators/${id}`);
}

export default async function Page({ params, searchParams }) {
  const me = await requireTeam();
  const id = params.id;
  const flash = searchParams?.err || searchParams?.ok || (searchParams?.saved ? "Saved." : "");
  const tone = searchParams?.err ? "bad" : "good";

  const c = await env.DB.prepare("SELECT * FROM creators WHERE id = ?").bind(id).first();
  if (!c) redirect("/team/creators");
  const deals = (await env.DB.prepare("SELECT * FROM creator_deals WHERE creator_id=? ORDER BY created_at DESC").bind(id).all()).results ?? [];
  const apps = (await env.DB.prepare("SELECT a.*, k.title, k.slug, k.id AS cid FROM campaign_applications a JOIN campaigns k ON k.id=a.campaign_id WHERE a.creator_id=? OR a.handle=? ORDER BY a.created_at DESC").bind(id, c.handle).all()).results ?? [];
  const review = await env.DB.prepare("SELECT score, summary, engine, created_at FROM profile_reviews WHERE handle=? ORDER BY created_at DESC LIMIT 1").bind(c.handle).first();
  const hasAccount = await env.DB.prepare("SELECT email FROM creator_accounts WHERE creator_id=?").bind(id).first();
  const b = erBand(c.engagement_rate, c.followers);
  const ownerOk = Boolean(c.owner_verified);
  const claims = (await env.DB.prepare("SELECT email, created_at FROM creator_accounts WHERE creator_id=? AND claim_status='pending'").bind(c.id).all().catch(() => ({ results: [] }))).results ?? [];
  const vcode = c.verify_code;
  const skills = list(c.skills);
  // Niche chips match case-insensitively ("food" ticks "Food") and save the canonical spelling. A stored niche that is
  // not in the list gets its own ticked chip, so saving the profile never drops it.
  const niches = list(c.niche);
  const nicheOn = new Set(niches.map((n) => String(n).trim().toLowerCase()));
  const extraNiches = niches.filter((n) => !NICHES.some((x) => x.toLowerCase() === String(n).trim().toLowerCase()));
  // The status select always contains the creator's current value, so saving never silently changes it.
  const statuses = c.status && !CREATOR_STATUSES.includes(c.status) ? [c.status, ...CREATOR_STATUSES] : CREATOR_STATUSES;
  const ig = metaReady(env);
  const hidden = (a) => <><input type="hidden" name="id" value={id} /><input type="hidden" name="action" value={a} /></>;
  const aud = formatAudience(c.audience);
  const ins = typeof c.insights === "string" ? JSON.parse(c.insights) : c.insights;
  const mt = typeof c.metrics === "string" ? JSON.parse(c.metrics) : c.metrics;
  const [platforms, record, grow] = await Promise.all([creatorPlatforms(env, id), campaignRecord(id).catch(() => []), growth(id).catch(() => null)]);
  const canEdit = can(me.role, "shortlist");
  // Private shipping address for product seeding: shown to team members who run deals, never to brands.
  const address = canEdit ? await env.DB.prepare("SELECT name, line1, line2, city, state, pincode, phone, updated_at FROM creator_addresses WHERE creator_id = ?").bind(id).first().catch(() => null) : null;
  let similar = [];
  let similarErr = "";
  try { similar = await findSimilar(env, c, { limit: 8 }); } catch (e) { console.error("[team/creator] similar", e); similarErr = "Similar creators could not be loaded right now."; }

  const contacted = await env.DB.prepare("SELECT at, detail FROM audit_log WHERE entity = 'creator' AND entity_id = ? AND action = 'creator.contacted' ORDER BY id DESC LIMIT 1").bind(id).first().catch(() => null);
  const contactedBy = contacted ? (typeof contacted.detail === "string" ? JSON.parse(contacted.detail) : contacted.detail)?.by : null;
  const views = mt?.median_views || (c.avg_views > 0 ? Math.round(c.avg_views) : null);
  const editing = searchParams?.edit === "1", adding = searchParams?.contact === "1", dealing = searchParams?.deal === "1";
  const url = `/team/creators/${id}`;
  const fromIg = Boolean(c.last_synced_at);
  const src = fromIg ? `Instagram, ${day(c.last_synced_at)}` : "from a sheet, not checked";
  // A missing number always says so in words, and says what would fill it.
  const N = (v, note, missing, f = (x) => compact(Math.round(Number(x)))) => (v != null && v !== "" && v !== false ? { v: f(v), note } : { note: missing });
  const heads = [
    ["Followers", N(c.followers, `${c.tier || tierFor(c.followers)} · ${src}`, "Not in the sheet")],
    [mt?.median_views ? "Typical reel views" : "Average views", N(views, mt?.median_views ? `middle of last ${mt.posts} posts` : src, ig ? "Refresh from Instagram" : "Needs Instagram connected")],
    ["Engagement", N(c.engagement_rate, b.label, ig ? "Refresh from Instagram" : "Needs Instagram connected", (x) => `${x}%`)],
    ["Reel rate", N(c.rate_reel, "what they charge", "Ask, then save it in Edit", inrShort)],
    ["Cost per view", N(c.rate_reel && views ? c.rate_reel / views : null, "reel rate ÷ views", "Needs a rate and views", (x) => `₹${x.toFixed(2)}`)],
    ["Quality score", N(c.quality_score, review ? `reviewed ${day(review.created_at)}` : "out of 100", "Not reviewed yet", (x) => `${x}/100`)],
  ];
  const soc = (rows) => { const known = rows.filter(([, v]) => v || v === 0), gone = rows.filter(([, v]) => !(v || v === 0)).map(([l]) => l.toLowerCase()); return <>
    {known.length > 0 && <dl className="cx-soc">{known.map(([l, v]) => <div key={l}><dt>{l}</dt><dd>{v}</dd></div>)}</dl>}
    {gone.length > 0 && <p className="hint" style={{ margin: known.length ? "14px 0 0" : 0 }}>Not known yet: {gone.join(", ")}.</p>}</>; };
  const big = (v) => (v != null ? compact(Math.round(Number(v))) : null);
  const display = c.name || "@" + c.handle;
  const nicheText = niches.slice(0, 2).join(" · ");
  const liveDeals = deals.filter((d) => !["cancelled", "dropped"].includes(d.stage));
  const dealFees = liveDeals.reduce((t, d) => t + Number(d.fee || 0), 0);
  const dealCols = [
    { key: "brand", label: "Brand", render: (d) => <span className="ui-cell"><span className="ui-cell__t">{d.brand || "Brand"}</span>{d.deliverable && <span className="ui-cell__sub">{d.deliverable}</span>}</span> },
    { key: "stage", label: "Stage", primary: true, render: (d) => <Pill tone={["cancelled", "dropped"].includes(d.stage) ? "off" : d.pay_status === "paid" ? "done" : "quiet"}>{dealStepName(d)}</Pill> },
    { key: "fee", label: "Fee", num: true, render: (d) => inr(d.fee) },
    { key: "cpv", label: "CPV", num: true, render: (d) => { const v = d.actual_views || d.expected_views; return d.fee && v ? `₹${(d.fee / v).toFixed(2)}` : "—"; } },
  ];
  const appCols = [
    { key: "title", label: "Opportunity", render: (a) => <span className="ui-cell"><span className="ui-cell__t">{a.title}</span><span className="ui-cell__sub">{day(a.created_at)}</span></span> },
    { key: "match", label: "Match", num: true, render: (a) => a.match_score ?? "—" },
    { key: "status", label: "Status", primary: true, render: (a) => <Pill tone={a.status === "rejected" || a.status === "withdrawn" ? "off" : a.status === "new" ? "wait" : "done"}>{appStatusLabel(a.status)}</Pill> },
  ];

  return (
    <TeamShell active="finder" tabs={false} email={me.email} role={me.role}>
      {flash && <div className={`note ${tone}`} role={tone === "bad" ? "alert" : "status"} style={{ marginBottom: 14 }}>{flash}</div>}
      <header className="cx-prof">
        <a className="cx-prof__back" href="/team/creators">← All creators</a>
        <div className="cx-prof__top">
          <Avatar name={c.name || c.handle} src={c.profile_pic || undefined} size={88} />
          <div style={{ minWidth: 0 }}>
            <h1 className="cx-prof__n">{display}{c.verified ? " ✓" : ""}</h1>
            <p className="cx-prof__s">{[`@${c.handle}`, nicheText || skills.slice(0, 2).join(" · "), [c.city, c.state].filter(Boolean).join(", "), c.language, c.gender].filter(Boolean).join(" · ")}</p>
            <div className="cx-prof__p">
              <Pill tone={c.status === "blacklisted" ? "off" : "gold"}>{creatorStatusLabel(c.status)}</Pill>
              {c.verified ? <Pill tone="done">Numbers checked with Instagram</Pill> : <Pill tone="quiet">Numbers not checked</Pill>}
              {c.network_at && <Pill tone="done">In the Colatch network</Pill>}
              {hasAccount && <Pill tone="done">Has a Colatch login</Pill>}
              {claims.length > 0 && <Pill tone="wait">Someone claims this profile</Pill>}
            </div>
          </div>
          {canEdit && <div className="cx-prof__a">
            <a className="btn" href={`${url}?edit=1#edit`}>Edit</a>
            <a className="btn plum" href={`${url}?deal=1#deals`}>Add a deal</a>
          </div>}
        </div>
        <div className="cx-prof__c" id="contact">
          <ContactBar c={c} addHref={canEdit ? `${url}?contact=1#contact` : ""} />
          {canEdit && <form action={act}>{hidden("contacted")}<button className="cx-ctb">Mark as contacted</button></form>}
          <small>{contacted ? `Last contacted ${day(contacted.at)}${contactedBy ? ` by ${contactedBy}` : ""}` : "Not contacted yet"}</small>
        </div>
        {canEdit && adding && <form action={act} className="form-grid" style={{ marginTop: 16 }}>{hidden("contact")}
          <div className="fld"><label htmlFor="q-phone">Phone / WhatsApp</label><input id="q-phone" name="phone" type="tel" inputMode="tel" defaultValue={c.phone ?? ""} placeholder="98765 43210" /></div>
          <div className="fld"><label htmlFor="q-email">Email</label><input id="q-email" name="email" type="email" defaultValue={c.email ?? ""} placeholder="name@example.com" /></div>
          <div className="row" style={{ gap: 8 }}><button className="btn plum">Save contact</button><a className="btn" href={url}>Cancel</a></div>
        </form>}
      </header>

      <dl className="cx-nums" aria-label="Creator numbers">{heads.map(([l, x]) => <div key={l}><dt>{l}</dt><dd className={x.v ? undefined : "no"}>{x.v || "Not known yet"}</dd><p>{x.note}</p></div>)}</dl>

      <Grid aside={<>
        <AsideCard title="Rates">
          {soc([["Reel", c.rate_reel && inrShort(c.rate_reel)], ["Story", c.rate_story && inrShort(c.rate_story)], ["Post", c.rate_post && inrShort(c.rate_post)]])}
        </AsideCard>

        {(c.notes || c.tags) && <AsideCard title="Team notes">
          {c.notes && <p className="small" style={{ whiteSpace: "pre-line", margin: 0 }}>{c.notes}</p>}
          {c.tags && <p className="tr-why" style={{ margin: c.notes ? "10px 0 0" : 0 }}>{list(c.tags).map((x) => <span key={x} className="tag">{x}</span>)}</p>}
        </AsideCard>}

        <AsideCard id="audience" eyebrow={aud ? (c.audience_source === "team_checked" ? "Checked against screenshot" : "Self-reported") : undefined} title="Audience">
          {aud ? <>
            <p className="aud-src">{audienceSourceLabel(c)}</p>
            <p className="small"><b>{audienceSummary(c)}</b></p>
            <AudienceBars aud={aud} />
            {canEdit && <form action={act} className="row">
              {hidden(c.audience_source === "team_checked" ? "audience_uncheck" : "audience_check")}
              <button className="btn plum sm">{c.audience_source === "team_checked" ? "Undo check" : "Checked against screenshot"}</button>
              {c.audience_source !== "team_checked" && <span className="hint">Ask the creator for an Insights screenshot, compare, then mark it.</span>}
            </form>}
          </> : <p className="hint">No audience split yet. The creator adds it from Instagram Insights on their profile page (Your audience).</p>}
        </AsideCard>

        <AsideCard title="Other platforms">
          {platforms.length ? <PlatformList platforms={platforms} links /> : <p className="hint">Only Instagram so far.</p>}
        </AsideCard>

        {canEdit && <AsideCard eyebrow="Team only" title="Shipping address" foot={<span className="hint">Never share this with brands. Ship products from Colatch or give the courier only.</span>}>
          {address ? <address className="ship-addr">
            {address.name}<br />{address.line1}{address.line2 ? <><br />{address.line2}</> : null}<br />{address.city}{address.state ? `, ${address.state}` : ""} {address.pincode}{address.phone ? <><br />Phone {address.phone}</> : null}
          </address> : <p className="hint">Not added. The creator adds it in their account settings for gifting and product seeding.</p>}
        </AsideCard>}
      </>}>
        <Section id="social" title="All numbers" sub={c.last_synced_at ? `From Instagram, updated ${day(c.last_synced_at)}` : c.followers != null || c.avg_views ? "Typed in or from a sheet. Not checked with Instagram yet." : "No numbers yet."}
          actions={ig && canEdit ? <span className="row" style={{ gap: 8 }}><form action={act}>{hidden("refresh")}<button className="btn sm">Refresh from Instagram</button></form><form action={act}>{hidden("review")}<button className="btn sm">AI review</button></form></span> : null}>
          <Card>
            {soc([["Average reel views", c.avg_views > 0 ? big(c.avg_views) : null], ["Average likes", big(c.avg_likes)], ["Average comments", big(c.avg_comments)], ["Posts", big(c.media_count)]])}
            {!mt && <p className="hint" style={{ margin: "10px 0 0" }}>{ig ? "Press Refresh from Instagram to fill in views, likes, comments, how often they post, best posts and past ads." : "Views, likes, comments, how often they post, best posts and past ads fill in from Instagram once it's connected."}</p>}
            {mt && <><h3 className="cx-soch">Last {mt.posts} posts{mt.from ? `, ${day(mt.from)} to ${day(mt.to)}` : ""}</h3>{soc([["Typical reel views", mt.median_views != null && compact(mt.median_views)], ["Best reel", mt.best_views != null && compact(mt.best_views)], ["Typical engagement", mt.median_er != null && `${mt.median_er}%`], ["Posts a week", mt.per_week != null && mt.per_week], ["Reels", mt.reel_share != null && `${mt.reel_share}%`],
                ["Marked as ads", mt.ads != null && mt.ads], [grow ? `Followers, ${grow.days} days` : "Follower growth", grow && `${grow.change >= 0 ? "+" : ""}${grow.pct}%`]])}
              <p className="hint" style={{ margin: "12px 0 0" }}>Typical means the middle post, so one viral reel doesn't change it. {grow ? "" : "Growth shows once we have two readings at least two weeks apart."}</p>
              {mt.notes.length > 0 && <><h3 className="cx-soch">Worth checking</h3><ul className="cx-notes">{mt.notes.map((x) => <li key={x.k}>{x.text}</li>)}</ul><p className="hint" style={{ margin: "8px 0 0" }}>These are unusual patterns in public numbers, not proof of anything wrong.</p></>}
              {mt.past.length > 0 && <><h3 className="cx-soch">Accounts tagged in posts marked as ads</h3><p className="tr-why" style={{ margin: 0 }}>{mt.past.map((x) => (x.url ? <a key={x.brand} className="tag" href={x.url} target="_blank" rel="noopener noreferrer nofollow">{x.brand}</a> : <span key={x.brand} className="tag">{x.brand}</span>))}</p></>}
              {mt.top.length > 0 && <><h3 className="cx-soch">Best recent posts</h3><p className="tr-why" style={{ margin: 0 }}>{mt.top.map((x) => <a key={x.url} className="tag" href={x.url} target="_blank" rel="noopener noreferrer nofollow">{x.views != null ? `${compact(x.views)} views` : `${compact(x.likes)} likes`} ↗</a>)}</p></>}</>}
            {ins ? <><h3 className="cx-soch">Shared by the creator, last {ins.days} days</h3><dl className="cx-soc">
              {[["Profile visits", ins.profile_views], ["People reached", ins.reach], ["Total views", ins.views], ["People who engaged", ins.accounts_engaged]].filter(([, v]) => v != null).map(([l, v]) => <div key={l}><dt>{l}</dt><dd>{compact(v)}</dd></div>)}</dl></>
              : <p className="hint" style={{ margin: "14px 0 0" }}>Profile visits and reach are private on Instagram. They appear here once the creator connects their Instagram from their Colatch profile.</p>}
          </Card>
        </Section>

        <Section id="about" title="About" sub={`Added ${day(c.created_at) || ""}${SOURCE[c.source] ? ` ${SOURCE[c.source]}` : ""}. ${hasAccount ? `Logs in as ${hasAccount.email}.` : "No Colatch login yet."}`}>
          <Card>
            <div className="stack">
              {claims.length > 0 && <div className="note warn"><b>Pending claim:</b> {claims.map((x) => x.email).join(", ")} joined with this handle. Check it's really them (bio code, DM from the account) before verifying: until then they can't see deals or payouts. <form action={act} style={{ display: "inline" }}>{hidden("owner")}<button className="btn sm">Verify claim</button></form></div>}
              {ownerOk ? <p className="small" style={{ margin: 0 }}><b>Owner verified ✓</b> The creator's account can see their deals and payouts.</p>
                : vcode ? <div className="small" style={{ margin: 0 }}>Bio code <code className="k">{vcode}</code> <form action={act} style={{ display: "inline" }}>{hidden("owner")}<button className="btn sm">Mark verified</button></form></div>
                : <p className="hint" style={{ margin: 0 }}>Ownership not verified yet.</p>}
              {review?.summary && <p className="small" style={{ margin: 0 }}><b>Latest review:</b> {review.summary}</p>}
              {c.bio ? <p className="muted" style={{ whiteSpace: "pre-line", margin: 0 }}>{c.bio}</p> : <p className="hint" style={{ margin: 0 }}>No bio yet.{ig ? " Refresh from Instagram to pull it." : ""}</p>}
            </div>
          </Card>
        </Section>

        <Section id="deals" title="Deals" sub={deals.length ? `${deals.length} in all · ${inrShort(dealFees)} in fees on ${liveDeals.length} active or done` : null}>
          {deals.length ? <DataTable caption="Deals" columns={dealCols} rows={deals} rowHref={(d) => `/team/deals/${d.id}`} /> : <p className="cx-quiet">No deals with this creator yet.</p>}
          {canEdit && <details className="cx-fold" style={{ marginTop: 10 }} open={dealing}><summary>Add a deal</summary><div className="cx-fold__b">
          <form action={act}>
            {hidden("deal")}
            <div className="form-grid tr-asideform">
              <div className="fld full"><label htmlFor="f-team-creators-id-brand-18">Brand</label><input id="f-team-creators-id-brand-18" name="brand" required /></div>
              <div className="fld full"><label htmlFor="f-team-creators-id-deliverable-19">Deliverable</label><input id="f-team-creators-id-deliverable-19" name="deliverable" placeholder="1 Reel + 2 Stories" /></div>
              <div className="fld"><label htmlFor="f-team-creators-id-stage-20">Stage</label><select id="f-team-creators-id-stage-20" name="stage">{["shortlisted", "contacted", "negotiating"].map((s) => <option key={s} value={s}>{STAGE_LABEL[s]}</option>)}</select></div>
              <div className="fld"><label htmlFor="f-team-creators-id-fee-21">Fee ₹</label><input id="f-team-creators-id-fee-21" name="fee" defaultValue={c.rate_reel ?? ""} /></div>
              <div className="fld"><label htmlFor="f-team-creators-id-expected-views-22">Expected views</label><input id="f-team-creators-id-expected-views-22" name="expected_views" defaultValue={c.avg_views ?? ""} /></div>
              <div className="fld"><label htmlFor="f-team-creators-id-go-live-date-23">Go-live date</label><input id="f-team-creators-id-go-live-date-23" name="go_live_date" type="date" /></div>
              <div className="fld full"><label htmlFor="f-team-creators-id-notes-24">Notes</label><input id="f-team-creators-id-notes-24" name="notes" /></div>
            </div>
            <button className="btn plum" style={{ marginTop: 14 }}>Add deal</button>
          </form>
          </div></details>}
        </Section>

        {record.length > 0 && <Section id="record" title="Campaign record" sub={`${record.filter((r) => r.completed_at).length} of ${record.length} completed${c.network_at ? " · in the Colatch creator network" : ""}`}>
          <DataTable caption="Campaign record" rows={record} rowHref={(r) => `/team/mass/${r.campaign_id}/creator/${r.id}`} columns={[
            { key: "title", label: "Campaign", render: (r) => <>{r.title}{r.client ? <span className="hint"> · {r.client}</span> : null}</> },
            { key: "state", label: "Result", render: (r) => <Pill tone={r.issue ? "bad" : r.completed_at ? "done" : undefined}>{r.issue ? "Problem reported" : r.paid_at ? "Completed and paid" : r.completed_at ? "Completed" : r.dropped_at ? "Dropped out" : r.decision === "rejected" ? "Not selected" : "In progress"}</Pill> },
            { key: "when", label: "Joined", render: (r) => day(r.created_at) }]} />
        </Section>}

        {apps.length > 0 && <Section id="applications" title="Applications"><DataTable caption="Applications" columns={appCols} rows={apps} rowHref={(a) => `/team/campaigns/${a.cid}`} /></Section>}

        {canEdit && <details className="cx-fold" id="edit" open={editing}><summary>Edit profile, rates and notes</summary><div className="cx-fold__b">
          <form action={act} className="tr-sections">
            {hidden("save")}
            <Card>
              <h3 className="tr-cardh">Identity</h3>
              <div className="form-grid">
                <div className="fld"><label htmlFor="f-team-creators-id-name-1">Name</label><input id="f-team-creators-id-name-1" name="name" defaultValue={c.name ?? ""} /></div>
                <div className="fld"><label htmlFor="f-team-creators-id-status-2">Status</label><select id="f-team-creators-id-status-2" name="status" defaultValue={c.status}>{statuses.map((s) => <option key={s} value={s}>{creatorStatusLabel(s)}</option>)}</select></div>
                <div className="fld"><label htmlFor="f-team-creators-id-city-3">City</label><input id="f-team-creators-id-city-3" name="city" defaultValue={c.city ?? ""} /></div>
                <div className="fld"><label htmlFor="f-team-creators-id-state-4">State</label><input id="f-team-creators-id-state-4" name="state" defaultValue={c.state ?? ""} /></div>
                <div className="fld"><label htmlFor="f-team-creators-id-language-5">Languages</label><input id="f-team-creators-id-language-5" name="language" defaultValue={c.language ?? ""} placeholder="Hindi, English" /></div>
                <div className="fld"><label htmlFor="f-team-creators-id-gender-6">Gender</label><select id="f-team-creators-id-gender-6" name="gender" defaultValue={c.gender ?? ""}>{["", "Female", "Male", "Other"].map((g) => <option key={g} value={g}>{g || "—"}</option>)}</select></div>
              </div>
            </Card>
            <Card>
              <h3 className="tr-cardh">Talent and niche</h3>
              <div className="form-grid">
                <div className="fld full"><label>Talent</label><div className="chips">{SKILLS.map((s) => <label key={s} className="chip"><input type="checkbox" name="skills" value={s} defaultChecked={skills.includes(s)} /><span>{s}</span></label>)}</div></div>
                <div className="fld full"><label>Niche</label><div className="chips">{NICHES.map((s) => <label key={s} className="chip"><input type="checkbox" name="niche" value={s} defaultChecked={nicheOn.has(s.toLowerCase())} /><span>{s}</span></label>)}{extraNiches.map((s) => <label key={"x-" + s} className="chip"><input type="checkbox" name="niche" value={s} defaultChecked /><span>{s}</span></label>)}</div></div>
              </div>
            </Card>
            <Card>
              <h3 className="tr-cardh">Numbers and rates</h3>
              <div className="form-grid">
                <div className="fld"><label htmlFor="f-team-creators-id-followers-7">Followers</label><input id="f-team-creators-id-followers-7" name="followers" defaultValue={c.followers ?? ""} /></div>
                <div className="fld"><label htmlFor="f-team-creators-id-avg-views-8">Avg reel views</label><input id="f-team-creators-id-avg-views-8" name="avg_views" defaultValue={c.avg_views ?? ""} /></div>
                <div className="fld"><label htmlFor="f-team-creators-id-engagement-rate-9">Engagement %</label><input id="f-team-creators-id-engagement-rate-9" name="engagement_rate" defaultValue={c.engagement_rate ?? ""} /></div>
                <div className="fld"><label htmlFor="f-team-creators-id-rate-reel-10">Reel rate ₹</label><input id="f-team-creators-id-rate-reel-10" name="rate_reel" defaultValue={c.rate_reel ?? ""} /></div>
                <div className="fld"><label htmlFor="f-team-creators-id-rate-story-11">Story rate ₹</label><input id="f-team-creators-id-rate-story-11" name="rate_story" defaultValue={c.rate_story ?? ""} /></div>
                <div className="fld"><label htmlFor="f-team-creators-id-rate-post-12">Post rate ₹</label><input id="f-team-creators-id-rate-post-12" name="rate_post" defaultValue={c.rate_post ?? ""} /></div>
              </div>
            </Card>
            <Card>
              <h3 className="tr-cardh">Contact and notes</h3>
              <div className="form-grid">
                <div className="fld"><label htmlFor="f-team-creators-id-phone-13">Phone / WhatsApp</label><input id="f-team-creators-id-phone-13" name="phone" defaultValue={c.phone ?? ""} /></div>
                <div className="fld"><label htmlFor="f-team-creators-id-email-14">Email</label><input id="f-team-creators-id-email-14" name="email" defaultValue={c.email ?? ""} /></div>
                <div className="fld full"><label htmlFor="f-team-creators-id-portfolio-links-15">Best work links <span className="opt">— one per line</span></label><textarea id="f-team-creators-id-portfolio-links-15" name="portfolio_links" rows={3} defaultValue={c.portfolio_links ?? ""} /></div>
                <div className="fld full"><label htmlFor="f-team-creators-id-tags-16">Tags</label><input id="f-team-creators-id-tags-16" name="tags" defaultValue={c.tags ?? ""} placeholder="festive, premium, punjabi wedding…" /></div>
                <div className="fld full"><label htmlFor="f-team-creators-id-notes-17">Team notes</label><textarea id="f-team-creators-id-notes-17" name="notes" rows={3} defaultValue={c.notes ?? ""} /></div>
              </div>
              <button className="btn plum" style={{ marginTop: 16 }}>Save profile</button>
            </Card>
          </form>
        </div></details>}
      </Grid>

      <Section id="similar" title="Similar creators" sub="Shared talent and niche, size, city, languages, engagement and audience."
        actions={<a className="btn sm" href={`/team/creators?like=${encodeURIComponent(c.handle)}`}>See more like @{c.handle} →</a>}>
        {similarErr ? <Card><p className="hint" style={{ margin: 0 }}>{similarErr}</p></Card>
          : similar.length ? <ol className="tr-sim">{similar.map((r) => (
            <li key={r.creator.id}>
              <a className="tr-sim__card" href={`/team/creators/${r.creator.id}`}>
                <span className="tr-sim__top"><Avatar name={r.creator.name || r.creator.handle} src={r.creator.profile_pic || undefined} size={48} /><span className="sim-score" title="How alike, out of 100">{r.score}<small>/100</small></span></span>
                <b>{r.creator.name || r.creator.handle}{r.creator.verified ? " ✓" : ""}</b>
                <span className="hint">@{r.creator.handle} · {compact(r.creator.followers)}</span>
                <span className="sim-why">{r.why}</span>
              </a>
            </li>
          ))}</ol> : <Card><p className="hint" style={{ margin: 0 }}>No similar creators yet. Add a niche, city, languages and follower count to this profile to find lookalikes.</p></Card>}
      </Section>
    </TeamShell>
  );
}
