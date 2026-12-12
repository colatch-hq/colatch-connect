// Admin › Invoicing: Colatch's own details printed on every tax invoice. Owners and admins only.
import { redirect } from "next/navigation";
import TeamShell from "../../../_ui/TeamShell";
import Flash, { flashUrl } from "../../../_ui/flash";
import { requireTeam } from "../../_guard";
import { PageHead, Card } from "@/components/cx/parts";
import { getProfile, saveProfile, STATES, SAC_DEFAULT, InvoiceError } from "@/lib/net/invoices";
import { audit, logError } from "@/lib/net/security";

export const metadata = { title: "Invoicing", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

async function save(fd) {
  "use server";
  const me = await requireTeam("team", "/team/admin/invoicing");
  if (me.role !== "owner" && me.role !== "admin") redirect(flashUrl("/team/admin/invoicing", "err", "Only owners and admins can change invoice details."));
  let msg = "Saved. New invoices use these details; issued invoices keep the details they were issued with.", err = "";
  try {
    await saveProfile(Object.fromEntries([...fd.entries()].map(([k, v]) => [k, String(v)])));
    await audit({ kind: "team", id: me.email }, "settings.invoice_profile", "settings", "invoice_profile", {});
  } catch (e) {
    if (e instanceof InvoiceError) err = e.message; else { await logError("admin/invoicing", e); err = "Couldn't save. Try again."; }
  }
  redirect(flashUrl("/team/admin/invoicing", err ? "err" : "ok", err || msg));
}

export default async function Page({ searchParams }) {
  const me = await requireTeam();
  const p = (await getProfile()) || {};
  const boss = me.role === "owner" || me.role === "admin";
  return (
    <TeamShell active="admin" email={me.email} role={me.role}>
      <PageHead eyebrow="Admin · Invoicing" title="Colatch on <b>every invoice</b>." sub="Legal name, GSTIN and address printed on GST tax invoices, plus where brands pay. Your CA should confirm the SAC code and the pure-agent treatment of creator fees before the first real invoice." />
      <div className="cx-narrow">
        <Flash sp={searchParams} />
        <Card title="Invoice details">
          <form action={save} className="stack">
            <fieldset disabled={!boss} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
              <div className="form-grid">
                <div className="fld full"><label htmlFor="iv-name">Legal name</label><input id="iv-name" name="name" required defaultValue={p.name || ""} placeholder="Colatch Media Private Limited" /></div>
                <div className="fld"><label htmlFor="iv-gstin">GSTIN</label><input id="iv-gstin" name="gstin" maxLength={15} defaultValue={p.gstin || ""} style={{ textTransform: "uppercase" }} /></div>
                <div className="fld"><label htmlFor="iv-state">State <span className="opt">— taken from the GSTIN</span></label><select id="iv-state" name="state" defaultValue={p.state || ""}><option value="">Pick a state</option>{Object.entries(STATES).map(([c, n]) => <option key={c} value={c}>{n} ({c})</option>)}</select></div>
                <div className="fld full"><label htmlFor="iv-address">Registered address</label><textarea id="iv-address" name="address" rows={3} required defaultValue={p.address || ""} /></div>
                <div className="fld"><label htmlFor="iv-pan">PAN <span className="opt">— optional</span></label><input id="iv-pan" name="pan" maxLength={10} defaultValue={p.pan || ""} style={{ textTransform: "uppercase" }} /></div>
                <div className="fld"><label htmlFor="iv-sac">SAC code</label><input id="iv-sac" name="sac" maxLength={8} defaultValue={p.sac || SAC_DEFAULT} /></div>
                <div className="fld"><label htmlFor="iv-email">Billing email <span className="opt">— optional</span></label><input id="iv-email" name="email" type="email" defaultValue={p.email || ""} /></div>
                <div className="fld"><label htmlFor="iv-upi">UPI ID for brand payments <span className="opt">— optional</span></label><input id="iv-upi" name="upi" defaultValue={p.upi || ""} placeholder="colatch@icici" /></div>
                <div className="fld full"><label htmlFor="iv-bank">Bank details printed on invoices <span className="opt">— optional</span></label><textarea id="iv-bank" name="bank" rows={2} defaultValue={p.bank || ""} placeholder="Account name, number, IFSC, bank" /></div>
              </div>
            </fieldset>
            {boss ? <button className="btn plum">Save</button> : <p className="hint">Only owners and admins can change these.</p>}
          </form>
        </Card>
        <p className="hint" style={{ marginTop: 14 }}><a className="link" href="/team/invoices">All invoices →</a></p>
      </div>
    </TeamShell>
  );
}
