// A creator's own private page: where they are, and the one thing we need from them next.
import { notFound, redirect } from "next/navigation";
import PublicShell from "../../../_ui/PublicShell";
import Flash, { flashUrl } from "../../../_ui/flash";
import { PageHeader, Card } from "@/components/ui";
import { MassStyle } from "@/components/mass/parts";
import { creatorByToken, sendDraft, sendLive, leave, MassError, CREATOR_STATUS } from "@/lib/net/mass";
import { setNetwork, NETWORK_TEXT } from "@/lib/net/network";
import { logError } from "@/lib/net/security";
import { safeUrl } from "@/lib/net/guard";

export async function generateMetadata({ params }) {
  if (!(await creatorByToken(params.token))) notFound();
  return { title: "Your campaign status", robots: { index: false, follow: false }, referrer: "no-referrer" };
}

async function send(fd) {
  "use server";
  const token = String(fd.get("t") ?? "");
  const here = `/mc/me/${encodeURIComponent(token)}`;
  const live = fd.get("what") === "live";
  try { await (live ? sendLive : sendDraft)(token, fd.get("url")); }
  catch (e) {
    if (!(e instanceof MassError)) await logError("mass.creator", e);
    redirect(flashUrl(here, "err", e instanceof MassError ? e.message : "Something went wrong and nothing was saved. Try again."));
  }
  redirect(flashUrl(here, "ok", live ? "Live link sent. We'll check it." : "Draft sent. We'll review it."));
}

async function leaveNow(fd) {
  "use server";
  const token = String(fd.get("t") ?? "");
  const here = `/mc/me/${encodeURIComponent(token)}`;
  try { await leave(token); }
  catch (e) { if (!(e instanceof MassError)) await logError("mass.leave", e); redirect(flashUrl(here, "err", e instanceof MassError ? e.message : "Something went wrong. Try again.")); }
  redirect(flashUrl(here, "ok", "You have left the campaign. We won't send you any more reminders."));
}

async function network(fd) {
  "use server";
  const token = String(fd.get("t") ?? "");
  const here = `/mc/me/${encodeURIComponent(token)}`;
  const m = await creatorByToken(token);
  if (!m) redirect(here);
  const join = fd.get("join") === "1";
  if (join && fd.get("agree") !== "yes") redirect(flashUrl(here, "err", "Tick the box if you want to join."));
  try { await setNetwork(m, join); }
  catch (e) { await logError("mass.network", e); redirect(flashUrl(here, "err", "Something went wrong and nothing was changed. Try again.")); }
  redirect(flashUrl(here, "ok", join ? "You're in the Colatch creator network. We'll contact you about future paid work." : "You've left the network. This campaign is not affected."));
}

export default async function Page({ params, searchParams }) {
  const m = await creatorByToken(params.token);
  if (!m) notFound();
  const over = ["rejected", "dropped"].includes(m.stage);
  const steps = [
    ["Registered", true],
    ["Profile approved", m.client === "approved"],
    ...(Number(m.needs_policy) ? [[m.step_name && !Number(m.step_gate) ? m.step_name : "Next step with the Colatch team", m.policy === "issued"]] : []),
    ...(Number(m.needs_draft) ? [["Draft approved", m.draft === "approved" && (!Number(m.needs_insurer) || !!m.insurer_at)]] : []),
    ["Posted and checked", !!m.live_ok_at],
    ["Paid", !!m.paid_at],
  ];
  const now = steps.findIndex(([, d]) => !d);
  const ask = m.campaign_status !== "closed" && m.stage === "draft" ? "draft" : m.campaign_status !== "closed" && m.stage === "post" ? "live" : null;
  return (
    <PublicShell path="/mc/me" narrow hero={<PageHeader variant="hero" title={m.title} sub={`Hi ${m.name}. ${CREATOR_STATUS[m.stage]} Your ID is ${m.ref}.`} />}>
      <MassStyle />
      <Flash sp={searchParams} />
      {ask && <Card tone="gold">
        <h2 style={{ marginTop: 0 }}>{ask === "draft" ? "Send your draft" : "Send your live link"}</h2>
        {m.draft_note && <div className="note"><b>Please change:</b> {m.draft_note}</div>}
        <form action={send} className="mc-form" style={{ marginTop: 14 }}>
          <input type="hidden" name="t" value={params.token} /><input type="hidden" name="what" value={ask} />
          <div className="fld"><label htmlFor="mc-url">{ask === "draft" ? "Link to your draft" : "Link to your post"}</label>
            <input id="mc-url" name="url" type="url" inputMode="url" required maxLength={300} placeholder="https://" />
            <p className="hint">{ask === "draft" ? "A Google Drive or similar link that anyone with the link can open." : "Keep the paid partnership or #ad label on the post."}</p></div>
          <button className="btn-foil">Send</button>
        </form>
      </Card>}
      {!over && <Card><h2 style={{ marginTop: 0 }}>Your progress</h2>
        <ol className="mc-steps">{steps.map(([l, d], i) => <li key={l} className={d ? "done" : i === now ? "now" : ""} aria-current={i === now ? "step" : undefined}><span>{l}{d ? <span className="ui-sr"> (done)</span> : i === now ? <span className="hint"> · now</span> : null}</span></li>)}</ol>
      </Card>}
      {m.live_url && safeUrl(m.live_url) && <p><a className="link" href={safeUrl(m.live_url)} target="_blank" rel="noopener noreferrer nofollow">Open your live post</a></p>}
      {m.brief && !over && <Card><h2 style={{ marginTop: 0 }}>Campaign brief</h2><p className="mc-pre">{m.brief}</p></Card>}
      <Card><h2 style={{ marginTop: 0 }}>Colatch creator network</h2>
        <form action={network} className="mc-form"><input type="hidden" name="t" value={params.token} /><input type="hidden" name="join" value={m.network_at ? "0" : "1"} />
          {m.network_at ? <><p style={{ margin: 0 }}><b>You're in.</b> Colatch can contact you about future paid work and show your public profile to brands.</p><button className="btn">Leave the network</button></>
            : <><label className="mc-check"><input type="checkbox" name="agree" value="yes" required /> <span>{NETWORK_TEXT}</span></label><button className="btn">Join the network</button></>}
        </form></Card>
      {!over && !["completed", "paid"].includes(m.stage) && <details><summary>Leave this campaign</summary>
        <form action={leaveNow} className="mc-form" style={{ marginTop: 12 }}><input type="hidden" name="t" value={params.token} /><p style={{ margin: 0 }}>You won't be able to rejoin by yourself.</p><button className="btn">Yes, leave the campaign</button></form></details>}
      <p className="hint">This page is private. Don't share the link. For questions, or to have your details deleted, write to marketing@colatch.com with your ID.</p>
    </PublicShell>
  );
}
