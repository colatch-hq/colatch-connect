import { redirect } from "next/navigation";
import { cookies, headers } from "next/headers";
import PublicShell from "../_ui/PublicShell";
import { PageHeader, Grid, Section, Card, AsideCard, FormSteps, KpiStrip } from "@/components/ui";
import { MiniStats } from "@/components/brand/Facts";
import BriefPreview from "@/components/brand/BriefPreview";
import { env } from "@/lib/net/env";
import { extractNeeds, slugify, shortlistDue, formatIST } from "@/lib/net/brief";
import { rankCreators } from "@/lib/net/campaign";
import { SKILLS, CITIES, LANGUAGES, list } from "@/lib/net/match";
import { int, str, inr, compact, RATE_GUIDE, tierFor } from "@/lib/net/creators";
import { checkBrief } from "@/lib/net/compliance";
import { scrubContacts } from "@/lib/net/guard";
import { readRefCookie, recordReferral, ensureCode } from "@/lib/net/referral";
import { briefScore, isFreeMail } from "@/lib/net/value";
import { newToken } from "@/lib/net/tokens";
import { notify, teamInbox } from "@/lib/net/notify";
import BriefMeter from "./BriefMeter";
import { currentBrand } from "@/lib/net/creatorAuth";
import { logError } from "@/lib/net/security";

export const metadata = {
  title: "Post a creator brief",
  description: "Describe your campaign in plain words. Colatch matches you with Indian creators on talent, city, size and language, and a strategist sends you a shortlist.",
  alternates: { canonical: "/brief" },
};

const DRAFT = "brief_draft";

// Each brief runs an AI read of the text, which costs money. Cap it per network address.
const AI_LIMIT = { perHour: Math.max(1, Number(process.env.BRIEF_AI_PER_HOUR) || 10) };
function clientIp() {
  const h = headers();
  return (h.get("x-forwarded-for") || "").split(",")[0].trim() || h.get("x-real-ip") || "unknown";
}
async function overAiLimit(ip) {
  const r = await env.DB.prepare("SELECT COUNT(*) AS n FROM login_attempts WHERE key=? AND at > now() - interval '1 hour'").bind(`ai:${ip}`).first();
  return Number(r?.n || 0) >= AI_LIMIT.perHour;
}
const noteAiUse = (ip) => env.DB.prepare("INSERT INTO login_attempts (key, ok) VALUES (?, 0)").bind(`ai:${ip}`).run();

class Shown extends Error {}

async function submitBrief(f) {
  "use server";
  const v = Object.fromEntries([...new Set(f.keys())].map((k) => [k, f.getAll(k).map(String).join(", ")]));
  let id = null;
  try {
    if (str(f.get("website"))) throw new Shown("Something went wrong.");
    // A logged-in brand's briefs go to its account, always under the account's own email.
    const account = await currentBrand().catch(() => null);
    const name = str(f.get("name")), company = str(f.get("company")), phone = str(f.get("phone"));
    const email = account ? account.email : str(f.get("email"))?.toLowerCase() ?? null;
    const raw = String(f.get("raw") ?? "").trim();
    if (!name || !company) throw new Shown("Add your name and brand.");
    if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Shown("Add a valid work email.");
    if (raw.length < 20) throw new Shown("Tell us in a few lines what you need. The more detail, the better the match.");
    const picked = f.getAll("talent").map(String);
    const pickedCities = f.getAll("cities").map(String);
    const pickedLangs = f.getAll("languages").map(String);
    const extra = [
      picked.length ? `Talent: ${picked.join(", ")}.` : "", pickedCities.length ? `Cities: ${pickedCities.join(", ")}.` : "",
      pickedLangs.length ? `Languages: ${pickedLangs.join(", ")}.` : "", str(f.get("count")) ? `Creators needed: ${f.get("count")}.` : "",
      str(f.get("size")) ? `Creator size: ${f.get("size")}.` : "", str(f.get("budget")) ? `Total budget ₹${f.get("budget")}.` : "",
      str(f.get("when")) ? `Go-live: ${f.get("when")}.` : "",
    ].filter(Boolean).join(" ");
    const ip = clientIp();
    if (await overAiLimit(ip)) throw new Shown(`You've sent ${AI_LIMIT.perHour} briefs from this connection in the last hour. Please wait a little, or email marketing@colatch.com and we'll take it from there.`);
    await noteAiUse(ip);
    const { needs, engine } = await extractNeeds(env, `${raw}\n${extra}`);
    // What the client ticked always beats what was read from the text.
    if (picked.length) needs.talent_types = picked;
    if (pickedCities.length) needs.city = pickedCities;
    if (pickedLangs.length) needs.languages = pickedLangs;
    if (int(f.get("count"))) needs.creators_needed = int(f.get("count"));
    if (int(f.get("budget"))) needs.budget_total = int(f.get("budget"));
    const size = String(f.get("size") ?? "");
    const ranges = { nano: [1000, 10000], micro: [10000, 100000], mid: [100000, 500000], macro: [500000, null] };
    if (ranges[size]) [needs.min_followers, needs.max_followers] = ranges[size];

    needs.creator_brief = scrubContacts(needs.creator_brief).text;
    needs.title = scrubContacts(needs.title).text;
    const flags = checkBrief(raw);
    if (flags.some((x) => x.level === "block")) throw new Shown("Colatch doesn't run campaigns for betting or real-money gaming. Advertising them is an offence under India's Online Gaming Act, for brands and creators alike.");
    const payType = /\b(commission|affiliate|per sale|% of sales)\b/i.test(raw) ? "commission"
      : /\b(giveaway|contest|lucky draw)\b/i.test(raw) ? "giveaway"
      : /\b(event (pass|ticket|entry)|tickets?|passes)\b/i.test(raw) ? "ticket"
      : /\b(barter|product[- ]only|free product|gifting|in exchange for product)\b/i.test(raw) ? "barter" : "cash";
    const rush = f.get("rush") ? 1 : 0;
    const featuredAsk = Boolean(f.get("featured"));
    // #95 Rush: shortlist in 6 working hours instead of 18.
    const due = shortlistDue(new Date(), rush ? 6 : 18);
    const bu = str(f.get("brand_url"));
    const brandUrl = bu ? (/^https?:\/\//.test(bu) ? bu : "https://" + bu) : null;
    const site = str(f.get("site"));
    // #68 Scam brief shield: free webmail and no website at all → held for a quick human check.
    const held = isFreeMail(email) && !brandUrl && !site ? "Unverified brand: free email and no website" : null;
    // #49 Brief quality score from what the brand actually gave.
    const scored = briefScore({ ...needs, deliverables: needs.deliverables, deadline: str(f.get("when")), mandatories: str(f.get("mandatories")), brand_url: brandUrl || site, pay_type: payType });
    const ref = readRefCookie(str(f.get("ref")));
    const campaignId = crypto.randomUUID();
    // The brand's private link to its shortlist exists from the start, so we can send it right away.
    id = newToken() + newToken();
    await env.DB.prepare(
      `INSERT INTO campaigns (id, slug, title, brand, brief, raw_brief, deliverables, talent_types, niche, city, languages, gender, min_followers, max_followers,
       creators_needed, budget_total, shoot_date, status, source, client_name, client_company, client_email, client_phone, ai_notes, is_open, pay_type,
       mandatories, exclusions, brand_url, shortlist_due, ref_code, rush, held_reason, brief_score, share_token, brand_account_id)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'pending','client',?,?,?,?,?,0,?,?,?,?,?,?,?,?,?,?,?)`
    ).bind(campaignId, slugify(needs.title), needs.title, company, needs.creator_brief, `${raw}\n\n${extra}`.trim(), needs.deliverables,
      needs.talent_types.join(", ") || null, needs.niche.join(", ") || null, needs.city.join(", ") || null, needs.languages.join(", ") || null,
      needs.gender, needs.min_followers, needs.max_followers, needs.creators_needed, needs.budget_total, str(f.get("when")),
      name, company, email, phone, JSON.stringify({ engine, questions: needs.questions, flags: flags.map((x) => x.title), featured_request: featuredAsk, website: site }), payType,
      str(f.get("mandatories")), str(f.get("exclusions")), brandUrl, due, ref, rush, held, scored.score, id, account?.id ?? null).run();
    // A brand Colatch has already verified carries that mark onto every new brief.
    if (account) await env.DB.prepare("UPDATE campaigns SET brand_verified=1 WHERE id=? AND EXISTS (SELECT 1 FROM brand_accounts WHERE id=? AND verified_by IS NOT NULL)").bind(campaignId, account.id).run();
    await recordReferral(env, ref, "brand", email).catch(() => false);
    // Never blocks the brief: notify() records the outcome (sent / not_configured / failed) in the outbox.
    await notify({ template: "brief_received", to: email, toKind: "brand", payload: { name, title: needs.title, due: formatIST(due), token: id }, dedupeKey: `brief:${campaignId}` });
    await notify({ template: "account_alert", to: teamInbox(), toKind: "team", dedupeKey: `brief_team:${campaignId}`,
      payload: { subject: `New brief: ${needs.title}${held ? " (held: verify brand)" : ""}${rush ? " (RUSH)" : ""}`, text: `${company} (${name}, ${email}) sent a brief.\n\n${held ? `Held: ${held}\n\n` : ""}Review: ${(process.env.SITE_URL || "https://colatch-app.vercel.app").replace(/\/$/, "")}/team/campaigns/${campaignId}` } });
  } catch (e) {
    // Messages we wrote are shown as they are; anything unexpected is logged for the team and shown generically.
    if (!(e instanceof Shown)) await logError("brief", e);
    // Keep what they typed so a mistake doesn't wipe the brief.
    cookies().set(DRAFT, JSON.stringify(v).slice(0, 3800), { httpOnly: true, secure: true, sameSite: "lax", path: "/brief", maxAge: 600 });
    redirect(`/brief?err=${encodeURIComponent(e instanceof Shown ? e.message : "Something went wrong on our side. Your brief is saved below; please try again.")}`);
  }
  cookies().set(DRAFT, "", { path: "/brief", maxAge: 0 });
  redirect(`/brief?done=${id}`);
}

/** Rebuild the "here's what we understood" summary from the saved campaign. Looked up by its private link token only. */
async function loadDone(token) {
  if (token.length < 32) return null;
  const k = await env.DB.prepare("SELECT * FROM campaigns WHERE share_token=? AND source='client'").bind(token).first();
  if (!k) return null;
  let notes = {};
  try { notes = JSON.parse(k.ai_notes || "{}"); } catch {}
  const needs = {
    talent_types: list(k.talent_types), city: list(k.city), languages: list(k.languages), niche: list(k.niche), gender: k.gender,
    min_followers: k.min_followers, max_followers: k.max_followers, deliverables: k.deliverables, budget_total: k.budget_total,
    creators_needed: k.creators_needed, questions: Array.isArray(notes.questions) ? notes.questions : [],
  };
  const pool = (await rankCreators(env, {
    talent_types: k.talent_types, niche: k.niche, city: k.city, languages: k.languages,
    gender: k.gender, min_followers: k.min_followers, max_followers: k.max_followers,
  }, 500)).filter((x) => x?.c?.source !== "discovery" || Number(x?.c?.owner_verified) === 1).length; // unverified discovered creators aren't "our network"
  const tier = tierFor(needs.min_followers ?? needs.max_followers ?? 50000) || "Micro";
  const [lo, hi] = RATE_GUIDE[tier];
  const n = needs.creators_needed || 1;
  const est = k.pay_type !== "cash" ? null : [lo * n, hi * n];
  const code = k.client_email ? await ensureCode(env, "brand", String(k.client_email).toLowerCase(), k.client_company).catch(() => null) : null;
  const scored = briefScore({ ...k });
  return { token: k.share_token, needs, pool, est, due: k.shortlist_due, code, low: Boolean(est && needs.budget_total && needs.budget_total < est[0]),
    score: k.brief_score ?? scored.score, missing: scored.missing.slice(0, 3), held: k.held_reason, rush: Number(k.rush) === 1, featured: Boolean(notes.featured_request) };
}

const CSS = `.pg-brief .bscore{display:flex;gap:16px;align-items:flex-start;padding:16px 18px;border-radius:14px;background:var(--ivory-2);border:1px solid var(--line)}
.pg-brief .bscore-ring{flex:none;width:68px;height:68px;border-radius:50%;display:grid;place-content:center;text-align:center;border:3px solid var(--gold);line-height:1}
.pg-brief .bscore-ring b{font-size:22px;color:var(--head)}.pg-brief .bscore-ring span{font-size:10px;color:var(--ink-4)}
.pg-brief .bscore-ring.lo{border-color:var(--line-strong);border-style:dashed}.pg-brief .bscore-ring.hi{border-color:var(--good)}
.pg-brief .addon{display:flex;gap:12px;align-items:flex-start;padding:14px 16px;border:1px solid var(--line);border-radius:12px;background:var(--paper);cursor:pointer}
.pg-brief .addon input{margin-top:4px}.pg-brief .addon b{display:block}.pg-brief .addon .hint{display:block}
.pg-brief .meter{margin-top:8px;display:flex;align-items:center;gap:10px;font-size:12.5px;color:var(--ink-3)}
.pg-brief .meter .bar{flex:1;height:6px;border-radius:99px;background:var(--line);overflow:hidden}.pg-brief .meter .bar i{display:block;height:100%;background:var(--gold-foil);transition:width .3s}`;

export default async function Page({ searchParams }) {
  const sp = searchParams ?? {};
  const done = sp.done ? await loadDone(String(sp.done)) : null;
  const err = sp.err ? String(sp.err) : "";
  let v = {};
  if (err) { try { v = JSON.parse(cookies().get(DRAFT)?.value || "{}"); } catch {} }
  // From the homepage: the sentence typed there opens the brief already written.
  if (!done && !err && typeof sp.need === "string" && sp.need.trim()) v = { raw: sp.need.trim().slice(0, 600) };
  // "Book again" from a brand's own campaign page. Only the private link token opens the old brief;
  // a slug is public, so it must never be enough to read someone else's brief.
  const againToken = String(sp.again || "");
  if (!done && !err && againToken.length >= 16) {
    const prev = await env.DB.prepare("SELECT raw_brief, client_company, mandatories, exclusions, brand_url FROM campaigns WHERE share_token=?").bind(againToken).first();
    if (prev) v = { raw: String(prev.raw_brief || "").split("\n\n")[0], company: prev.client_company || "", mandatories: prev.mandatories || "", exclusions: prev.exclusions || "", brand_url: prev.brand_url || "" };
  }
  // From "Book again" on the roster: name the creator up front so the team rebooks them at the repeat rate.
  if (!done && !err && sp.creator) {
    const h = String(sp.creator).replace(/[^a-z0-9._]/gi, "").slice(0, 40);
    if (h) v = { ...v, raw: `Rebooking @${h} at the Colatch repeat rate. ${v.raw ?? ""}`.trim() };
  }
  // Logged-in brand: fill in who they are (their own values from the form still win after an error).
  const account = await currentBrand().catch(() => null);
  if (account) {
    const extra = await env.DB.prepare("SELECT phone, website FROM brand_accounts WHERE id=?").bind(account.id).first().catch(() => null);
    v = { name: account.name || "", company: account.company || "", phone: extra?.phone || "", site: extra?.website || "", ...v, email: account.email };
  }
  const has = (k, x) => (v[k] ?? "").split(", ").includes(x);
  const origin = `https://${headers().get("host")}`;
  // Read-only, for the form view: the network a brief is matched against. A failure only hides the strip.
  const net = done ? null : await env.DB.prepare("SELECT COUNT(*) n, COUNT(DISTINCT LOWER(city)) cities, COUNT(*) FILTER (WHERE owner_verified=1) owned FROM creators WHERE status <> 'blacklisted' AND (source NOT IN ('discovery','csv') OR owner_verified = 1)").first().catch(() => null);

  const hero = (
    <PageHeader variant="hero" eyebrow="For brands"
      title={done ? "Thanks. <b>Here's what we understood.</b>" : "Tell us who you need. <b>We'll find them.</b>"}
      sub={done ? "A Colatch strategist checks every brief by hand before creators see it." : "Describe the campaign in your own words, like \"4 Bhangra dancers in Delhi for a Lohri reel\". Colatch's matching engine reads it and finds creators who fit on talent, city, size and language. Our team then puts together a shortlist, usually within 2 working days."} />
  );
  const initial = { raw: v.raw ?? "", talent: list(v.talent), cities: list(v.cities), languages: list(v.languages), size: v.size ?? "", count: v.count ?? "", when: v.when ?? "", mandatories: v.mandatories ?? "", rush: Boolean(v.rush), featured: Boolean(v.featured) };

  return (
    <PublicShell mode="client" brandName={account ? (account.name || account.email) : null} path="/brief" hero={hero}>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <div className={`pg-brief v2b${done ? "" : " v2b-own-cta"}`}>
        {done ? (
          <Grid aside={<>
            <AsideCard eyebrow="Brief strength" title={done.score >= 85 ? "Excellent brief" : "Make it stronger"}>
              <div className="bscore">
                <div className={`bscore-ring ${done.score >= 75 ? "hi" : done.score >= 50 ? "mid" : "lo"}`}><b>{done.score}</b><span>/100</span></div>
                <div>
                  <div className="hint">{done.score >= 85 ? "Excellent. Creators will know exactly what to make." : "Complete briefs get about twice the applicants. To raise it, add:"}</div>
                  {done.score < 85 && done.missing.length > 0 && <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>{done.missing.map((m) => <li key={m}>{m}</li>)}</ul>}
                  {done.score < 85 && <div className="hint" style={{ marginTop: 6 }}>Reply to our email with these and we'll add them.</div>}
                </div>
              </div>
            </AsideCard>
            {done.code && <AsideCard eyebrow="Refer a brand" title="Know another brand that needs creators?">
              <p className="small">Share your link. For 12 months you earn credit off your own Colatch invoices on every campaign they run.</p>
              <p><code className="k v2b-code">{origin}/r/{done.code}</code></p>
            </AsideCard>}
            <AsideCard tone="night" eyebrow="Next" title="What happens now" foot={<a href="/faq">How Colatch works</a>}>
              <ol className="v2b-steps"><li>A strategist checks the brief and may ask a question or two.</li><li>Your shortlist appears on your private campaign page.</li><li>You approve each creator; nothing is booked until you do.</li></ol>
            </AsideCard>
          </>}>
            <Card pad="lg">
              <h2 className="v2b-h2">Brief received</h2>
              {done.held
                ? <div className="note warn" style={{ marginTop: 14 }}><b>We'll quickly confirm your brand first.</b> You used a personal email and no website, so a Colatch strategist will contact you to verify before creators see this brief. It keeps creators safe from fake-brand scams, and verified brands get more applicants.</div>
                : done.due && <div className="note good" style={{ marginTop: 14 }}><b>{done.rush ? "Rush shortlist: " : ""}We aim to have your shortlist ready by {formatIST(done.due)}.</b> It appears on your private campaign page below, where you approve each creator. We also email you the link.</div>}
              <div className="v2b-link-card">
                <span className="v2b-link-card__eb">Your private campaign page</span>
                <a className="link" href={`/shortlist/${done.token}`} data-testid="shortlist-link">{origin}/shortlist/{done.token.slice(0, 8)}…</a>
                <span className="hint">Bookmark it. Anyone with this link can see and approve your shortlist, so share it only inside your team.</span>
              </div>
              {done.featured && <div className="note info" style={{ marginTop: 12 }}>You asked to feature this brief (₹1,999 for 7 days at the top of every matching creator's feed). We'll confirm it with your shortlist.</div>}
              <div className="stack" style={{ marginTop: 18 }}>
                <div><div className="lbl">Looking for</div><div>
                  {done.needs.talent_types.length ? done.needs.talent_types.map((t) => <span key={t} className="tag">{t}</span>) : <span className="tag">Creators of any kind</span>}
                  {done.needs.city.map((t) => <span key={"c" + t} className="tag">{t}</span>)}
                  {done.needs.languages.map((t) => <span key={"l" + t} className="tag">{t}</span>)}
                  {done.needs.gender && <span className="tag">{done.needs.gender}</span>}
                  {(done.needs.min_followers || done.needs.max_followers) ? <span className="tag">{compact(done.needs.min_followers || 0)}{done.needs.max_followers ? `–${compact(done.needs.max_followers)}` : "+"} followers</span> : null}
                </div></div>
                <MiniStats label="Brief figures" items={[
                  done.needs.deliverables ? { label: "Deliverables", value: done.needs.deliverables } : null,
                  done.needs.budget_total ? { label: "Your budget", value: inr(done.needs.budget_total) } : null,
                  { label: "Creators who fit", value: String(done.pool), note: done.pool > 0 ? "already in our network" : "we'll source fresh ones" },
                ]} />
                {done.est && <div><div className="lbl">Typical market cost for this brief</div><b>{inr(done.est[0])} – {inr(done.est[1])}</b>
                  <div className="hint">For {done.needs.creators_needed || 1} {(done.needs.creators_needed || 1) === 1 ? "creator" : "creators"} at this size, 1 reel each, before Colatch's fee and GST. Your shortlist will show each creator's exact fee.</div>
                  {done.low && <div className="note warn" style={{ marginTop: 10 }}>Your budget is below the usual range. We'll suggest smaller creators or fewer deliverables so it still works.</div>}</div>}
                <div className="note good"><b>{done.pool > 0 ? `${done.pool} ${done.pool === 1 ? "creator" : "creators"} in our network already ${done.pool === 1 ? "fits" : "fit"} this.` : "We will source fresh creators for this."}</b> A Colatch strategist will check the brief, confirm details with you and share a shortlist{done.needs.questions.length ? ". We may ask:" : "."}
                  {done.needs.questions.length > 0 && <ul style={{ margin: "8px 0 0", paddingLeft: 18 }}>{done.needs.questions.map((q, i) => <li key={i}>{q}</li>)}</ul>}</div>
              </div>
              <div className="row" style={{ marginTop: 18, gap: 10 }}><a className="btn plum" href={`/shortlist/${done.token}`}>Open my campaign page</a><a className="btn" href="/brief">Send another brief</a></div>
            </Card>
          </Grid>
        ) : (
          <>
            {net && Number(net.n) > 0 && <KpiStrip label="The network your brief is matched against" items={[
              { label: "Creators", value: Number(net.n), foot: "in the Colatch network" },
              { label: "Cities", value: Number(net.cities), foot: "where those creators live" },
              ...(Number(net.owned) > 0 ? [{ label: "Account ownership proven", value: Number(net.owned), foot: "creators who proved their handle" }] : []),
              { label: "Shortlist", value: "2 days", foot: "usually, in working days; rush is 6 working hours" },
            ]} />}
          <Grid aside={<div className="v2b-sticky v2b-stack">
            <AsideCard eyebrow="Live preview" title="What creators will see">
              <BriefPreview form="brief-form" initial={initial} />
            </AsideCard>
            <AsideCard tone="night" eyebrow="After you send it" title="What happens next" foot={<a href="/faq">How Colatch works</a>}>
              <ol className="v2b-steps"><li>A strategist checks the brief by hand.</li><li>Your shortlist appears on your private campaign page.</li><li>You approve each creator; nothing is booked or charged until you do.</li></ol>
            </AsideCard>
          </div>}>
            <FormSteps label="Brief parts" current={0} steps={[{ label: "What you need", href: "#need" }, { label: "About you", href: "#you" }, { label: "Speed it up", href: "#speed" }]} />
            <form id="brief-form" className="v2b-form" action={submitBrief}>
              <div style={{ position: "absolute", left: -9999 }} aria-hidden="true"><input name="website" tabIndex={-1} autoComplete="off" /></div>
              {sp.ref && <input type="hidden" name="ref" value={String(sp.ref)} />}
              {err && <div className="note bad" style={{ marginBottom: 16 }}>{err}</div>}
              <Section id="need" title="What do you need?" sub="Write it like a WhatsApp message. Talent, city, audience, dates, what to post.">
                <Card>
                  <div className="fld"><label htmlFor="brief-raw">Describe the campaign</label><textarea id="brief-raw" name="raw" rows={6} required placeholder="We're launching a festive kurta range and need 4 female Bhangra dancers in Delhi or Chandigarh, 50K+ followers, Punjabi audience. 1 reel + 2 stories each, going live 10 Jan." defaultValue={v.raw ?? ""} /></div>
                  <BriefMeter target="brief-raw" />
                  <details className="box" style={{ marginTop: 18 }} open={Boolean(v.talent || v.cities)}>
                    <summary>Add specifics (optional, makes the match sharper)</summary>
                    <div className="inner form-grid">
                      <div className="fld full"><label>Talent needed</label><div className="chips">{SKILLS.map((s) => <label key={s} className="chip"><input type="checkbox" name="talent" value={s} defaultChecked={has("talent", s)} /><span>{s}</span></label>)}</div></div>
                      <div className="fld full"><label>Cities</label><div className="chips">{CITIES.map((s) => <label key={s} className="chip"><input type="checkbox" name="cities" value={s} defaultChecked={has("cities", s)} /><span>{s}</span></label>)}</div></div>
                      <div className="fld full"><label>Languages</label><div className="chips">{LANGUAGES.map((s) => <label key={s} className="chip"><input type="checkbox" name="languages" value={s} defaultChecked={has("languages", s)} /><span>{s}</span></label>)}</div></div>
                      <div className="fld"><label htmlFor="f-brief-size-1">Creator size</label><select id="f-brief-size-1" name="size" defaultValue={v.size ?? ""}>{[["", "Not sure, suggest"], ["nano", "Nano (1K–10K)"], ["micro", "Micro (10K–1L)"], ["mid", "Mid (1L–5L)"], ["macro", "Macro (5L+)"]].map(([a, b]) => <option key={a} value={a}>{b}</option>)}</select></div>
                      <div className="fld"><label htmlFor="f-brief-count-2">How many creators</label><input id="f-brief-count-2" name="count" defaultValue={v.count ?? ""} placeholder="e.g. 5" /></div>
                      <div className="fld"><label htmlFor="f-brief-budget-3">Total budget ₹</label><input id="f-brief-budget-3" name="budget" defaultValue={v.budget ?? ""} placeholder="e.g. 300000" /></div>
                      <div className="fld"><label htmlFor="f-brief-when-4">Go-live date</label><input id="f-brief-when-4" name="when" type="date" defaultValue={v.when ?? ""} /></div>
                      <div className="fld full"><label htmlFor="f-brief-mandatories-5">Must include <span className="opt">— one per line</span></label><textarea id="f-brief-mandatories-5" name="mandatories" rows={3} placeholder={'Say "festive collection" in the first 5 seconds\nShow the product front-on'} defaultValue={v.mandatories ?? ""} /></div>
                      <div className="fld full"><label htmlFor="f-brief-exclusions-6">Must not <span className="opt">— competitors, words, claims</span></label><textarea id="f-brief-exclusions-6" name="exclusions" rows={2} defaultValue={v.exclusions ?? ""} /></div>
                      <div className="fld full"><label htmlFor="f-brief-brand-url-7">Where should viewers go? <span className="opt">— we create a tracked link per creator</span></label><input id="f-brief-brand-url-7" name="brand_url" defaultValue={v.brand_url ?? ""} placeholder="https://yourbrand.com/collection" /></div>
                    </div>
                  </details>
                </Card>
              </Section>

              <Section id="you" title="About you" sub={account ? undefined : "So we can send your shortlist. Creators never see these."}>
                <Card>
                  {!account && <p className="hint" style={{ margin: "0 0 12px" }}>Have a brand account? <a className="link" href="/brand/login?next=/brief">Log in</a> so this brief shows up in your campaigns.</p>}
                  <div className="form-grid">
                    <div className="fld"><label htmlFor="f-brief-name-8">Your name</label><input id="f-brief-name-8" name="name" required defaultValue={v.name ?? ""} /></div>
                    <div className="fld"><label htmlFor="f-brief-company-9">Brand / company</label><input id="f-brief-company-9" name="company" required defaultValue={v.company ?? ""} /></div>
                    <div className="fld"><label htmlFor="f-brief-email-10">Work email</label><input id="f-brief-email-10" name="email" type="email" required defaultValue={v.email ?? ""} readOnly={!!account} aria-describedby={account ? "brief-acct" : undefined} />{account && <span className="hint" id="brief-acct">Logged in as {account.email}. This brief goes to <a className="link" href="/brand">your campaigns</a>. Not you? <a className="link" href="/brand/logout">Log out</a></span>}</div>
                    <div className="fld"><label htmlFor="f-brief-phone-11">Phone / WhatsApp</label><input id="f-brief-phone-11" name="phone" defaultValue={v.phone ?? ""} /></div>
                    <div className="fld full"><label htmlFor="f-brief-site-12">Company website <span className="opt">— helps us verify you faster</span></label><input id="f-brief-site-12" name="site" defaultValue={v.site ?? ""} placeholder="yourbrand.com" /></div>
                  </div>
                </Card>
              </Section>

              <Section id="speed" title="Speed it up" sub="Optional. Nothing is charged until we confirm it with you.">
                <Card>
                  <div className="stack">
                    <label className="addon"><input type="checkbox" name="rush" defaultChecked={Boolean(v.rush)} /><span><b>Rush shortlist in 6 working hours</b><span className="hint">We aim for 6 working hours instead of 2 working days. Adds 5% of the creator fees, shown line by line on your shortlist.</span></span></label>
                    <label className="addon"><input type="checkbox" name="featured" defaultChecked={Boolean(v.featured)} /><span><b>Feature this brief for 7 days, ₹1,999</b><span className="hint">Pinned at the top of matching creators' feeds. Nothing is charged until we confirm it with you.</span></span></label>
                  </div>
                  <button className="btn-foil v2b-submit">Find my creators →</button>
                  <p className="hint" style={{ margin: "12px 0 0" }}>Your budget and contact details stay with the Colatch team. Creators only see the brief.</p>
                </Card>
              </Section>
            </form>
          </Grid>
          </>
        )}
      </div>
    </PublicShell>
  );
}
