// Deal page panels: contract and signatures, GST invoice and payment request, partnership-ads access, post tracking.
import { Section, Card, Pill } from "@/components/ui";
import { CopyButton } from "@/app/(net)/team/_client";
import { parity } from "@/app/(net)/team/deals/[id]/parity";
import { contractFor, contractStatusLine, contractCurrent, PARTIES, PARTY_LABEL } from "@/lib/net/contracts";
import { getProfile, profileGaps, STATES } from "@/lib/net/invoices";
import { razorpayReady, upiLink, openRequest } from "@/lib/net/payments";
import { metricHistory, parsePostUrl, trackingReady } from "@/lib/net/posttrack";
import { formatPaise } from "@/lib/net/dealflow";
import { env } from "@/lib/net/env";
import { dayTime } from "@/components/team/labels";

const ADS_LABEL = { none: "Not asked", requested: "Asked the creator", granted: "Access granted", declined: "Creator declined", ended: "Access ended" };

export async function ContractPanel({ d, origin, canEdit, me }) {
  const k = await contractFor(d.id);
  const current = k ? await contractCurrent(k) : true;
  const hidden = (a) => <><input type="hidden" name="id" value={d.id} /><input type="hidden" name="action" value={a} /></>;
  return (
    <Section id="contract" title="Contract" sub={contractStatusLine(k)}>
      <Card className="dr-panel">
        {k && !current && k.status !== "signed" && <div className="note bad" style={{ marginBottom: 12 }}>The deal terms changed after this contract was issued, so it can't be signed. Issue a new version.</div>}
        {k && !current && k.status === "signed" && <div className="note info" style={{ marginBottom: 12 }}>The signed contract is about the earlier terms. Issue a new version if the change matters.</div>}
        {k ? <div className="stack">
          <ul className="tr-check">{PARTIES.map((p) => { const s = k.sigs[p]; return (
            <li key={p} className={s?.signed_at ? "on" : ""}>
              <span className={`pill ${s?.signed_at ? "good" : ""}`}>{s?.signed_at ? "✓" : "·"}</span>
              <span style={{ minWidth: 0 }}><b>{PARTY_LABEL[p]}</b>{s?.signed_at ? <> · {s.name} · {s.email} · {dayTime(s.signed_at)}</> : p === "colatch" ? " · signs here" : " · waiting"}
                {!s?.signed_at && s?.token && <span className="tr-copy" style={{ marginTop: 6 }}><code className="k">{`${origin}/sign/${s.token}`}</code><CopyButton url={`${origin}/sign/${s.token}`} label="Copy link" /></span>}
              </span>
            </li>); })}</ul>
          <p className="hint" style={{ margin: 0 }}>Fingerprint <code className="k">{String(k.body_hash).slice(0, 16)}…</code> · <a className="link" href={`/team/contracts/${k.id}`}>Read or print the contract and signing record</a></p>
          {canEdit && k.status === "sent" && current && !k.sigs.colatch?.signed_at && <form action={parity} className="row tr-fields">{hidden("countersign")}<input type="hidden" name="contract" value={k.id} />
            <input className="in tr-grow" name="name" required minLength={3} defaultValue={me.name || ""} aria-label="Your full name" placeholder="Your full name" />
            <label className="small row" style={{ gap: 6 }}><input type="checkbox" name="agree" value="yes" required /> I sign for Colatch</label>
            <button className="btn plum sm">Sign for Colatch</button></form>}
        </div> : <p className="hint" style={{ margin: "0 0 10px" }}>A contract made from this deal's terms: deliverable, fee, revisions, go-live, usage rights, ASCI disclosure, no going direct. The creator and brand each sign through their own link.</p>}
        {canEdit && d.stage !== "cancelled" && <form action={parity} style={{ marginTop: 12 }}>{hidden("contract")}<button className={`btn ${k ? "sm" : "plum"}`}>{k ? "Issue a new version" : "Create contract"}</button></form>}
      </Card>
    </Section>
  );
}

export async function InvoicePanel({ d, k, q, origin, canMoney }) {
  const inv = await env.DB.prepare("SELECT * FROM invoices WHERE deal_id=? ORDER BY issued_at DESC LIMIT 3").bind(d.id).all().then((r) => r.results ?? []).catch(() => []);
  const live = inv.find((i) => i.status === "issued");
  const profile = await getProfile();
  const gaps = profileGaps(profile);
  const req = await openRequest(d.id);
  const upi = profile?.upi && q ? upiLink(profile.upi, profile.name, Math.round(q.total * 100), `${d.brand || "Brand"} deal ${String(d.id).slice(0, 8)}`) : null;
  const hidden = (a) => <><input type="hidden" name="id" value={d.id} /><input type="hidden" name="action" value={a} /></>;
  const unpaid = d.pay_status === "unfunded" && d.stage !== "cancelled";
  return (
    <Section id="invoice" title="Invoice and payment" sub={live ? `Tax invoice ${live.number} · ${formatPaise(Number(live.total_paise))}` : "GST tax invoice for Colatch's fee, and the ways the brand can pay."}>
      <Card className="dr-panel">
        <div className="stack">
          {live ? <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
            <Pill tone="done">{live.number}</Pill>
            <a className="btn sm" href={`/invoice/${live.token}`} target="_blank">Open invoice ↗</a>
            <span className="tr-copy"><code className="k">{`${origin}/invoice/${live.token}`}</code><CopyButton url={`${origin}/invoice/${live.token}`} label="Copy brand link" /></span>
          </div> : null}
          {live && q && d.pay_status === "unfunded" && Math.abs(Number(live.total_paise) - Math.round(q.total * 100)) > 100 && <div className="note bad">The deal's price is now {formatPaise(Math.round(q.total * 100))}, but invoice {live.number} says {formatPaise(Number(live.total_paise))}. Cancel it and issue a new one.</div>}
          {req?.provider === "razorpay" && q && Number(req.amount_paise) !== Math.round(q.total * 100) && <div className="note bad">The Razorpay link is for {formatPaise(Number(req.amount_paise))} but the price is now {formatPaise(Math.round(q.total * 100))}. Create the link again; the old one is cancelled first.</div>}
          {inv.filter((i) => i.status === "cancelled").map((i) => <p key={i.id} className="hint" style={{ margin: 0 }}>{i.number} cancelled: {i.cancel_reason}</p>)}
          {!live && canMoney && (gaps.length ? <p className="hint" style={{ margin: 0 }}>To issue GST invoices, add {gaps.join(", ")} in <a className="link" href="/team/admin/invoicing">Admin › Invoicing</a>.</p>
            : !d.fee ? <p className="hint" style={{ margin: 0 }}>Set the creator fee to invoice.</p>
            : <details><summary className="hint">Issue the tax invoice</summary>
              <form action={parity} className="stack" style={{ marginTop: 10 }}>{hidden("invoice")}
                <div className="form-grid">
                  <div className="fld full"><label htmlFor="f-bill-name">Brand legal name</label><input id="f-bill-name" name="bill_name" required defaultValue={k?.bill_name || k?.client_name || d.brand || ""} /></div>
                  <div className="fld"><label htmlFor="f-bill-gstin">Brand GSTIN <span className="opt">— empty if not registered</span></label><input id="f-bill-gstin" name="bill_gstin" maxLength={15} defaultValue={k?.bill_gstin || ""} style={{ textTransform: "uppercase" }} /></div>
                  <div className="fld"><label htmlFor="f-bill-state">State <span className="opt">— taken from the GSTIN if given</span></label><select id="f-bill-state" name="bill_state" defaultValue={k?.bill_state || ""}><option value="">Pick a state</option>{Object.entries(STATES).map(([c, n]) => <option key={c} value={c}>{n} ({c})</option>)}</select></div>
                  <div className="fld full"><label htmlFor="f-bill-address">Billing address</label><textarea id="f-bill-address" name="bill_address" rows={2} required defaultValue={k?.bill_address || ""} /></div>
                </div>
                <div className="row"><button className="btn plum">Issue invoice</button><span className="hint">Numbered CLT/year/0001 in order. It can be cancelled, never edited or deleted.</span></div>
              </form></details>)}
          {live && canMoney && <details><summary className="hint">Cancel this invoice</summary>
            <form action={parity} className="row tr-fields" style={{ marginTop: 8 }}>{hidden("invoice_cancel")}<input type="hidden" name="invoice" value={live.id} /><input className="in tr-grow" name="reason" required minLength={3} placeholder="Reason (wrong GSTIN, fee changed…)" aria-label="Reason" /><button className="btn sm">Cancel invoice</button></form></details>}

          {unpaid && q && <div className="dr-address">
            <div className="lbl">Ask the brand to pay {formatPaise(Math.round(q.total * 100))}</div>
            {upi ? <div className="small" style={{ marginTop: 6 }}>UPI to <b>{profile.upi}</b>: <span className="tr-copy"><code className="k">{upi}</code><CopyButton url={upi} label="Copy UPI link" /></span><div className="hint">Opens any UPI app with the amount filled in. Record the UTR above when it lands.</div></div>
              : <p className="hint" style={{ margin: "4px 0 0" }}>Add Colatch's UPI ID in <a className="link" href="/team/admin/invoicing">Admin › Invoicing</a> for a tap-to-pay UPI link.</p>}
            {req?.provider === "razorpay" && Number(req.amount_paise) === Math.round(q.total * 100) ? <div className="small" style={{ marginTop: 8 }}>Razorpay link: <span className="tr-copy"><code className="k">{req.url}</code><CopyButton url={req.url} label="Copy" /></span></div>
              : canMoney && (razorpayReady() ? <form action={parity} style={{ marginTop: 8 }}>{hidden("paylink")}<button className="btn sm">Create card / UPI payment link</button></form>
                : <p className="hint" style={{ margin: "8px 0 0" }}>Card and netbanking links with automatic recording: <b>not connected</b> (needs a Razorpay account).</p>)}
          </div>}
        </div>
      </Card>
    </Section>
  );
}

export function AdsPanel({ d, canEdit }) {
  const hidden = <><input type="hidden" name="id" value={d.id} /><input type="hidden" name="action" value="ads" /></>;
  return (
    <Section id="ads" title="Partnership ads" sub={`${ADS_LABEL[d.ads_access] || "Not asked"}${d.ads_updated_at ? ` · ${dayTime(d.ads_updated_at)}` : ""}`}>
      <Card className="dr-panel">
        <p className="hint" style={{ margin: "0 0 10px" }}>For the brand to boost the creator's post as an ad (Instagram partnership ads / whitelisting), the creator gives ad access or shares their partnership ad code. Usage rights above say for how long.</p>
        {canEdit ? <form action={parity} className="stack">{hidden}
          <div className="form-grid">
            <div className="fld"><label htmlFor="f-ads-status">Status</label><select id="f-ads-status" name="ads_access" defaultValue={d.ads_access || "none"}>{Object.entries(ADS_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
            <div className="fld"><label htmlFor="f-ads-code">Ad code <span className="opt">— optional</span></label><input id="f-ads-code" name="ads_code" maxLength={200} defaultValue={d.ads_code || ""} /></div>
            <div className="fld full"><label htmlFor="f-ads-note">Note <span className="opt">— which ad account, until when</span></label><input id="f-ads-note" name="ads_note" maxLength={500} defaultValue={d.ads_note || ""} /></div>
          </div>
          <div className="row"><button className="btn sm">Save</button></div>
        </form> : d.ads_code ? <p className="small">Code: <code className="k">{d.ads_code}</code></p> : null}
      </Card>
    </Section>
  );
}

export async function TrackingPanel({ d, canEdit }) {
  const p = parsePostUrl(d.post_url);
  const ready = p ? trackingReady(p.platform) : false;
  const hist = await metricHistory(d.id);
  const n = (x) => (x == null ? "—" : Number(x).toLocaleString("en-IN"));
  return (
    <Card className="dr-panel" style={{ marginBottom: 12 }}>
      <div className="spread" style={{ gap: 8, flexWrap: "wrap" }}>
        <div style={{ minWidth: 0 }}>
          <b className="small">Automatic tracking</b>
          <div className="hint">{d.track_note || (p ? (ready ? "Checked daily for 30 days after going live." : `Not connected for ${p.platform === "youtube" ? "YouTube" : "Instagram"} yet.`) : "Needs the live post link.")}{d.tracked_at ? ` · ${dayTime(d.tracked_at)}` : ""}</div>
        </div>
        <div className="row" style={{ gap: 8 }}>
          {d.disclosure === "ok" && <Pill tone="done">#ad label found</Pill>}
          {d.disclosure === "missing" && <Pill tone="mine">No #ad label</Pill>}
          {canEdit && p && <form action={parity}><input type="hidden" name="id" value={d.id} /><input type="hidden" name="action" value="track" /><button className="btn sm">Check now</button></form>}
        </div>
      </div>
      {hist.length > 0 && <details style={{ marginTop: 8 }}><summary className="hint">{hist.length} checks</summary>
        <ol className="tr-tl">{hist.map((h, i) => <li key={i}><div className="tr-tl__h"><b className="small">{n(h.views)} views · {n(h.likes)} likes · {n(h.comments)} comments</b><span className="hint">{h.source.replace(/_/g, " ")} · {dayTime(h.at)}</span></div></li>)}</ol></details>}
    </Card>
  );
}
