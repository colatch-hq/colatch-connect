// Public signing page for the creator or the brand. The link is the key; one link per party per contract version.
import { notFound, redirect } from "next/navigation";
import { headers } from "next/headers";
import PublicShell from "../../_ui/PublicShell";
import Flash, { flashUrl } from "../../_ui/flash";
import PrintButton from "../../receipt/[token]/PrintButton";
import ContractDoc from "@/components/docs/ContractDoc";
import { env } from "@/lib/net/env";
import { bySignToken, sign, contractCurrent, ContractError, PARTY_LABEL } from "@/lib/net/contracts";
import { loginBlocked, recordLogin, logError } from "@/lib/net/security";

export const metadata = { title: "Sign the agreement", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

async function doSign(fd) {
  "use server";
  const token = String(fd.get("token") || "");
  const back = `/sign/${encodeURIComponent(token)}`;
  const h = headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (await loginBlocked(`sign:${ip}`, 20)) redirect(flashUrl(back, "err", "Too many attempts from this connection. Try again in 15 minutes."));
  const found = await bySignToken(token);
  if (!found) redirect(flashUrl(back, "err", "This signing link is not valid."));
  let err = "";
  try {
    await sign(found.contract.id, found.sig.party, { name: fd.get("name"), email: fd.get("email"), agree: fd.get("agree"), ip, ua: h.get("user-agent") }, token);
  } catch (e) {
    await recordLogin(`sign:${ip}`, false);
    if (e instanceof ContractError) err = e.message; else { await logError("sign", e); err = "Something went wrong. Nothing was signed. Try again."; }
  }
  redirect(flashUrl(back, err ? "err" : "ok", err || "Signed. You can print or save a copy below."));
}

export default async function Page({ params, searchParams }) {
  const found = await bySignToken(String(params.token || ""));
  if (!found) notFound();
  const { sig, contract: k } = found;
  const sigs = Object.fromEntries(((await env.DB.prepare("SELECT party, name, email, signed_at FROM contract_signatures WHERE contract_id=?").bind(k.id).all()).results ?? []).map((s) => [s.party, s]));
  const current = await contractCurrent(k);
  const canSign = k.status === "sent" && current && !sig.signed_at;
  return (
    <PublicShell path="/sign" flush>
      <div className="doc-wrap">
        <div className="doc-bar"><span className="hint">You are signing as the <b>{PARTY_LABEL[sig.party].toLowerCase()}</b></span><PrintButton className="btn sm">Print or save as PDF</PrintButton></div>
        <Flash sp={searchParams} />
        {k.status === "void" && <div className="note bad" style={{ marginBottom: 14 }}>This version was replaced. Ask Colatch for the latest signing link.</div>}
        {k.status === "sent" && !current && <div className="note bad" style={{ marginBottom: 14 }}>The deal terms changed after this agreement was issued. Colatch will send a new version.</div>}
        <ContractDoc k={k} sigs={sigs} />
        {canSign && <form action={doSign} className="panel pad" style={{ marginTop: 18 }}>
          <input type="hidden" name="token" value={params.token} />
          <h2 style={{ fontSize: 18, margin: "0 0 10px" }}>Sign as the {PARTY_LABEL[sig.party].toLowerCase()}</h2>
          <div className="form-grid">
            <div className="fld"><label htmlFor="sg-name">Full name</label><input id="sg-name" name="name" required minLength={3} maxLength={120} autoComplete="name" /></div>
            <div className="fld"><label htmlFor="sg-email">Email</label><input id="sg-email" name="email" type="email" required autoComplete="email" /></div>
          </div>
          <label className="row small" style={{ gap: 8, marginTop: 12, alignItems: "flex-start" }}><input type="checkbox" name="agree" value="yes" required style={{ marginTop: 3 }} /> <span>I have read this agreement and I sign it electronically. I agree my typed name is my signature.</span></label>
          <button className="btn-foil" style={{ marginTop: 16 }}>Sign the agreement</button>
          <p className="hint" style={{ margin: "12px 0 0" }}>We record your name, email, the time, your IP address and browser with the agreement's fingerprint.</p>
        </form>}
      </div>
    </PublicShell>
  );
}
