// Team view of a contract with the full signing record (IP and browser), printable.
import { notFound } from "next/navigation";
import TeamShell from "../../../_ui/TeamShell";
import PrintButton from "../../../receipt/[token]/PrintButton";
import ContractDoc from "@/components/docs/ContractDoc";
import { requireTeam } from "../../_guard";
import { env } from "@/lib/net/env";

export const metadata = { title: "Contract", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function Page({ params }) {
  const me = await requireTeam();
  const k = await env.DB.prepare("SELECT * FROM deal_contracts WHERE id=?").bind(String(params.id || "")).first().catch(() => null);
  if (!k) notFound();
  const sigs = Object.fromEntries(((await env.DB.prepare("SELECT * FROM contract_signatures WHERE contract_id=?").bind(k.id).all()).results ?? []).map((s) => [s.party, s]));
  return (
    <TeamShell active="crm" tabs={false} email={me.email} role={me.role}>
      <div className="doc-wrap" style={{ padding: 0 }}>
        <div className="doc-bar"><a className="btn sm" href={`/team/deals/${k.deal_id}#contract`}>← Back to the deal</a><PrintButton className="btn sm">Print or save as PDF</PrintButton></div>
        <ContractDoc k={k} sigs={sigs} showTrail />
      </div>
    </TeamShell>
  );
}
