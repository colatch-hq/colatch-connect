// A vendor's public registration link. The creator fills it in themselves, so the consent is their own.
import { notFound, redirect } from "next/navigation";
import PublicShell from "../../../_ui/PublicShell";
import Flash, { flashUrl } from "../../../_ui/flash";
import { cookies } from "next/headers";
import { PageHeader, Card, EmptyState } from "@/components/ui";
import { NETWORK_TEXT } from "@/lib/net/network";
import { MassStyle } from "@/components/mass/parts";
import { vendorByJoin, register, MassError, PLATFORMS, CATEGORIES, CONTACT_BY } from "@/lib/net/mass";
import { parse, rulesText } from "@/lib/net/fit";
import { sendSoon } from "@/lib/net/massSend";
import { loginBlocked, recordLogin, logError } from "@/lib/net/security";
import { clientIp } from "../../../reset/_lib";

export async function generateMetadata({ params }) {
  const v = await vendorByJoin(params.token);
  if (!v) notFound();
  return { title: `Register: ${v.title}`, robots: { index: false, follow: false } };
}

const FIELDS = ["name", "phone", "email", "platform", "handle", "followers", "category", "city", "state", "language", "contact_by", "audience_place"];
const KEEP = "mc_form";

async function join(fd) {
  "use server";
  const token = String(fd.get("t") ?? "");
  const here = `/mc/join/${encodeURIComponent(token)}`;
  const asked = parse((await vendorByJoin(token))?.questions, []).map((q) => `a_${q.id}`);
  const f = Object.fromEntries([...FIELDS, ...asked].map((k) => [k, String(fd.get(k) ?? "").slice(0, asked.includes(k) ? 200 : 300)]));
  const keep = (msg) => {
    // What they typed survives an error, in this browser only, for 10 minutes.
    cookies().set(KEEP, JSON.stringify(f), { httpOnly: true, secure: true, sameSite: "lax", path: "/mc/join", maxAge: 600 });
    redirect(flashUrl(here, "err", msg));
  };
  const key = `massjoin:${clientIp()}`;
  // Indian mobile networks put many phones behind one address, so the limit is high: it stops scripts, not crowds.
  if (await loginBlocked(key, 400)) keep("Too many registrations from this connection. Wait 15 minutes and try again.");
  await recordLogin(key, false);
  let out;
  try { out = await register(token, { ...f, adult: fd.get("adult"), consent: fd.get("consent"), network: fd.get("network") }); }
  catch (e) {
    if (!(e instanceof MassError)) { await logError("mass.join", e); keep("Something went wrong and nothing was saved. Try again."); }
    keep(e.message);
  }
  cookies().delete({ name: KEEP, path: "/mc/join" });
  sendSoon();
  redirect(flashUrl(`/mc/me/${out.token}`, "ok", "You're registered. Save this page: it is your private link."));
}

export default async function Page({ params, searchParams }) {
  const v = await vendorByJoin(params.token);
  if (!v) notFound();
  const open = v.status === "open" && Number(v.active) === 1;
  let was = {};
  if (searchParams?.err) try { was = JSON.parse(cookies().get(KEEP)?.value || "{}") || {}; } catch { was = {}; }
  const qs = parse(v.questions, []), who = rulesText(parse(v.rules, {}), (p) => PLATFORMS.find(([x]) => x === p)?.[1] || p);
  const input = (k, label, props = {}, hint) => (
    <div className="fld"><label htmlFor={`mc-${k}`}>{label}</label>
      <input id={`mc-${k}`} name={k} defaultValue={was[k] || ""} maxLength={200} aria-describedby={hint ? `mc-${k}-h` : undefined} {...props} />
      {hint && <p className="hint" id={`mc-${k}-h`}>{hint}</p>}</div>
  );
  return (
    <PublicShell path="/mc/join" narrow hero={<PageHeader variant="hero" eyebrow="Creator registration" title={v.title} sub={open ? "It takes about 2 minutes. You get a private link to follow your status." : "Registration is closed right now."} />}>
      <MassStyle />
      <Flash sp={searchParams} />
      {!open ? <EmptyState title="Registration is closed." body="Ask the person who shared this link when it opens again." /> : (<>
        {v.brief && <Card><h2 style={{ marginTop: 0 }}>About the campaign</h2><p className="mc-pre">{v.brief}</p></Card>}
        {who.length > 0 && <Card><h2 style={{ marginTop: 0 }}>Who we're looking for</h2><ul style={{ margin: 0, paddingLeft: 18 }}>{who.map((x) => <li key={x}>{x}</li>)}</ul></Card>}
        <Card>
          <form action={join} className="mc-form">
            <input type="hidden" name="t" value={params.token} />
            {input("name", "Full name", { required: true, autoComplete: "name" })}
            {input("phone", "Mobile number", { required: true, type: "tel", inputMode: "tel", autoComplete: "tel", placeholder: "98765 43210" })}
            {input("email", "Email", { required: true, type: "email", autoComplete: "email" }, "Your status updates come here.")}
            <div className="fld"><label htmlFor="mc-platform">Main platform</label>
              <select id="mc-platform" name="platform" defaultValue={was.platform || "instagram"}>{PLATFORMS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
            {input("handle", "Your handle or profile link", { required: true, placeholder: "@yourname", autoCapitalize: "none" }, "Your profile needs to be public.")}
            {input("followers", "Followers", { required: true, inputMode: "numeric", placeholder: "12500" })}
            <div className="fld"><label htmlFor="mc-category">Main topic</label>
              <select id="mc-category" name="category" required defaultValue={was.category || ""}><option value="" disabled>Choose one</option>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></div>
            {input("city", "City", { required: true, autoComplete: "address-level2" })}
            {input("state", "State", { autoComplete: "address-level1" })}
            {input("language", "Language you post in")}
            {input("audience_place", "Where most of your followers are", { placeholder: "Gujarat, Mumbai" }, "Optional. City or state is enough.")}
            {qs.map((q) => { const k = `a_${q.id}`, lab = `${q.label}${q.required ? "" : " (optional)"}`, opts = q.type === "yesno" ? ["Yes", "No"] : q.options;
              return opts ? <div className="fld" key={k}><label htmlFor={`mc-${k}`}>{lab}</label><select id={`mc-${k}`} name={k} required={!!q.required} defaultValue={was[k] || ""}><option value="">Choose one</option>{opts.map((o) => <option key={o}>{o}</option>)}</select></div>
                : <div key={k}>{input(k, lab, { required: !!q.required, ...(q.type === "number" ? { inputMode: "numeric" } : {}) })}</div>; })}
            <div className="fld"><label htmlFor="mc-contact">Best way to reach you</label>
              <select id="mc-contact" name="contact_by" defaultValue={was.contact_by || "WhatsApp"}>{CONTACT_BY.map((c) => <option key={c}>{c}</option>)}</select></div>
            <div>
              <label className="mc-check"><input type="checkbox" name="adult" required /> <span>I am 18 or older and these details are correct.</span></label>
              <label className="mc-check"><input type="checkbox" name="consent" required /> <span>I agree that Colatch may use these details to run this campaign, contact me about it, and share my public profile, city and follower count with the client for approval. I can ask Colatch to delete my details at marketing@colatch.com.</span></label>
              <label className="mc-check mc-net"><input type="checkbox" name="network" /> <span>{NETWORK_TEXT}</span></label>
            </div>
            <p className="hint" style={{ margin: 0 }}>Never send your PAN, Aadhaar, bank details, health details or passwords through this form.</p>
            <button className="btn-foil">Register</button>
          </form>
        </Card>
      </>)}
    </PublicShell>
  );
}
