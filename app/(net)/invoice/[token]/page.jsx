// Brand's link to a tax invoice. The token is the only key; it can't be guessed or listed.
import { notFound } from "next/navigation";
import PublicShell from "../../_ui/PublicShell";
import PrintButton from "../../receipt/[token]/PrintButton";
import InvoiceDoc from "@/components/docs/InvoiceDoc";
import { env } from "@/lib/net/env";

export const metadata = { title: "Tax invoice", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function Page({ params }) {
  const t = String(params.token || "");
  if (!/^[A-Za-z0-9_-]{16,40}$/.test(t)) notFound();
  const inv = await env.DB.prepare("SELECT * FROM invoices WHERE token=?").bind(t).first().catch(() => null);
  if (!inv) notFound();
  return (
    <PublicShell path="/invoice" flush>
      <div className="doc-wrap">
        <div className="doc-bar"><span className="hint">Tax invoice {inv.number}</span><PrintButton className="btn sm">Print or save as PDF</PrintButton></div>
        <InvoiceDoc inv={inv} />
      </div>
    </PublicShell>
  );
}
