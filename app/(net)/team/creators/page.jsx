import { redirect } from "next/navigation";
import TeamShell from "../../_ui/TeamShell";
import { flashUrl } from "../../_ui/flash";
import { requireTeam } from "../_guard";
import { env } from "@/lib/net/env";
import { lookupProfile, metaReady, cleanHandle } from "@/lib/net/meta";
import { upsertFromInstagram, compact, erBand, tierFor, int, str, parseCsv, mapCsvRows, NICHES, CREATOR_STATUSES, STAGE_LABEL, PLATFORMS, PLATFORM_IDS, PLATFORM_LABEL, platformsFor } from "@/lib/net/creators";
import { AGE_BANDS, audienceSummary } from "@/lib/net/audience";
import { findSimilar } from "@/lib/net/lookalike";
import { SKILLS, CITIES } from "@/lib/net/match";
import { interpret, whereFor, rankRows, scoreSql, suggestions, maybes, logSearch, hasInput, normFields, splitAsk } from "@/lib/net/aisearch";
import VoiceAsk from "@/components/cx/VoiceAsk";
import { ContactIcons } from "@/components/cx/Contact";
import { addToShortlist, shortlistMessage, shortlistTargets } from "@/lib/net/shortlist";
import { audit } from "@/lib/net/security";
import { importCreators, importMessage } from "@/lib/net/sheetImport";
import { dataHealth } from "@/lib/net/metrics";
import { photoStatus, syncPhotos } from "@/lib/net/igphotos";
import { creatorStatusLabel, nicheLabel, inrFull } from "@/components/team/labels";
import { weekSeries } from "@/lib/net/dashboard";
import { PageHeader, KpiStrip, FilterBar, FilterChips, DataTable, Grid, Section, Card, AsideCard, InlineState, Pill, Split, Cell, Avatar, Pager, paginate, pageHref } from "@/components/ui";

const PAGE = 50;

export const metadata = { title: "Creators", robots: { index: false, follow: false } };

async function saveLookup(fd) {
  "use server";
  await requireTeam("shortlist");
  const handle = String(fd.get("handle") ?? "");
  let id;
  try {
    const p = await lookupProfile(env, handle);
    id = await upsertFromInstagram(env, p);
    await env.DB.prepare("UPDATE creators SET verified = 1 WHERE id = ?").bind(id).run();
  } catch (e) {
    redirect(`/team/creators?lookup=${encodeURIComponent(handle)}&lerr=${encodeURIComponent(e instanceof Error ? e.message : "Lookup failed.")}`);
  }
  redirect(`/team/creators/${id}?saved=1`);
}

async function addCreator(fd) {
  "use server";
  await requireTeam("shortlist");
  const handle = cleanHandle(String(fd.get("handle") ?? ""));
  if (!handle) redirect(flashUrl("/team/creators#add", "err", "Add an Instagram handle."));
  const exists = await env.DB.prepare("SELECT id FROM creators WHERE handle = ?").bind(handle).first();
  if (exists) redirect(`/team/creators/${exists.id}`);
  const id = crypto.randomUUID();
  const followers = int(fd.get("followers"));
  await env.DB.prepare(
    `INSERT INTO creators (id, handle, name, skills, niche, city, language, gender, followers, rate_reel, phone, email, tier, source, notes)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,'manual',?)`
  ).bind(id, handle, str(fd.get("name")), fd.getAll("skills").map(String).join(", ") || null, str(fd.get("niche")), str(fd.get("city")),
    str(fd.get("language")), str(fd.get("gender")), followers, int(fd.get("rate_reel")), str(fd.get("phone")), str(fd.get("email")),
    tierFor(followers), str(fd.get("notes"))).run();
  redirect(`/team/creators/${id}?saved=1`);
}

async function importSheet(fd) {
  "use server";
  const me = await requireTeam("shortlist");
  let msg = "", bad = false;
  try {
    let text = String(fd.get("csv") ?? "");
    const file = fd.get("file");
    if (file && typeof file === "object" && "text" in file && file.size) text = await file.text();
    const rows = mapCsvRows(parseCsv(text));
    if (!rows.length) throw new Error("No rows found. Paste a sheet with a header row.");
    const r = await importCreators(rows);
    msg = importMessage(r);
    await audit({ kind: "team", id: me.id }, "creators.import", "creators", null, r);
  } catch (e) { msg = e instanceof Error ? e.message : "Something went wrong."; bad = true; }
  redirect(flashUrl("/team/creators", bad ? "err" : "ok", msg));
}

async function shortlistSelected(fd) {
  "use server";
  const me = await requireTeam("shortlist", "/team/creators");
  const campaign = String(fd.get("campaign") ?? "");
  const ids = fd.getAll("ids").map(String);
  const back = String(fd.get("back") ?? "/team/creators").startsWith("/team/creators") ? String(fd.get("back")) : "/team/creators";
  let r;
  try { r = await addToShortlist(campaign, ids, me.id); }
  catch (e) { redirect(flashUrl(back, "err", e instanceof Error ? e.message : "Could not add.")); }
  await audit({ kind: "team", id: me.id }, "shortlist.bulk_add", "campaign", campaign, { count: ids.length, added: r.added });
  redirect(`${flashUrl(`/team/campaigns/${encodeURIComponent(campaign)}`, "ok", shortlistMessage(r))}#applicants`);
}

async function getPhotos() {
  "use server";
  const me = await requireTeam("shortlist", "/team/creators");
  const r = await syncPhotos();
  await audit({ kind: "team", id: me.id }, "creators.photos", "creators", null, { done: r.done, missing: r.missing, left: r.left });
  const bits = [`${r.done} updated from Instagram`, r.missing && `${r.missing} private or personal accounts`, `${r.left.toLocaleString("en-IN")} still to do`].filter(Boolean).join(", ");
  redirect(`${flashUrl("/team/creators", r.stopped && !r.done ? "err" : "ok", `${bits}.${r.stopped ? ` ${r.stopped}` : ""}`)}#photos`);
}

export default async function Page({ searchParams }) {
  const me = await requireTeam();
  const u = searchParams ?? {};
  // Everything that doesn't depend on the search starts now and is collected further down, so the waits overlap.
  const soon = {
    photos: photoStatus().catch(() => null),
    health: dataHealth().catch(() => null),
    targets: shortlistTargets(),
    total: env.DB.prepare("SELECT COUNT(*) n FROM creators").first().catch(() => null),
    statuses: env.DB.prepare("SELECT DISTINCT status FROM creators WHERE status IS NOT NULL").all().catch(() => ({ results: [] })),
  };
  const ig = metaReady(env);

  // One-sentence search (typed or spoken in the box at the top): split it into the finder's fields and show results.
  if (typeof u.ask === "string" && u.ask.trim()) {
    const f = splitAsk(u.ask);
    const p = new URLSearchParams();
    if (f.talent) p.set("talent", f.talent);
    if (f.name) p.set("name", f.name);
    if (f.city) p.set("city", f.city);
    if (f.language) p.set("lang", f.language);
    if (f.followers) p.set("followers", f.followers);
    if (f.gender) p.set("gender", f.gender);
    p.set("said", u.ask.trim().slice(0, 200));
    redirect(`/team/creators?${p.toString()}#understood`);
  }

  // Instagram lookup runs on GET (?lookup=handle) so the result survives the round-trip.
  let lookup = null;
  let lookupErr = u.lerr ?? "";
  if (u.lookup && ig && !lookupErr) {
    try { lookup = await lookupProfile(env, String(u.lookup)); } catch (e) { lookupErr = e instanceof Error ? e.message : "Lookup failed."; }
  }

  const q = String(u.q ?? "").trim();
  // Free-text search fields (Claude reads them; keyword rules when no key). Old ?skill=&niche=&fmin= links still work.
  const legacyFollowers = u.fmin || u.fmax ? `${u.fmin || 0} to ${u.fmax || "1 crore"}` : "";
  const fields = normFields({
    talent: u.talent ?? [u.skill, u.niche].filter(Boolean).join(", "),
    name: u.name ?? "", city: u.city ?? "", language: u.lang ?? "", followers: u.followers ?? legacyFollowers,
  });
  const aiAsked = hasInput(fields);
  const saidAsk = typeof u.said === "string" && u.said.trim() !== "";
  const targets = await soon.targets;
  const photos = await soon.photos;
  const health = await soon.health;
  const backUrl = "/team/creators?" + new URLSearchParams(Object.entries(u).filter(([k, v]) => typeof v === "string" && !["ok", "err"].includes(k))).toString();
  // The same search, as a brief for the Discover page ("No matches? Find new creators online").
  const discoverBrief = (typeof u.said === "string" && u.said.trim()) ? u.said.trim().slice(0, 300)
    : [fields.talent && `${fields.talent} creators`, fields.city && `in ${fields.city}`, fields.language && `who post in ${fields.language}`, fields.followers && `${fields.followers} followers`].filter(Boolean).join(" ");
  const fGender = u.gender ?? "";
  const fEr = u.er ? parseFloat(u.er) : null;
  const fViews = int(u.views);
  const fClear = u.clear === "1";
  const fStatus = u.status ?? "";
  const sort = u.sort ?? "followers";
  const where = ["status <> 'blacklisted'"];
  const args = [];
  // % _ and \ in what was typed are matched literally, not as wildcards.
  const qLike = `%${q.slice(0, 120).replace(/[\\%_]/g, (c) => "\\" + c)}%`;
  if (q) { where.push("(handle LIKE ? OR name LIKE ? OR bio LIKE ? OR tags LIKE ? OR notes LIKE ? OR skills LIKE ? OR niche LIKE ?)"); for (let i = 0; i < 7; i++) args.push(qLike); }
  if (fGender) { where.push("gender = ?"); args.push(fGender); }
  if (fEr != null && !isNaN(fEr)) { where.push("engagement_rate >= ?"); args.push(fEr); }
  if (fViews) { where.push("avg_views >= ?"); args.push(fViews); }
  if (fClear) where.push("metrics IS NOT NULL AND jsonb_array_length(COALESCE(metrics->'notes', '[]'::jsonb)) = 0");
  if (fStatus === "blacklisted") { where[0] = "status = 'blacklisted'"; } else if (fStatus) { where.push("status = ?"); args.push(fStatus); }
  // Audience filters read the creator's self-reported split (creators.audience, see lib/net/audience.ts).
  const fAud = ["women", "men"].includes(u.aud) ? u.aud : "";
  const fACity = String(u.acity ?? "").trim().slice(0, 40);
  const fAge = AGE_BANDS.includes(u.aage) ? u.aage : "";
  const fPf = [].concat(u.pf ?? []).map(String).filter((x) => PLATFORM_IDS.includes(x));
  const fLike = cleanHandle(String(u.like ?? ""));
  if (fAud) where.push(`COALESCE((audience->'gender'->>'${fAud}')::numeric, 0) >= 60`);
  if (fACity) { where.push("EXISTS (SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(audience->'cities') = 'array' THEN audience->'cities' ELSE '[]'::jsonb END) e WHERE e->>'name' LIKE ?)"); args.push(`%${fACity}%`); }
  if (fAge) { where.push("audience->>'core_age' = ?"); args.push(fAge); }
  const fNet = u.net === "1";
  if (fNet) where.push("network_at IS NOT NULL");
  // Every ticked platform must be on the creator's profile.
  for (const plat of fPf) { where.push("EXISTS (SELECT 1 FROM creator_platforms p WHERE p.creator_id = creators.id AND p.platform = ?)"); args.push(plat); }
  // Everything above is the "base" the suggestions keep; the AI-read fields go on last.
  const base = { where: [...where], args: [...args] };
  const t0 = Date.now();
  // How many creators this search could return at all: with none, Claude isn't asked (no cost for an empty database).
  const poolN = aiAsked ? Number((await env.DB.prepare(`SELECT COUNT(*) n FROM creators WHERE ${where.join(" AND ")}`).bind(...args).first().catch(() => null))?.n ?? -1) : -1;
  const ai = aiAsked ? await interpret(fields, { actor: me.id, pool: poolN }).catch(() => null) : null;
  if (ai) { const w = whereFor(ai.filters); where.push(...w.where); args.push(...w.args); }
  const order = sort === "er" ? "engagement_rate DESC NULLS LAST" : sort === "views" ? "avg_views DESC NULLS LAST" : sort === "quality" ? "quality_score DESC NULLS LAST" : sort === "new" ? "created_at DESC" : sort === "rate" ? "NULLIF(rate_reel, 0) ASC NULLS LAST" : sort === "name" ? "LOWER(COALESCE(NULLIF(name, ''), handle)) ASC" : "followers DESC NULLS LAST";
  let rows = [];
  let pg = null;
  let total = 0;
  let dbErr = "";
  let extraStatuses = [];
  let seed = null;
  let pf = {};
  try {
    if (fLike) {
      // Lookalike mode: rank creators like @handle (lib/net/lookalike.ts); the other filters still apply.
      seed = await env.DB.prepare("SELECT * FROM creators WHERE handle = ?").bind(fLike).first();
      if (seed) rows = (await findSimilar(env, seed, { limit: 200, where: where.slice(1), args })).map((r) => ({ ...r.creator, _score: r.score, _why: r.why }));
    } else {
      // With a free-text search and the default sort, Postgres ranks every match (talent hits, then synonyms, city,
      // language) before the limit, so the best match is never cut off. rankRows() then only adds "why it matched".
      if (ai && sort === "followers") {
        const sc = scoreSql(ai.filters);
        rows = (await env.DB.prepare(`SELECT * FROM creators WHERE ${where.join(" AND ")} ORDER BY (${sc.expr}) DESC, followers DESC NULLS LAST, id ASC LIMIT 200`).bind(...args, ...sc.args).all()).results ?? [];
        rows = rankRows(rows, ai.filters);
      } else {
        // Every creator can be reached: the database counts them all and returns one page at a time.
        const all = Number((await env.DB.prepare(`SELECT COUNT(*) n FROM creators WHERE ${where.join(" AND ")}`).bind(...args).first())?.n ?? 0);
        const pages = Math.max(1, Math.ceil(all / PAGE)), page = Math.min(Math.max(1, int(u.page) || 1), pages), start = (page - 1) * PAGE;
        rows = (await env.DB.prepare(`SELECT * FROM creators WHERE ${where.join(" AND ")} ORDER BY ${order}, id ASC LIMIT ${PAGE} OFFSET ${start}`).bind(...args).all()).results ?? [];
        if (ai) rows = rows.map((r) => ({ ...r, _why: rankRows([r], ai.filters)[0]._why }));
        pg = { rows, page, pages, size: PAGE, total: all, from: all ? start + 1 : 0, to: start + rows.length };
      }
    }
    pf = await platformsFor(env, rows.map((r) => r.id));
    total = (await soon.total)?.n ?? 0;
    // Stored statuses outside the standard list (e.g. "active") still get a filter option.
    extraStatuses = ((await soon.statuses).results ?? []).map((r) => r.status).filter((x) => x && !CREATOR_STATUSES.includes(x));
  } catch (e) { dbErr = e instanceof Error ? e.message : String(e); }
  pg = pg || paginate(rows, u.page, PAGE);
  let matched = pg.total, sugg = [], maybe = [];
  if (ai && !dbErr && !seed) {
    matched = Number((await env.DB.prepare(`SELECT COUNT(*) n FROM creators WHERE ${where.join(" AND ")}`).bind(...args).first().catch(() => null))?.n ?? rows.length);
    [sugg, maybe] = await Promise.all([suggestions(ai.filters, base, matched).catch(() => []), matched < 12 && !fLike ? maybes(ai.filters, base, rows.map((r) => String(r.id))).catch(() => []) : [], logSearch(me.email, ai.mode, ai.filters, matched, Date.now() - t0)]);
  }
  const addHref = (add) => {
    const sp = new URLSearchParams();
    for (const [key, val] of Object.entries(u)) if (!["ok", "err", "lerr", "page", "skill", "niche", "fmin", "fmax", "talent", "city", "followers"].includes(key)) [].concat(val).forEach((x) => x !== "" && x != null && sp.append(key, String(x)));
    sp.set("talent", fields.talent); sp.set("city", fields.city); sp.set("followers", fields.followers);
    if (add.talent) sp.set("talent", [fields.talent, add.talent].filter(Boolean).join(", "));
    if (add.city) sp.set("city", [fields.city, add.city].filter(Boolean).join(", "));
    if (add.followers === "") sp.delete("followers");
    for (const k of [...sp.keys()]) if (!sp.get(k)) sp.delete(k);
    return `/team/creators?${sp.toString()}#finder`;
  };
  const fmtN = (n) => (n == null ? "" : compact(n));
  const filtered = Boolean(q || aiAsked || fGender || fEr != null || fViews || fClear || fStatus || fAud || fACity || fAge || fPf.length || fLike || fNet);
  const initials = (s) => String(s).replace(/[^a-z0-9]/gi, " ").trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("");
  const flash = u.err || u.ok;
  const lb = lookup ? erBand(lookup.engagement_rate, lookup.followers) : null;

  // Read-only roll-up of the whole database for the KPI strip. A failure only blanks the tiles.
  const kpiQ = env.DB.prepare(
    `SELECT COUNT(*) n, SUM(CASE WHEN verified = 1 THEN 1 ELSE 0 END) v, AVG(engagement_rate) er,
            SUM(CASE WHEN EXISTS (SELECT 1 FROM creator_accounts a WHERE a.creator_id = creators.id) THEN 1 ELSE 0 END) logins
     FROM creators WHERE COALESCE(status, '') <> 'blacklisted'`
  ).first().catch(() => null);
  const since = new Date(Date.now() - 84 * 864e5).toISOString().replace("T", " ").slice(0, 19);
  const [kpi, joinedAt, toReview, dbTiers] = await Promise.all([
    kpiQ,
    // Sign-ups per week for the Creators tile (read-only; created_at is stored as UTC text).
    env.DB.prepare("SELECT created_at FROM creators WHERE created_at >= ? AND COALESCE(status, '') <> 'blacklisted'").bind(since).all().then((r) => (r.results ?? []).map((x) => x.created_at)).catch(() => []),
    // Review queue: newest creators with no quality score yet (read-only).
    env.DB.prepare("SELECT id, name, handle, followers, city, created_at, COUNT(*) OVER () total FROM creators WHERE quality_score IS NULL AND COALESCE(status, '') <> 'blacklisted' ORDER BY created_at DESC LIMIT 5").all().then((r) => r.results ?? []).catch(() => []),
    // Size bar for the whole database; not needed when a search is on.
    ai || fLike ? null : env.DB.prepare(
      `SELECT COALESCE(NULLIF(tier, ''), CASE WHEN followers IS NULL THEN NULL WHEN followers < 10000 THEN 'Nano' WHEN followers < 100000 THEN 'Micro'
         WHEN followers < 500000 THEN 'Mid' WHEN followers < 1000000 THEN 'Macro' ELSE 'Mega' END) t, COUNT(*) n
       FROM creators WHERE ${where.join(" AND ")} GROUP BY 1`
    ).bind(...args).all().then((r) => r.results ?? []).catch(() => null),
  ]);
  const kn = (v) => (kpi ? Number(v || 0) : "—");
  const joined = weekSeries(joinedAt, Date.now(), 12);
  const joinedN = joined.reduce((a, b) => a + b, 0);
  const toReviewN = Number(toReview[0]?.total || 0);
  const avgEr = kpi?.er != null ? `${Number(kpi.er).toFixed(1)}%` : "—";
  // Sort chips keep every other filter in the link.
  const sortHref = (v) => {
    const sp = new URLSearchParams();
    for (const [key, val] of Object.entries(u)) if (!["sort", "ok", "err", "lerr"].includes(key)) [].concat(val).forEach((x) => x !== "" && x != null && sp.append(key, String(x)));
    if (v !== "followers") sp.set("sort", v);
    const qs = sp.toString();
    return `/team/creators${qs ? `?${qs}` : ""}`;
  };
  // Table first: the team compares creators side by side. Cards stay one tap away.
  const asTable = u.view !== "cards";
  const viewHref = (v) => { const sp = new URLSearchParams(sortHref(sort).split("?")[1] || ""); sp.delete("view"); if (v === "cards") sp.set("view", "cards"); const qs = sp.toString(); return `/team/creators${qs ? `?${qs}` : ""}#finder`; };
  const SORTS = [["followers", "Biggest first"], ["er", "Best engagement"], ["views", "Most viewed"], ["rate", "Lowest reel rate"], ["quality", "Best quality score"], ["new", "Newest"], ["name", "Name A to Z"]];
  const TIERS = ["Nano", "Micro", "Mid", "Macro", "Mega"];
  // The size bar covers every creator it describes: the whole database (read-only roll-up) when nothing is
  // filtered, otherwise every row in this list. Creators without a follower count get their own "Size not known" part.
  const tierOf = (r) => { const t = r.tier || tierFor(r.followers); return TIERS.includes(t) ? t : "Size not known"; };
  const tierCount = {};
  if (dbTiers) for (const r of dbTiers) { const t = TIERS.includes(r.t) ? r.t : "Size not known"; tierCount[t] = (tierCount[t] || 0) + Number(r.n || 0); }
  else for (const r of rows) tierCount[tierOf(r)] = (tierCount[tierOf(r)] || 0) + 1;
  const tierParts = [...TIERS, "Size not known"].map((t) => ({ label: t, n: tierCount[t] || 0 })).filter((x) => x.n > 0);
  const tierTotal = tierParts.reduce((a, x) => a + x.n, 0);
  // Tapping a heading sorts by it, and keeps every filter.
  const by = (v, text, arrow = "↓") => (seed ? text : <a href={`${sortHref(v)}#finder`} aria-current={sort === v ? "true" : undefined} title={`Sort by ${text.toLowerCase()}`}>{text}{sort === v ? <span aria-hidden="true">{arrow}</span> : null}</a>);
  const none = (why) => <span className="cx-dim" title={why}>—</span>;
  const mtOf = (c) => { try { return (typeof c.metrics === "string" ? JSON.parse(c.metrics) : c.metrics) || {}; } catch { return {}; } };
  const viewsOf = (c) => mtOf(c).median_views || (c.avg_views > 0 ? Math.round(c.avg_views) : null);
  const num = (v, why) => (v != null && v !== "" ? compact(Math.round(Number(v))) : none(why));
  const NOIG = "Not known yet. Comes from Instagram or a sheet.";
  const columns = [
    ...(targets.length ? [{ key: "pick", label: "Pick", labelHidden: true, className: "cx-cc1", render: (c) => (
      <label className="cx-pick" title="Tick to add to a campaign shortlist"><input type="checkbox" name="ids" value={c.id} form="bulk-shortlist" aria-label={`Pick ${c.name || c.handle}`} /></label>
    ) }] : []),
    { key: "creator", label: by("name", "Creator", "↑"), className: "cx-cc2", render: (c) => (
      <span className="cx-crname"><Avatar name={c.name || c.handle} src={c.profile_pic || undefined} size={36} />
        <span><a href={`/team/creators/${c.id}`}>{c.name || c.handle}{c.verified ? " ✓" : ""}</a><small>@{c.handle}</small></span></span>
    ) },
    { key: "contact", label: "Contact", render: (c) => <ContactIcons c={c} /> },
    ...(ai && !seed ? [{ key: "match", label: "Why it matched", render: (c) => <span className="small">{c._why || <span className="cx-dim">bio or tags</span>}</span> }] : []),
    ...(seed ? [{ key: "why", label: "Why similar", render: (c) => <span className="tr-simwhy"><span className="sim-score sm">{c._score}<small>/100</small></span> <span className="small">{c._why}</span></span> }] : []),
    { key: "followers", label: by("followers", "Followers"), num: true, render: (c) => <b>{num(c.followers, NOIG)}</b> },
    { key: "views", label: by("views", "Avg views"), num: true, render: (c) => num(viewsOf(c), NOIG) },
    { key: "er", label: by("er", "Engagement"), num: true, render: (c) => { const b = erBand(c.engagement_rate, c.followers); return c.engagement_rate != null ? <span className={`pill ${b.tone}`} title={b.label}>{c.engagement_rate}%</span> : none(NOIG); } },
    { key: "likes", label: "Avg likes", num: true, render: (c) => num(c.avg_likes, NOIG) },
    { key: "rate", label: by("rate", "Reel rate", "↑"), num: true, render: (c) => (c.rate_reel ? inrFull(c.rate_reel) : none("No rate saved yet")) },
    { key: "cpv", label: <span title="Reel rate divided by average views">Cost per view</span>, num: true, render: (c) => (c.rate_reel && viewsOf(c) ? `₹${(c.rate_reel / viewsOf(c)).toFixed(2)}` : none("Needs a reel rate and average views")) },
    { key: "comments", label: "Avg comments", num: true, render: (c) => num(c.avg_comments, NOIG) },
    { key: "week", label: "Posts a week", num: true, render: (c) => mtOf(c).per_week ?? none(NOIG) },
    { key: "talent", label: "Niche", render: (c) => { const l = (c.niche || c.skills || "").split(",").map((x) => x.trim()).filter(Boolean); return l.length ? <span className="cx-nw" title={l.join(", ")}>{c.niche ? nicheLabel(l[0]) : l[0]}{l.length > 1 ? ` +${l.length - 1}` : ""}</span> : none("Not filled in"); } },
    { key: "city", label: "City", render: (c) => c.city || none("Not filled in") },
    { key: "language", label: "Language", render: (c) => (c.language ? <span className="cx-nw" title={c.language}>{c.language}</span> : none("Not filled in")) },
    { key: "platforms", label: "Also on", render: (c) => (pf[c.id]?.length ? <span className="cx-nw">{pf[c.id].map((p) => `${PLATFORM_LABEL[p.platform]}${p.followers != null ? ` ${compact(p.followers)}` : ""}`).join(", ")}</span> : none("Only one platform saved")) },
    { key: "audience", label: "Audience", render: (c) => audienceSummary(c) || none("The creator adds this") },
    { key: "quality", label: by("quality", "Quality"), num: true, render: (c) => c.quality_score ?? none("Not reviewed yet") },
    { key: "status", label: "Status", render: (c) => <Pill>{creatorStatusLabel(c.status)}</Pill> },
    { key: "synced", label: "Numbers from", render: (c) => (c.last_synced_at ? <span title="Last checked with Instagram">{new Date(c.last_synced_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })}</span> : <span className="cx-dim" title="Typed in or from a sheet, not checked with Instagram">Sheet</span>) },
  ];
  // The main numbers always have a column, so it is clear what is still missing. The extra ones wait until someone on the page has them.
  const has = { talent: (c) => c.niche || c.skills, comments: (c) => c.avg_comments != null, week: (c) => mtOf(c).per_week != null, language: (c) => c.language, platforms: (c) => pf[c.id]?.length, audience: (c) => audienceSummary(c), quality: (c) => c.quality_score != null };
  const extras = ["comments", "week", "language", "platforms", "audience", "quality"];
  const shownCols = columns.filter((c) => !extras.includes(c.key) || pg.rows.some(has[c.key]));
  const noViews = !ig && pg.rows.length > 0 && !pg.rows.some((c) => viewsOf(c) || c.engagement_rate != null);
  const activeFilters = [fields.talent, fields.name, fields.city, fields.language, fields.followers, q, fGender, u.er, fViews, fClear, fStatus, fAud, fACity, fAge, fLike, fNet].filter(Boolean).length + (fPf.length ? 1 : 0);
  const moreOpen = Boolean(fGender || u.er || fViews || fClear || fStatus || fAud || fACity || fAge || fPf.length || fLike || fNet);

  return (
    <TeamShell active="finder" email={me.email} role={me.role}>
      <PageHeader
        actions={<a className="btn-foil" href="#add">+ Add creators</a>}
        title="Creators"
        sub="Everyone in Colatch's database. Search, compare, contact them or add them to a campaign shortlist."
      />

      {dbErr && <div style={{ marginBottom: 16 }}><InlineState kind="error" label="Database not reachable.">{dbErr}</InlineState></div>}
      {flash && <div className={`note ${u.err ? "bad" : "good"}`} style={{ marginBottom: 16 }}>{flash}</div>}


      <VoiceAsk action="/team/creators" label="Say or type who you need" button="Search"
        placeholder="Fitness guys in Mumbai, Hindi, 50k to 2 lakh" defaultValue={typeof u.said === "string" ? u.said : ""} />
      {!filtered && !seed && (
        <div className="cx-ask-chips cx-ask-eg" aria-label="Example searches">
          {["dancers in Delhi, Punjabi", "food bloggers Bengaluru under 1 lakh", "Mumbai ke fitness wale 50k se 2 lakh", "micro tech reviewers"].map((x) => (
            <a key={x} href={`/team/creators?ask=${encodeURIComponent(x)}`}>{x}</a>
          ))}
        </div>
      )}

      <Section id="finder" className="cx-crsec" title={seed ? `${rows.length} creators like @${seed.handle}` : filtered ? `${(ai ? matched : pg.total).toLocaleString("en-IN")} matching ${(ai ? matched : pg.total) === 1 ? "creator" : "creators"}` : `${Number(total).toLocaleString("en-IN")} creators in the database`}
        sub={seed ? <>Ranked by shared talent and niche, size, city, languages, engagement, audience and platforms. <a className="link" href={`/team/creators/${seed.id}`}>Open @{seed.handle}</a></> : rows.length === 200 ? "The 200 best matches. Add a filter to narrow them down." : "Tap a heading to sort. Tap a name to open the full profile."}>
        {!seed && <div className="cx-crview"><FilterChips name="view" label="View" current={asTable ? "table" : "cards"} hrefFor={viewHref} options={[{ value: "table", label: "Table" }, { value: "cards", label: "Cards" }]} /></div>}
        <details className="cx-filters-fold cx-filters-btn" open={filtered && !saidAsk && !rows.length}>
        <summary>Filters{activeFilters ? <b>{activeFilters}</b> : null}</summary>
        <form className="panel filters" method="get">
          <div className="fld"><label htmlFor="f-tc-talent">Talent or niche</label><input id="f-tc-talent" name="talent" defaultValue={fields.talent} placeholder="gym guys, dancers, food bloggers…" /></div>
          <div className="fld"><label htmlFor="f-tc-name">Name or @handle</label><input id="f-tc-name" name="name" defaultValue={fields.name} placeholder="Any" /></div>
          <div className="fld"><label htmlFor="f-tc-city">City</label><input id="f-tc-city" name="city" list="cities" defaultValue={fields.city} placeholder="Bombay, Pune…" /></div>
          <div className="fld"><label htmlFor="f-tc-lang">Language</label><input id="f-tc-lang" name="lang" defaultValue={fields.language} placeholder="Hindi, Gujarati…" /></div>
          <div className="fld"><label htmlFor="f-tc-followers">Followers</label><input id="f-tc-followers" name="followers" defaultValue={fields.followers} placeholder="50k to 2 lakh, micro, 1M+" /></div>
          <div className="fld"><label htmlFor="f-team-creators-q-1">Anything else</label><input id="f-team-creators-q-1" name="q" defaultValue={q} placeholder="Bio, tag, note…" /></div>
          <button className="btn plum" type="submit">Search</button>
          {filtered && <a className="btn ghost" href="/team/creators">Clear</a>}
          <details className="cx-more finder-fold" open={moreOpen}><summary>More filters</summary>
          <div className="finder-more">
          <div className="fld"><label htmlFor="f-team-creators-gender-6">Gender</label><select id="f-team-creators-gender-6" name="gender" defaultValue={fGender}><option value="">Any</option>{["Female", "Male", "Other"].map((s) => <option key={s}>{s}</option>)}</select></div>
          <div className="fld"><label htmlFor="f-team-creators-er-7">Min engagement %</label><input id="f-team-creators-er-7" name="er" defaultValue={u.er ?? ""} placeholder="e.g. 2" /></div>
          <div className="fld"><label htmlFor="f-team-creators-views">Min average views</label><input id="f-team-creators-views" name="views" inputMode="numeric" defaultValue={u.views ?? ""} placeholder="e.g. 10000" /></div>
          <div className="fld"><label htmlFor="f-team-creators-clear">Warnings</label><select id="f-team-creators-clear" name="clear" defaultValue={fClear ? "1" : ""}><option value="">Any</option><option value="1">Checked, nothing unusual</option></select></div>
          <div className="fld"><label htmlFor="f-team-creators-status-8">Status</label><select id="f-team-creators-status-8" name="status" defaultValue={fStatus}><option value="">Any</option>{[...CREATOR_STATUSES, ...extraStatuses].map((s) => <option key={s} value={s}>{creatorStatusLabel(s)}</option>)}</select></div>
          <div className="fld"><label htmlFor="f-team-creators-sort-9">Sort</label><select id="f-team-creators-sort-9" name="sort" defaultValue={sort}>{SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
            <div className="fld"><label htmlFor="f-team-creators-net">Creator network</label><select id="f-team-creators-net" name="net" defaultValue={fNet ? "1" : ""}><option value="">Any</option><option value="1">Asked for future work</option></select></div>
            <div className="fld"><label htmlFor="f-team-creators-like">Find creators like</label><input id="f-team-creators-like" name="like" defaultValue={u.like ?? ""} placeholder="@handle" autoCapitalize="none" spellCheck={false} /></div>
            <div className="fld"><label htmlFor="f-team-creators-aud">Audience mostly</label><select id="f-team-creators-aud" name="aud" defaultValue={fAud}><option value="">Any</option><option value="women">Women (60%+)</option><option value="men">Men (60%+)</option></select></div>
            <div className="fld"><label htmlFor="f-team-creators-acity">Audience city</label><input id="f-team-creators-acity" name="acity" list="cities" defaultValue={fACity} placeholder="In their top cities" /></div>
            <div className="fld"><label htmlFor="f-team-creators-aage">Core audience age</label><select id="f-team-creators-aage" name="aage" defaultValue={fAge}><option value="">Any</option>{AGE_BANDS.map((b) => <option key={b} value={b}>{b}</option>)}</select></div>
            <fieldset className="fld pf-filter">
              <legend>Also on <span className="opt">— all ticked</span></legend>
              <div className="chips">{PLATFORMS.map((p) => <label key={p.id} className="chip"><input type="checkbox" name="pf" value={p.id} defaultChecked={fPf.includes(p.id)} /><span>{p.label}</span></label>)}</div>
            </fieldset>
          </div>
          </details>
        </form>
        </details>
        <datalist id="cities">{CITIES.map((c) => <option key={c} value={c} />)}</datalist>
        {ai && (
          <div className="ai-read tr-gap" data-testid="ai-read" id="understood">
            <p className="ai-read__h"><b>{ai.mode === "keyword" ? "Keyword search" : ai.mode === "rules" ? "Understood instantly" : "Read by AI"}</b>{ai.mode === "cache" ? " · from the last 24 hours" : ""} · {matched.toLocaleString("en-IN")} {matched === 1 ? "creator" : "creators"}</p>
            <div className="chips">
              {ai.filters.niches.length > 0 && <span className="tag">Talent: {ai.filters.niches.join(", ")}</span>}
              {ai.filters.names.length > 0 && <span className="tag">Name: {ai.filters.names.join(", ")}</span>}
              {ai.filters.cities.length > 0 && <span className="tag">City: {ai.filters.cities.join(", ")}</span>}
              {ai.filters.languages.length > 0 && <span className="tag">Language: {ai.filters.languages.join(", ")}</span>}
              {fGender && <span className="tag">Gender: {fGender}</span>}
              {(ai.filters.followersMin != null || ai.filters.followersMax != null) && <span className="tag">Followers: {ai.filters.followersMin != null && ai.filters.followersMax != null ? `${fmtN(ai.filters.followersMin)} to ${fmtN(ai.filters.followersMax)}` : ai.filters.followersMin != null ? `${fmtN(ai.filters.followersMin)} and up` : `up to ${fmtN(ai.filters.followersMax)}`}</span>}
            </div>
            {ai.note && <p className="hint" style={{ margin: "8px 0 0" }}>{ai.note}{(me.role === "owner" || me.role === "admin") && ai.mode === "keyword" ? <> <a className="link" href="/team/admin/ai">Set up AI</a></> : null}</p>}
            {sugg.length > 0 && <div className="ai-sugg"><span className="hint">Widen the search:</span>{sugg.map((s) => <a key={s.label} className="chip" href={addHref(s.add)}>{s.label} <b>+{s.extra.toLocaleString("en-IN")}</b></a>)}</div>}
          </div>
        )}

        {fLike && !seed && !dbErr && <div className="note bad tr-gap">No creator @{fLike} in the database yet. Look them up on Instagram above, then search again.</div>}
        {!seed && !asTable && <div className="tr-gap"><FilterBar label="Sort creators">
          <FilterChips name="sort" label="Sort by" current={sort} hrefFor={sortHref} options={SORTS.map(([value, label]) => ({ value, label }))} />
        </FilterBar></div>}
        {targets.length > 0 && (pg.rows.length > 0 || maybe.length > 0) && (
          <form id="bulk-shortlist" action={shortlistSelected} className="cx-bulk">
            <input type="hidden" name="back" value={backUrl} />
            <span className="cx-bulk-t">Tick creators, then add them to a campaign shortlist:</span>
            <select name="campaign" required aria-label="Campaign" defaultValue={typeof u.campaign === "string" ? u.campaign : ""}>
              <option value="" disabled>Choose a campaign…</option>
              {targets.map((t) => <option key={t.id} value={t.id}>{t.title}{t.brand ? ` · ${t.brand}` : ""}{t.status === "pending" ? " (not live yet)" : ""}</option>)}
            </select>
            <button className="cx-btn pri">Add to shortlist</button>
          </form>
        )}
        {pg.rows.length > 0 && !asTable && !seed && <ul className="cx-people" aria-label="Creators">{pg.rows.map((c) => {
          const facts = [c.network_at && "In the network", has.talent(c) && (c.niche || c.skills || "").split(",").map((x) => x.trim()).filter(Boolean).slice(0, 2).join(", "), c.city, c.avg_views > 0 && `${compact(Math.round(c.avg_views))} avg views`, c.engagement_rate != null && `${c.engagement_rate}% engagement`, c.rate_reel && `${inrFull(c.rate_reel)} a reel`, c.quality_score != null && `Quality ${c.quality_score}`].filter(Boolean);
          return (
            <li key={c.id} className="cx-person">
              {targets.length > 0 && <label className="cx-pick" title="Tick to add to a campaign shortlist"><input type="checkbox" name="ids" value={c.id} form="bulk-shortlist" aria-label={`Pick ${c.name || c.handle}`} /></label>}
              <Avatar name={c.name || c.handle} src={c.profile_pic || undefined} size={64} />
              <span className="cx-person__n"><a href={`/team/creators/${c.id}`}>{c.name || c.handle}{c.verified ? " ✓" : ""}</a></span>
              <span className="cx-person__h">@{c.handle}</span>
              <span className="cx-person__f">{c.followers != null ? <><b>{compact(c.followers)}</b>followers<em>{tierOf(c)}</em></> : "Followers not known"}</span>
              {(facts.length > 0 || (ai && c._why)) && <p className="cx-person__m">{[...facts, ai && c._why && `Matched: ${c._why}`].filter(Boolean).join(" · ")}</p>}
            </li>);
        })}</ul>}
        {(asTable || seed || !pg.rows.length) && <DataTable label="Creators" columns={shownCols} rows={pg.rows} scroll stack={false} className="cx-crwrap"
          empty={{ title: filtered ? "No creator matches these filters." : "No creators yet.", body: filtered ? "Loosen a filter, or let the agent find new creators online for this search." : "Import your existing sheet below, add creators by hand, find new ones online, or share the creator sign-up page so they join themselves.", action: filtered
            ? <span className="row" style={{ gap: 8, justifyContent: "center", flexWrap: "wrap" }}><a className="btn sm plum" href={`/team/discovery?brief=${encodeURIComponent(discoverBrief)}`}>Discover new creators</a><a className="btn sm" href="/team/creators">Clear the filters</a></span>
            : <span className="row" style={{ gap: 8, justifyContent: "center", flexWrap: "wrap" }}><a className="btn sm" href="#add">Add creators</a><a className="btn sm plum" href="/team/discovery">Discover creators</a></span> }} />}
        {asTable && noViews && <p className="hint" style={{ margin: "10px 2px 0" }}>Views, engagement and likes are blank because the imported sheet had only followers. They fill in once Instagram is connected.</p>}
        {maybe.length > 0 && <><h3 className="cx-soch">Might also fit</h3><p className="hint" style={{ margin: "0 0 12px" }}>The talent matches, but some details aren't filled in yet. Open the profile to check.</p>
          <ul className="cx-people" aria-label="Creators who might fit">{maybe.map((c) => <li key={c.id} className="cx-person">
            {targets.length > 0 && <label className="cx-pick" title="Tick to add to a campaign shortlist"><input type="checkbox" name="ids" value={c.id} form="bulk-shortlist" aria-label={`Pick ${c.name || c.handle}`} /></label>}
            <Avatar name={c.name || c.handle} src={c.profile_pic || undefined} size={64} />
            <span className="cx-person__n"><a href={`/team/creators/${c.id}`}>{c.name || c.handle}</a></span><span className="cx-person__h">@{c.handle}</span>
            <span className="cx-person__f">{c.followers != null ? <><b>{compact(c.followers)}</b>followers<em>{tierOf(c)}</em></> : "Followers not known"}</span>
            <p className="cx-person__m">{[(c.niche || c.skills || "").split(",").slice(0, 2).join(", "), c.city, `Check: ${c._gaps.join(", ")}`].filter(Boolean).join(" · ")}</p></li>)}</ul></>}
        <Pager p={pg} noun={["creator", "creators"]} label="Creator pages" hrefFor={(n) => pageHref(u, n, { path: "/team/creators", hash: "#finder", drop: ["ok", "err", "lerr", "lookup"] })} />
      </Section>

      <KpiStrip label="Creator database at a glance" items={[
        { label: "Creators", value: kn(kpi?.n), spark: joined, sparkLabel: "Creators added per week, last 12 weeks", foot: `+${joinedN} in 12 weeks · blacklist excluded` },
        { label: "Numbers checked", value: kn(kpi?.v), foot: "followers confirmed on Instagram" },
        { label: "With a portal login", value: kn(kpi?.logins), foot: "can apply and accept deals" },
        { featured: true, label: "Average engagement", value: avgEr, foot: "across creators with an engagement figure" },
      ]} />

      <Grid aside={
        <AsideCard eyebrow="Insight" title={seed ? `Creators like <b>@${seed.handle}</b>` : filtered ? "This search by size" : "The database by size"}
          foot={filtered ? <a href="/team/creators">Clear the search</a> : <a href="#add">Import a sheet</a>}>
          {tierParts.length ? <Split label={dbTiers && !filtered ? "Every creator in the database by tier" : "Creators in this list by tier"} parts={tierParts} /> : <p className="small">No creators in this list yet.</p>}
          <p className="small">{dbTiers && !filtered ? `All ${tierTotal.toLocaleString("en-IN")} creators in the database.` : rows.length === 200 ? "The first 200 by the current sort." : `All ${pg.total.toLocaleString("en-IN")} in this list.`} Tiers follow followers: Nano under 10K, Micro to 1L, Mid to 5L, Macro to 10L, Mega above.</p>
        </AsideCard>
      }>
        {photos && (photos.due > 0 || photos.have > 0) && <Section id="photos" title="Instagram photos" sub={`${photos.have.toLocaleString("en-IN")} with a photo, ${photos.due.toLocaleString("en-IN")} still to fetch${photos.missing ? `, ${photos.missing.toLocaleString("en-IN")} private or personal` : ""}.`}>
          <Card>{ig ? <form action={getPhotos} className="row" style={{ gap: 12, flexWrap: "wrap" }}><button className="btn plum" disabled={!photos.due || !photos.hourLeft}>Get photos and follower counts</button>
            <span className="hint">{photos.hourLeft ? "Takes under a minute, biggest accounts first. Instagram allows about 180 an hour, and a daily job continues on its own." : "This hour's Instagram limit is used up. Try again in an hour."}</span></form>
            : <p className="hint" style={{ margin: 0 }}>Photos and live follower counts start once Instagram is connected.</p>}</Card>
        </Section>}
        {health && health.n > 0 && <Section id="gaps" title="What we still don't know" sub={`Across ${health.n.toLocaleString("en-IN")} creators${health.stale ? `. ${health.stale.toLocaleString("en-IN")} were last updated over 45 days ago` : ""}.`}>
          <DataTable caption="Missing creator details" rows={health.rows} columns={[
            { key: "label", label: "Detail" }, { key: "have", label: "Filled", num: true, primary: true, render: (r) => `${Math.floor((r.have / health.n) * 100)}%` },
            { key: "miss", label: "Missing", num: true, render: (r) => (health.n - r.have).toLocaleString("en-IN") }, { key: "by", label: "What fills it" }]} />
        </Section>}
        <Section id="lookup" title="Look up on Instagram" actions={ig ? <Pill tone="done">Instagram connected</Pill> : <Pill tone="wait">Instagram not connected</Pill>}>
          <Card>
            <form method="get" className="row tr-fields">
              <input className="in tr-grow" name="lookup" aria-label="Instagram handle or link" placeholder="@handle or instagram.com/handle" required defaultValue={lookup?.handle ?? u.lookup ?? ""} />
              <button className="btn plum" type="submit" disabled={!ig}>Look up</button>
            </form>
            {!ig && <p className="hint" style={{ margin: "10px 0 0" }}>Instagram isn't connected yet, so live followers can't be pulled here. {me.role === "owner" || me.role === "admin" ? "Set it up in Admin (Meta app keys in Vercel)." : "Ask an admin to connect it."} Until then, add creators by hand or import a sheet below.</p>}
            {lookupErr && <div className="note bad" style={{ marginTop: 14 }}>{lookupErr}</div>}
            {lookup && (
              <div className="tr-lookup">
                <div className="spread">
                  <div className="who"><div className="ava" style={{ width: 56, height: 56 }}>{lookup.profile_pic ? <img src={lookup.profile_pic} alt="" /> : initials(lookup.handle)}</div>
                    <div><b style={{ fontSize: 17 }}>{lookup.name || lookup.handle}</b><span>@{lookup.handle} · {tierFor(lookup.followers)}</span></div></div>
                  <form action={saveLookup} className="row"><input type="hidden" name="handle" value={lookup.handle} /><button className="btn plum">Save to database</button></form>
                </div>
                <dl className="tr-stats">
                  <div><dt>Followers</dt><dd>{compact(lookup.followers)}</dd></div>
                  <div><dt>Engagement</dt><dd>{lookup.engagement_rate}% <span className={`pill ${lb.tone}`}>{lb.label}</span></dd></div>
                  <div><dt>Avg likes · comments</dt><dd>{compact(lookup.avg_likes)} · {compact(lookup.avg_comments)}</dd></div>
                  <div><dt>Posts / week · Reels</dt><dd>{lookup.posts_per_week} · {Math.round(lookup.reel_share * 100)}%</dd></div>
                </dl>
                {lookup.bio && <p className="muted small" style={{ margin: "14px 0 0", whiteSpace: "pre-line" }}>{lookup.bio}</p>}
              </div>
            )}
          </Card>
        </Section>
        <Section id="review" title={toReviewN ? `To review <b>${toReviewN.toLocaleString("en-IN")}</b>` : "To review"} sub={toReviewN ? "Newest creators without a quality score. Open one to check the profile and score it." : null}>
          {toReview.length ? <Card><ol className="tr-queue">{toReview.map((c) => (
            <li key={c.id}><a href={`/team/creators/${c.id}`}>
              <span className="tr-person"><Avatar name={c.name || c.handle} size={32} /><span className="tr-queue__t"><b>{c.name || c.handle}</b><span className="hint">@{c.handle}{c.city ? ` · ${c.city}` : ""}{c.followers != null ? ` · ${compact(c.followers)} followers` : " · followers not known"}</span></span></span>
              <span className="tr-queue__age">Review →</span>
            </a></li>))}</ol></Card>
            : <Card><p className="small" style={{ margin: 0 }}><b>Every creator has a quality score.</b> New sign-ups and imports land here.</p></Card>}
        </Section>
      </Grid>

      <Section id="add" title="Add creators" sub="One by hand, or a whole sheet at once. Existing handles are updated, never duplicated.">
        <Grid cols={2}>
          <Card><form action={addCreator}>
            <h3 className="tr-cardh">Add a creator</h3>
            <div className="form-grid">
              <div className="fld"><label htmlFor="f-team-creators-handle-10">Instagram handle</label><input id="f-team-creators-handle-10" name="handle" required placeholder="@handle" /></div>
              <div className="fld"><label htmlFor="f-team-creators-name-11">Name</label><input id="f-team-creators-name-11" name="name" /></div>
              <div className="fld full"><label>Talent</label><div className="chips">{SKILLS.slice(0, 16).map((s) => <label key={s} className="chip"><input type="checkbox" name="skills" value={s} /><span>{s}</span></label>)}</div></div>
              <div className="fld"><label htmlFor="f-team-creators-niche-12">Niche</label><select id="f-team-creators-niche-12" name="niche"><option value="">—</option>{NICHES.map((n) => <option key={n}>{n}</option>)}</select></div>
              <div className="fld"><label htmlFor="f-team-creators-city-13">City</label><input id="f-team-creators-city-13" name="city" list="cities" /></div>
              <div className="fld"><label htmlFor="f-team-creators-language-14">Languages</label><input id="f-team-creators-language-14" name="language" placeholder="Hindi, English" /></div>
              <div className="fld"><label htmlFor="f-team-creators-gender-15">Gender</label><select id="f-team-creators-gender-15" name="gender"><option value="">—</option><option>Female</option><option>Male</option><option>Other</option></select></div>
              <div className="fld"><label htmlFor="f-team-creators-followers-16">Followers</label><input id="f-team-creators-followers-16" name="followers" placeholder="e.g. 85K or 1.2L" /></div>
              <div className="fld"><label htmlFor="f-team-creators-rate-reel-17">Reel rate (₹)</label><input id="f-team-creators-rate-reel-17" name="rate_reel" placeholder="e.g. 25000" /></div>
              <div className="fld"><label htmlFor="f-team-creators-phone-18">Phone / WhatsApp</label><input id="f-team-creators-phone-18" name="phone" /></div>
              <div className="fld"><label htmlFor="f-team-creators-email-19">Email</label><input id="f-team-creators-email-19" name="email" type="email" /></div>
              <div className="fld full"><label htmlFor="f-team-creators-notes-20">Notes</label><input id="f-team-creators-notes-20" name="notes" /></div>
            </div>
            <button className="btn plum" style={{ marginTop: 16 }}>Add creator</button>
          </form></Card>
          <Card><form action={importSheet}>
            <h3 className="tr-cardh">Import a sheet</h3>
            <p className="hint" style={{ marginTop: 0 }}>Paste from Excel or Google Sheets, or upload a CSV. The first row must be headers. We read: <b>handle</b> (or username / instagram link), name, niche, city, state, language, gender, followers, avg views, engagement rate, email, phone, reel rate, story rate, post rate, tags, notes. Existing handles are updated, never duplicated.</p>
            <div className="fld"><label htmlFor="f-team-creators-file-21">Upload CSV <span className="opt">— optional</span></label><input id="f-team-creators-file-21" type="file" name="file" accept=".csv,.tsv,.txt" /></div>
            <div className="fld" style={{ marginTop: 12 }}><label htmlFor="f-team-creators-csv-22">Or paste rows</label><textarea id="f-team-creators-csv-22" name="csv" rows={9} placeholder={"handle\tname\tniche\tcity\tfollowers\treel rate\n@priya.dances\tPriya\tDance\tDelhi\t82K\t25000"} /></div>
            <button className="btn plum" style={{ marginTop: 16 }}>Import</button>
          </form></Card>
        </Grid>
      </Section>
    </TeamShell>
  );
}
