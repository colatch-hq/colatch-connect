// All tax invoices, newest first, with a CSV-friendly view for the CA.
import TeamShell from "../../_ui/TeamShell";
import { requireTeam } from "../_guard";
import { PageHead, Card } from "@/components/cx/parts";
import { env } from "@/lib/net/env";
import { formatPaise } from "@/lib/net/dealflow";
import { parse } from "@/lib/net/invoices";
import { shortDate } from "@/lib/net/audience";

export const metadata = { title: "Invoices", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function Page() {
  const me = await requireTeam("finance", "/team/invoices");
  const rows = (await env.DB.prepare("SELECT id, number, token, deal_id, buyer, taxable_paise, cgst_paise, sgst_paise, igst_paise, total_paise, status, issued_at FROM invoices ORDER BY issued_at DESC LIMIT 300").all().catch(() => ({ results: [] }))).results ?? [];
  const live = rows.filter((r) => r.status === "issued");
  const sum = (k) => live.reduce((t, r) => t + Number(r[k] || 0), 0);
  return (
    <TeamShell active="admin" email={me.email} role={me.role}>
      <PageHead eyebrow="Money · Invoices" title="GST tax <b>invoices</b>." sub={`${live.length} issued · taxable ${formatPaise(sum("taxable_paise"))} · GST ${formatPaise(sum("cgst_paise") + sum("sgst_paise") + sum("igst_paise"))}. Issue invoices from each deal page.`} actions={<a className="btn sm" href="/team/admin/invoicing">Invoice details</a>} />
      <Card flush>
        {rows.length ? <div className="doc-tablewrap"><table className="doc-table">
          <thead><tr><th>Number</th><th>Date</th><th>Brand</th><th>GSTIN</th><th className="num">Taxable</th><th className="num">GST</th><th className="num">Total</th><th>Status</th></tr></thead>
          <tbody>{rows.map((r) => { const b = parse(r.buyer) || {}; return (
            <tr key={r.id}><td><a className="link" href={`/invoice/${r.token}`} target="_blank">{r.number}</a></td><td>{shortDate(r.issued_at)}</td><td><a className="link" href={`/team/deals/${r.deal_id}#invoice`}>{b.name}</a></td><td>{b.gstin || "—"}</td>
              <td className="num">{formatPaise(Number(r.taxable_paise))}</td><td className="num">{formatPaise(Number(r.cgst_paise) + Number(r.sgst_paise) + Number(r.igst_paise))}</td><td className="num">{formatPaise(Number(r.total_paise))}</td><td>{r.status === "issued" ? "Issued" : "Cancelled"}</td></tr>); })}</tbody>
        </table></div> : <p className="hint" style={{ padding: 16 }}>No invoices yet. Open a deal and use “Issue the tax invoice”.</p>}
      </Card>
    </TeamShell>
  );
}
