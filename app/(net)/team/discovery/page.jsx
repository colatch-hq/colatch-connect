// Team › Discovery agent. Type a brief, the agent searches the public web, confirms handles through the
// official Instagram and YouTube APIs, and queues candidates here. Nothing reaches Creators until someone approves it.
// All logic lives in lib/net/discovery.ts.
import { redirect } from "next/navigation";
import TeamShell from "../../_ui/TeamShell";
import Flash, { flashUrl } from "../../_ui/flash";
import { requireTeam } from "../_guard";
import { audit } from "@/lib/net/security";
import { env } from "@/lib/net/env";
import { claudeConfig } from "@/lib/net/aikey";
import { metaReady } from "@/lib/net/meta";
import { compact } from "@/lib/net/creators";
import {
  runDiscovery, approveCandidate, rejectCandidate, removeAndBlock, discoveryOff, setDiscoveryOff, youtubeReady,
  DISCOVERY_CAPS, BLOCKED_DOMAINS, profileUrl, creatorHandle, teamCap, setTeamCap, TEAM_CAP_CHOICES,
} from "@/lib/net/discovery";
import { loadPlan, planStatus, planRecent, retryFailed } from "@/lib/net/discoveryPlan";
import PlanRunner from "@/components/cx/PlanRunner";
import { importList, confirmPending, IMPORT_COLUMNS } from "@/lib/net/discoveryImport";
import { PageHead, Card, Pill, Kpis, Empty } from "@/components/cx/parts";
import VoiceAsk from "@/components/cx/VoiceAsk";
import SubmitButton from "@/components/cx/SubmitButton";
import { Avatar } from "@/components/ui/Bits";
import { addToShortlist, shortlistMessage } from "@/lib/net/shortlist";

export const metadata = { title: "Discover creators", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";
// A run reads the web and confirms each candidate, which takes up to about 90 seconds.
export const maxDuration = 150;
const BACK = "/team/discovery";
// Opened from a campaign (?campaign=id): stay tied to it, and approving also shortlists into it.
const backFor = (fd) => { const c = String(fd.get("campaign") ?? ""); return c ? `${BACK}?campaign=${encodeURIComponent(c)}` : BACK; };

async function run(fd) {
  "use server";
  const me = await requireTeam("team", BACK);
  const brief = String(fd.get("brief") ?? "");
  let msg, tone = "ok";
  try {
    const r = await runDiscovery(brief, me.id);
    const sk = Object.entries(r.skipped).map(([k, n]) => `${n} ${k === "in_database" ? "already in Creators" : k === "already_queued" ? "already in the queue" : "asked to be removed"}`).join(", ");
    msg = r.added ? `Found ${r.found}, added ${r.added} to the review queue${sk ? ` (skipped ${sk})` : ""}. ${r.searches} web searches.` : (r.note || `No new creators${sk ? ` (skipped ${sk})` : ""}.`);
    if (!r.added) tone = "err";
    await audit({ kind: "team", id: me.id }, "discovery.run", "discovery_run", r.runId, { brief: brief.slice(0, 120), found: r.found, added: r.added });
  } catch (e) { msg = e?.message || "The search failed."; tone = "err"; }
  redirect(flashUrl(backFor(fd), tone, msg));
}

async function approve(fd) {
  "use server";
  const me = await requireTeam("shortlist", BACK);
  const id = String(fd.get("id") ?? "");
  let extra = "", cid = "";
  try {
    cid = await approveCandidate(id, me.id, { name: fd.get("name"), city: fd.get("city"), niche: fd.get("niche"), language: fd.get("language") });
    await audit({ kind: "team", id: me.id }, "discovery.approve", "creator", cid, { candidate: id });
    const campaign = String(fd.get("campaign") ?? "");
    if (campaign) {
      const r = await addToShortlist(campaign, [cid], me.id).catch((e) => ({ err: e?.message }));
      extra = r?.err ? ` Not added to the shortlist: ${r.err}` : ` ${shortlistMessage(r)}`;
    }
  } catch (e) { redirect(flashUrl(backFor(fd), "err", e?.message || "Could not add.")); }
  redirect(`${flashUrl(backFor(fd), "ok", `Added to your Creators list, marked not verified. Nobody was messaged.${extra}`)}&added=${encodeURIComponent(cid)}`);
}

async function reject(fd) {
  "use server";
  const me = await requireTeam("shortlist", BACK);
  const id = String(fd.get("id") ?? "");
  await rejectCandidate(id, me.id);
  await audit({ kind: "team", id: me.id }, "discovery.reject", "candidate", id, {});
  redirect(flashUrl(backFor(fd), "ok", "Removed from the list. This person won't be suggested again."));
}

async function handleRemoval(fd) {
  "use server";
  const me = await requireTeam("team", BACK);
  const id = String(fd.get("id") ?? "");
  const r = await env.DB.prepare("SELECT * FROM creator_removal_requests WHERE id=? AND status='open'").bind(id).first();
  if (!r) redirect(flashUrl(BACK, "err", "That request was already handled."));
  let done;
  try { done = await removeAndBlock(r.platform || "instagram", r.handle, "creator request"); }
  catch (e) { redirect(flashUrl(BACK, "err", e?.message || "Could not remove.")); }
  await env.DB.prepare("UPDATE creator_removal_requests SET status='done', handled_by=?, handled_at=now(), contact=NULL, note=NULL WHERE id=?").bind(me.id, id).run();
  await audit({ kind: "team", id: me.id }, "discovery.removal", "removal_request", id, {});
  redirect(flashUrl(BACK, "ok", done));
}

async function planAction(fd) {
  "use server";
  const me = await requireTeam("team", BACK);
  if (me.role !== "owner" && me.role !== "admin") redirect(flashUrl(BACK, "err", "Only owners and admins can change the plan."));
  const a = String(fd.get("action") || "");
  let msg = "";
  try {
    if (a === "load") { const n = await loadPlan(me.id); msg = n ? `Plan loaded: ${n} briefs ready to run.` : "The plan is already loaded."; }
    else if (a === "retry") { const n = await retryFailed(); msg = `${n} failed briefs will run again.`; }
    else if (a === "cap") { const n = Number(fd.get("cap")); await setTeamCap(n); msg = `Daily limit set to ${n} searches for the team.`; }
    await audit({ kind: "team", id: me.id }, `discovery.plan_${a}`, "setting", "discovery_plan", { cap: fd.get("cap") || null });
  } catch (e) { redirect(flashUrl(BACK, "err", e?.message || "Couldn't change the plan.") + "#plan"); }
  redirect(flashUrl(BACK, "ok", msg) + "#plan");
}

/** Approve several candidates at once: the ticked ones, or every one the official API confirmed. A person still decides. */
async function bulkApprove(fd) {
  "use server";
  const me = await requireTeam("shortlist", BACK);
  const ids = fd.get("all_confirmed") === "1"
    ? ((await env.DB.prepare("SELECT id FROM creator_candidates WHERE review='pending' AND confirm_status='confirmed' ORDER BY created_at LIMIT 100").all()).results ?? []).map((r) => r.id)
    : [...new Set(fd.getAll("pick").map(String))].slice(0, 100);
  if (!ids.length) redirect(flashUrl(backFor(fd), "err", "Tick at least one creator first."));
  let ok = 0; const errs = [];
  for (const id of ids) {
    try { const cid = await approveCandidate(id, me.id); ok++; await audit({ kind: "team", id: me.id }, "discovery.approve", "creator", cid, { candidate: id, bulk: true }); }
    catch (e) { errs.push(e?.message || "error"); }
  }
  redirect(flashUrl(backFor(fd), ok ? "ok" : "err", `${ok} added to your Creators list, marked not verified. Nobody was messaged.${errs.length ? ` ${errs.length} not added (${[...new Set(errs)].slice(0, 2).join("; ")}).` : ""}`));
}

async function importAction(fd) {
  "use server";
  const me = await requireTeam("team", BACK);
  if (me.role !== "owner" && me.role !== "admin") redirect(flashUrl(BACK, "err", "Only owners and admins can import lists."));
  let msg = "", tone = "ok";
  try {
    if (fd.get("action") === "confirm") msg = await confirmPending();
    else {
      const f = fd.get("file");
      if (!f || typeof f === "string" || !f.size) throw new Error("Choose a CSV file.");
      if (f.size > 3_000_000) throw new Error("The file is over 3 MB.");
      const r = await importList(await f.text(), me.email);
      const sk = Object.entries(r.skipped).map(([k, n]) => `${n} ${k.replace(/_/g, " ")}`).join(", ");
      msg = `${r.added} added to the review queue${sk ? `; skipped ${sk}` : ""}.`;
      await audit({ kind: "team", id: me.id }, "discovery.import", "creator_candidates", "list", { added: r.added });
      if (!r.added) tone = "err";
    }
  } catch (e) { msg = e?.message || "Import failed."; tone = "err"; }
  redirect(flashUrl(BACK, tone, msg) + "#import");
}

async function toggle(fd) {
  "use server";
  const me = await requireTeam("team", BACK);
  const off = fd.get("off") === "1";
  await setDiscoveryOff(off);
  await audit({ kind: "team", id: me.id }, off ? "discovery.off" : "discovery.on", "setting", "discovery_off", {});
  redirect(flashUrl(BACK, "ok", off ? "Discovery agent switched off." : "Discovery agent switched on."));
}

const when = (t) => (t ? new Date(t).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—");
const parse = (v) => (typeof v === "string" ? (() => { try { return JSON.parse(v); } catch { return null; } })() : v);
const CONFIRM = {
  confirmed: ["done", "Account checked"],
  not_found: ["out", "Account not found"],
  not_checked: ["soft", "Not checked"],
  error: ["gold", "Check failed"],
};

export default async function Page({ searchParams }) {
  const me = await requireTeam("view");
  const canRun = me.role === "owner" || me.role === "admin";
  const [cfg, off, pending, runs, removals, today] = await Promise.all([
    claudeConfig().catch(() => null),
    discoveryOff(),
    env.DB.prepare("SELECT * FROM creator_candidates WHERE review='pending' ORDER BY (confirm_status='confirmed') DESC, created_at DESC LIMIT 100 OFFSET ?").bind(Math.max(0, Math.min(5000, (Number(searchParams?.page) || 1) - 1)) * 100).all().then((r) => r.results ?? []).catch(() => []),
    env.DB.prepare("SELECT * FROM discovery_runs ORDER BY started_at DESC LIMIT 8").all().then((r) => r.results ?? []).catch(() => []),
    env.DB.prepare("SELECT * FROM creator_removal_requests WHERE status='open' ORDER BY at ASC LIMIT 50").all().then((r) => r.results ?? []).catch(() => []),
    env.DB.prepare("SELECT COUNT(*) n, COALESCE(SUM(added),0) added FROM discovery_runs WHERE started_at >= date_trunc('day', now())").first().catch(() => null),
  ]);
  const [cap, plan, planLog] = await Promise.all([teamCap(), planStatus(), planRecent(6)]);
  const counts = await env.DB.prepare("SELECT COUNT(*) n, COUNT(*) FILTER (WHERE confirm_status='confirmed') c FROM creator_candidates WHERE review='pending'").first().catch(() => null);
  const pendingTotal = Number(counts?.n || 0);
  const confirmedCount = Math.min(100, Number(counts?.c || 0));
  const page = Math.max(1, Number(searchParams?.page) || 1);
  const pages = Math.max(1, Math.ceil(pendingTotal / 100));
  const approvedTotal = await env.DB.prepare("SELECT COUNT(*) n FROM creators WHERE source='discovery'").first().catch(() => null);
  const ig = metaReady(env), yt = youtubeReady();
  const campId = typeof searchParams?.campaign === "string" ? searchParams.campaign.slice(0, 80) : "";
  const camp = campId ? await env.DB.prepare("SELECT id, title, brand, status FROM campaigns WHERE id = ?").bind(campId).first().catch(() => null) : null;
  // The person just added, so the message can link to them.
  const added = searchParams?.ok && typeof searchParams?.added === "string" ? await env.DB.prepare("SELECT id, name, handle FROM creators WHERE id = ?").bind(searchParams.added.slice(0, 80)).first().catch(() => null) : null;
  const campHidden = camp ? <input type="hidden" name="campaign" value={camp.id} /> : null;
  return (
    <TeamShell active="discovery" email={me.email} role={me.role}>
      <PageHead eyebrow="Marketplace · Discover creators" title="Find <b>new creators</b> online."
        sub="Describe who you need. The agent searches the public web, checks each handle through Instagram's and YouTube's official APIs, and lists them below. You choose who goes into your Creators list." />
      {added ? <div className="note good" role="status">{searchParams.ok} <a className="link" href={`/team/creators/${added.id}`}><b>Open {added.name || `@${added.handle}`} →</b></a></div> : <Flash sp={searchParams} />}
      {camp && <div className="note good">For campaign <a className="link" href={`/team/campaigns/${camp.id}`}><b>{camp.title}</b>{camp.brand ? ` · ${camp.brand}` : ""}</a>: people you add here also go straight onto its client shortlist.</div>}
      <Kpis label="Discovery at a glance" items={[
        { label: "Waiting for review", value: pendingTotal, foot: "candidates", feat: pendingTotal > 0 },
        { icon: "search", label: "Searches today", value: `${Number(today?.n || 0)} / ${cap}`, foot: `${DISCOVERY_CAPS.perPerson} per person` },
        { icon: "people", label: "Added from discovery", value: Number(approvedTotal?.n || 0), foot: "creators, all time" },
        { icon: "shield", label: "Removal requests", value: removals.length, foot: removals.length ? "open: handle within 7 days" : "none open" },
      ]} />
      <div className="cx-grid">
        <div className="cx-stack">
          <Card title="Search the web for new creators">
            {!cfg && <p className="note bad">Add the AI key in <a href="/team/admin/ai">Admin › AI key</a> first. The agent uses it to read the web.</p>}
            {off && <p className="note bad">The Discovery agent is switched off.</p>}
            <form action={run}>
              {campHidden}
              <VoiceAsk mode="dictate" name="brief" rows={3} maxLength={300} label="Who are you looking for?"
                placeholder="Who are you looking for? e.g. Fitness creators in Mumbai who post in Hindi, 50k to 2 lakh followers"
                defaultValue={typeof searchParams?.brief === "string" ? searchParams.brief.slice(0, 300) : ""}>
                <SubmitButton className="btn plum" busy="Searching, about a minute…" disabled={!cfg || off || !canRun}>Find creators</SubmitButton>
              </VoiceAsk>
              <p className="hint" style={{ marginTop: 10 }}>
                Type it, or tap the mic and speak in English or Hindi. Takes about a minute and finds up to {DISCOVERY_CAPS.candidates} people. Keep this page open. {canRun ? "" : "Only owners and admins can start a search; anyone on the team can review."}
              </p>
            </form>
          </Card>

          <Card title={`People found, waiting for you (${pendingTotal.toLocaleString("en-IN")})`} id="queue" flush>
            {pages > 1 && <div className="row hint" style={{ gap: 10, padding: "10px 16px", flexWrap: "wrap" }}>
              Showing {(page - 1) * 100 + 1}–{Math.min(page * 100, pendingTotal)} of {pendingTotal.toLocaleString("en-IN")}, confirmed first.
              {page > 1 && <a className="link" href={`${BACK}?page=${page - 1}${camp ? `&campaign=${camp.id}` : ""}#queue`}>← Previous 100</a>}
              {page < pages && <a className="link" href={`${BACK}?page=${page + 1}${camp ? `&campaign=${camp.id}` : ""}#queue`}>Next 100 →</a>}
            </div>}
            {pending.length > 0 && <div className="cx-how">
              <span><b>{camp ? "Add + shortlist" : "Add to Creators"}</b> saves the person to your Creators list, marked “not verified”{camp ? `, and puts them on the ${camp.title} shortlist` : ""}. Nobody is messaged.</span>
              <span><b>Don't suggest again</b> takes them off this list for good. They are not added anywhere.</span>
            </div>}
            {pending.length > 0 && <div className="cx-qbar">
              <form id="bulk-approve" action={bulkApprove} className="row" style={{ gap: 8, flexWrap: "wrap" }}>{campHidden}
                <SubmitButton className="btn sm" busy="Adding…">Add ticked to Creators</SubmitButton>
                {confirmedCount > 0 && <button className="btn sm" name="all_confirmed" value="1">Add {confirmedCount} checked with Instagram or YouTube</button>}
                <span className="hint">Tick several to add them together.</span>
              </form>
            </div>}
            {pending.length > 0 && !ig && <p className="cx-qnote">Instagram isn't connected, so handles, follower counts and photos aren't checked yet. Open each profile before you add them.</p>}
            {pending.length === 0 ? <Empty title="Nothing to review">Run a search above and the people it finds appear here.</Empty> : (
              <div className="cx-cands">
                {pending.map((c) => {
                  const conf = parse(c.confirmed) || {};
                  const ev = parse(c.evidence) || [];
                  const who = c.name || conf.name || conf.title || c.handle;
                  const live = c.platform === "instagram" ? conf.followers : conf.subscribers;
                  const [tone, label] = CONFIRM[c.confirm_status] || CONFIRM.not_checked;
                  const missing = [!c.niche && "niche", !c.city && "city", !c.language && "language"].filter(Boolean);
                  const form = `ok-${c.id}`;
                  return (
                    <article key={c.id} className="cx-cand" aria-label={who}>
                      <label className="cx-cbx"><input type="checkbox" name="pick" value={c.id} form="bulk-approve" aria-label={`Tick ${who}`} /></label>
                      <Avatar name={who} src={conf.profile_pic || conf.thumbnail || undefined} size={44} />
                      <div className="cx-cand__b">
                        <h3>{who}{c.confirm_status !== "not_checked" && <Pill tone={tone}>{label}</Pill>}</h3>
                        <a className="link" href={profileUrl(creatorHandle(c.platform, c.handle))} target="_blank" rel="noopener noreferrer nofollow">@{c.handle} on {c.platform === "youtube" ? "YouTube" : "Instagram"} ↗</a>
                        <p className="cx-cand__m">
                          <b>{live != null ? `${compact(live)} ${c.platform === "youtube" ? "subscribers" : "followers"}` : c.claimed_followers ? `About ${c.claimed_followers} followers` : "Followers not known"}</b>
                          {live == null && c.claimed_followers && <span>from a website, not confirmed</span>}
                          {c.niche && <span>{c.niche}</span>}{c.city && <span>{c.city}</span>}{c.language && <span>{c.language}</span>}
                        </p>
                        {!c.handle_in_sources && c.confirm_status !== "confirmed" && <p className="cx-cand__w">Open the profile first: the website didn't show this exact handle.</p>}
                        {ev.length > 0 && <p className="cx-cand__s">Found on {ev.slice(0, 2).map((e, i) => <span key={i}>{i ? " and " : ""}<a href={e.url} target="_blank" rel="noopener noreferrer nofollow">{(e.title || e.url).slice(0, 60)}</a></span>)}{ev.length > 2 ? ` and ${ev.length - 2} more` : ""}</p>}
                        <details className="cx-cand__e"><summary>{missing.length ? `Add ${missing.join(", ")}` : "Edit details"}</summary>
                          <div className="cx-cand__f">
                            {[["niche", "Niche", "e.g. Finance"], ["city", "City", "e.g. Mumbai"], ["language", "Language", "e.g. Hindi"]].map(([n, l, ph]) => (
                              <div key={n} className="fld"><label htmlFor={`${n}-${c.id}`}>{l}</label><input id={`${n}-${c.id}`} name={n} form={form} defaultValue={c[n] || ""} placeholder={ph} maxLength={80} /></div>))}
                          </div>
                          <p className="hint">Saved when you add them.</p>
                        </details>
                      </div>
                      <div className="cx-cand__a">
                        <form id={form} action={approve}><input type="hidden" name="id" value={c.id} />{campHidden}<SubmitButton className="btn plum" busy="Adding…" aria-label={`Add ${who} to Creators`}>{camp ? "Add + shortlist" : "Add to Creators"}</SubmitButton></form>
                        <form action={reject}><input type="hidden" name="id" value={c.id} />{campHidden}<SubmitButton className="btn" busy="…" aria-label={`Don't suggest ${who} again`}>Don't suggest again</SubmitButton></form>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </Card>

          <Card title="Discovery plan" id="plan">
            {plan.total === 0 ? <>
              <p className="small" style={{ marginTop: 0 }}>A ready list of 80 searches across beauty, fashion, food, fitness, tech, finance education, travel, parenting, comedy, gaming, auto and regional creators in Hindi, Tamil, Telugu, Bengali, Marathi, Kannada, Malayalam, Punjabi and Gujarati. Run together, expect roughly 150 to 250 new creators to review, based on the first live searches.</p>
              {canRun ? <form action={planAction}><input type="hidden" name="action" value="load" /><button className="btn plum">Set up these searches</button></form> : <p className="hint">An owner or admin loads the plan.</p>}
            </> : <>
              <PlanRunner initial={plan} disabled={!cfg || off || !canRun} />
              {planLog.length > 0 && <details style={{ marginTop: 10 }}><summary className="hint">Last briefs</summary>
                <ul className="hint" style={{ paddingLeft: 18 }}>{planLog.map((r) => <li key={r.position}>#{r.position} {r.brief} · {r.state === "done" ? `${r.added} added` : r.state}{r.note ? ` · ${r.note}` : ""}</li>)}</ul></details>}
              {canRun && <div className="row" style={{ gap: 8, flexWrap: "wrap", marginTop: 12 }}>
                <form action={planAction} className="row" style={{ gap: 6 }}><input type="hidden" name="action" value="cap" />
                  <label className="hint" htmlFor="d-cap">Team searches a day</label>
                  <select id="d-cap" name="cap" defaultValue={String(cap)}>{TEAM_CAP_CHOICES.map((n) => <option key={n} value={n}>{n}</option>)}</select>
                  <button className="btn sm">Save</button></form>
                {plan.failed > 0 && <form action={planAction}><input type="hidden" name="action" value="retry" /><button className="btn sm">Retry {plan.failed} failed</button></form>}
              </div>}
              <p className="hint" style={{ marginBottom: 0 }}>Each search uses up to {DISCOVERY_CAPS.searches} web searches; every search, plan or not, counts toward the team limit. A higher limit finishes sooner and costs more AI usage on the same day.</p>
            </>}
          </Card>

          {canRun && <Card title="Import a list" id="import"><details className="cx-more"><summary>Upload a CSV of creators you researched</summary>
            <p className="small" style={{ marginTop: 0 }}>A CSV of creators researched from public pages. Every row needs a public source link (not an Instagram or Facebook page). Rows join the review queue like agent results; known and removed creators are skipped.</p>
            <form action={importAction} className="row" style={{ gap: 8, flexWrap: "wrap" }}>
              <input className="cx-file" type="file" name="file" accept=".csv,text/csv" required aria-label="CSV file" />
              <button className="btn sm plum">Import</button>
            </form>
            <p className="hint">Columns: <code className="k">{IMPORT_COLUMNS.join(", ")}</code>. Platform is instagram or youtube.</p>
            <form action={importAction}><input type="hidden" name="action" value="confirm" /><button className="btn sm">Check unconfirmed against Instagram and YouTube</button></form>
          </details></Card>}

          {removals.length > 0 && (
            <Card title={`Removal requests (${removals.length})`} flush>
              <div className="cx-list">
                {removals.map((r) => (
                  <div key={r.id} className="cx-li">
                    <div className="cx-grow"><b>{r.platform === "youtube" ? "YouTube" : "Instagram"} @{r.handle}</b><small>{when(r.at)}{r.contact ? ` · reply to ${r.contact}` : ""}{r.note ? ` · ${r.note}` : ""}</small></div>
                    <span className="cx-end"><form action={handleRemoval}><input type="hidden" name="id" value={r.id} /><button className="btn sm plum" disabled={!canRun}>Remove and block</button></form></span>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>

        <div className="cx-stack">
          <Card title="Data sources">
            <div className="cx-list">
              <div className="cx-li"><div className="cx-grow"><b>Public web</b><small>AI web search. Instagram, Facebook, YouTube, TikTok and Threads pages are excluded ({BLOCKED_DOMAINS.length} sites).</small></div><span className="cx-end"><Pill tone={cfg ? "done" : "out"}>{cfg ? "On" : "Needs key"}</Pill></span></div>
              <div className="cx-li"><div className="cx-grow"><b>Instagram check</b><small>Meta Business Discovery from Colatch's business account. Public Business and Creator accounts only.</small></div><span className="cx-end"><Pill tone={ig ? "done" : "out"}>{ig ? "On" : "Not connected"}</Pill></span></div>
              <div className="cx-li"><div className="cx-grow"><b>YouTube check</b><small>YouTube Data API. Numbers are cleared after 30 days, as YouTube requires.</small></div><span className="cx-end"><Pill tone={yt ? "done" : "out"}>{yt ? "On" : "Not connected"}</Pill></span></div>
            </div>
            <p className="hint" style={{ marginTop: 10 }}>No Instagram scraping, no logged-in collection, no DMs. Follower numbers from web pages are never treated as real. Creators can ask to be removed at <a href="/remove">/remove</a>.</p>
          </Card>
          <Card title="Recent searches">
            {runs.length === 0 ? <p className="hint">None yet.</p> : (
              <div className="cx-list">{runs.map((r) => (
                <div key={r.id} className="cx-li"><div className="cx-grow"><b>{r.brief.slice(0, 70)}</b><small>{when(r.started_at)} · {r.searches} searches · {r.found} found · {r.added} queued{r.error ? ` · ${r.error}` : ""}</small></div>
                  <span className="cx-end"><Pill tone={r.state === "done" ? "done" : r.state === "running" ? "soft" : "out"}>{r.state}</Pill></span></div>
              ))}</div>
            )}
          </Card>
          {canRun && (
            <Card title="Switch">
              <form action={toggle}><input type="hidden" name="off" value={off ? "0" : "1"} /><button className="btn sm">{off ? "Switch the agent on" : "Switch the agent off"}</button></form>
            </Card>
          )}
        </div>
      </div>
    </TeamShell>
  );
}
