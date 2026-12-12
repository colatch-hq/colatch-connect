"use server";
// Deal page actions for contracts, invoices, payment requests, partnership-ads access and post tracking.
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { requireTeam } from "../../_guard";
import { flashUrl } from "../../../_ui/flash";
import { env } from "@/lib/net/env";
import { can, audit, logError } from "@/lib/net/security";
import { issueContract, sign, ContractError } from "@/lib/net/contracts";
import { issueDealInvoice, cancelInvoice, InvoiceError } from "@/lib/net/invoices";
import { createRazorpayLink } from "@/lib/net/payments";
import { trackDeal } from "@/lib/net/posttrack";
import { priceDeal } from "@/lib/net/pricing";

const ADS = ["none", "requested", "granted", "declined", "ended"];

/** Who may do what: contracts/ads/tracking need shortlist; invoices and payment links need finance. */
const NEED = { contract: "shortlist", countersign: "shortlist", ads: "shortlist", track: "shortlist", invoice: "finance", invoice_cancel: "finance", paylink: "finance" };
const ANCHOR = { contract: "#contract", countersign: "#contract", ads: "#ads", track: "#results", invoice: "#invoice", invoice_cancel: "#invoice", paylink: "#invoice" };

export async function parity(fd) {
  const id = String(fd.get("id") ?? "");
  const a = String(fd.get("action") ?? "");
  const base = `/team/deals/${encodeURIComponent(id)}`;
  const anchor = ANCHOR[a] || "";
  const me = await requireTeam("view", base);
  if (!NEED[a] || !can(me.role, NEED[a])) redirect(flashUrl(base, "err", `Your role (${me.role}) can't do that.`) + anchor);
  let msg = "", err = "";
  try {
    const d = await env.DB.prepare("SELECT * FROM creator_deals WHERE id=?").bind(id).first();
    if (!d) throw new ContractError("That deal does not exist.");
    const actor = { kind: "team", id: me.email };
    if (a === "contract") {
      const r = await issueContract(id, me.email);
      await audit(actor, "contract.issue", "deal", id, { version: r.version });
      msg = `Contract version ${r.version} is ready. Send the creator and brand their signing links.`;
    } else if (a === "countersign") {
      const h = headers();
      await sign(String(fd.get("contract") || ""), "colatch", { name: fd.get("name"), email: me.email, agree: fd.get("agree"), ip: h.get("x-forwarded-for")?.split(",")[0]?.trim(), ua: h.get("user-agent") });
      await audit(actor, "contract.sign", "deal", id, { party: "colatch" });
      msg = "Signed for Colatch.";
    } else if (a === "invoice") {
      const r = await issueDealInvoice(id, { name: fd.get("bill_name"), gstin: fd.get("bill_gstin"), address: fd.get("bill_address"), state: fd.get("bill_state") }, me.email);
      await audit(actor, "invoice.issue", "deal", id, { number: r.number });
      msg = `Invoice ${r.number} issued.`;
    } else if (a === "invoice_cancel") {
      await cancelInvoice(String(fd.get("invoice") || ""), String(fd.get("reason") || ""));
      await audit(actor, "invoice.cancel", "deal", id, { invoice: String(fd.get("invoice") || "") });
      msg = "Invoice cancelled. Its number stays used; issue a new one if needed.";
    } else if (a === "paylink") {
      const k = d.campaign_id ? await env.DB.prepare("SELECT * FROM campaigns WHERE id=?").bind(d.campaign_id).first() : null;
      const c = await env.DB.prepare("SELECT gstin FROM creators WHERE id=?").bind(d.creator_id).first();
      const q = await priceDeal(env, d, k || {}, Boolean(c?.gstin));
      if (!q) throw new InvoiceError("Set the creator fee first.");
      await createRazorpayLink(id, Math.round(q.total * 100), { name: k?.client_name, email: k?.client_email }, `${d.brand || "Brand"} × creator collaboration (${d.deliverable || "deal"})`, me.email);
      await audit(actor, "payment.link", "deal", id, { provider: "razorpay" });
      msg = "Payment link created. Razorpay emails it to the brand; the payment records itself when it's paid.";
    } else if (a === "ads") {
      const status = String(fd.get("ads_access") || "none");
      if (!ADS.includes(status)) throw new ContractError("Pick a status.");
      const code = String(fd.get("ads_code") || "").trim().slice(0, 200) || null;
      const note = String(fd.get("ads_note") || "").trim().slice(0, 500) || null;
      await env.DB.prepare("UPDATE creator_deals SET ads_access=?, ads_code=?, ads_note=?, ads_updated_at=now() WHERE id=?").bind(status, code, note, id).run();
      await env.DB.prepare("INSERT INTO deal_events (id, deal_id, actor, kind, note) VALUES (?,?,?,?,?)").bind(crypto.randomUUID(), id, `team:${me.email}`, "note", `Partnership ads: ${status}`).run();
      msg = "Partnership ads access saved.";
    } else if (a === "track") {
      const r = await trackDeal(id);
      if (r.ok) msg = r.note; else err = r.note;
    }
  } catch (e) {
    if (e instanceof ContractError || e instanceof InvoiceError || (e instanceof Error && /^(Not connected|Razorpay|Set the)/.test(e.message))) err = e.message;
    else { await logError("team/deal.parity", e, { action: a, deal: id }); err = "Something went wrong, nothing was changed. Try again."; }
  }
  redirect((err ? flashUrl(base, "err", err) : flashUrl(base, "ok", msg)) + anchor);
}
