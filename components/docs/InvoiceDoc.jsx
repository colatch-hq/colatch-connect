// The tax invoice as a printable page. Shared by the brand's link and the team's list.
import { STATES, amountInWords, parse } from "@/lib/net/invoices";
import { formatPaise } from "@/lib/net/dealflow";
import { shortDate } from "@/lib/net/audience";

const st = (c) => (STATES[c] ? `${STATES[c]} (${c})` : c);

export default function InvoiceDoc({ inv }) {
  const s = parse(inv.supplier) || {};
  const b = parse(inv.buyer) || {};
  const lines = parse(inv.lines) || [];
  const intra = Number(inv.igst_paise) === 0;
  return (
    <article className="doc-page" aria-label={`Tax invoice ${inv.number}`}>
      <header className="doc-head">
        <div>
          <div className="doc-mark">COLATCH</div>
          <h1>Tax invoice</h1>
          {inv.status === "cancelled" && <p style={{ margin: "6px 0 0" }}><span className="doc-stamp void">Cancelled</span> {inv.cancel_reason}</p>}
        </div>
        <dl className="doc-meta">
          <dt>Invoice no.</dt><dd>{inv.number}</dd>
          <dt>Date</dt><dd>{shortDate(inv.issued_at)}</dd>
          <dt>Place of supply</dt><dd>{st(inv.place_of_supply)}</dd>
          <dt>Reverse charge</dt><dd>No</dd>
        </dl>
      </header>
      <section className="doc-parties">
        <div><h2>From</h2><p><b>{s.name}</b>{"\n"}{s.address}{"\n"}GSTIN {s.gstin || "—"}{s.pan ? ` · PAN ${s.pan}` : ""}{"\n"}{st(s.state)}{s.email ? `\n${s.email}` : ""}</p></div>
        <div><h2>Bill to</h2><p><b>{b.name}</b>{"\n"}{b.address}{"\n"}{b.gstin ? `GSTIN ${b.gstin}` : "Unregistered"}{"\n"}{st(b.state)}</p></div>
      </section>
      <div className="doc-tablewrap">
        <table className="doc-table">
          <thead><tr><th>#</th><th>Description</th><th>SAC</th><th className="num">Amount</th></tr></thead>
          <tbody>{lines.map((l, i) => <tr key={i}><td>{i + 1}</td><td>{l.text}{!l.taxable && <div style={{ color: "#6A6675", fontSize: 12 }}>Not taxable by Colatch</div>}</td><td>{l.sac || "—"}</td><td className="num">{formatPaise(l.paise)}</td></tr>)}</tbody>
          <tfoot>
            <tr><td></td><td>Taxable value</td><td></td><td className="num">{formatPaise(Number(inv.taxable_paise))}</td></tr>
            {intra ? <>
              <tr><td></td><td>CGST 9%</td><td></td><td className="num">{formatPaise(Number(inv.cgst_paise))}</td></tr>
              <tr><td></td><td>SGST 9%</td><td></td><td className="num">{formatPaise(Number(inv.sgst_paise))}</td></tr>
            </> : <tr><td></td><td>IGST 18%</td><td></td><td className="num">{formatPaise(Number(inv.igst_paise))}</td></tr>}
            {Number(inv.other_paise) > 0 && <tr><td></td><td>Collected on the creator’s behalf</td><td></td><td className="num">{formatPaise(Number(inv.other_paise))}</td></tr>}
            <tr className="doc-total"><td></td><td>Total payable</td><td></td><td className="num">{formatPaise(Number(inv.total_paise))}</td></tr>
          </tfoot>
        </table>
      </div>
      <p className="doc-words"><b>In words:</b> {amountInWords(Number(inv.total_paise))}</p>
      <footer className="doc-foot">
        {s.bank && <p style={{ margin: "0 0 6px", whiteSpace: "pre-line" }}><b>Pay to:</b> {s.bank}</p>}
        {s.upi && <p style={{ margin: "0 0 6px" }}><b>UPI:</b> {s.upi}</p>}
        <p style={{ margin: 0 }}>Tax on Colatch’s fee only. The creator fee is collected as a pure agent on the creator’s behalf. This is a computer-generated invoice and needs no signature.</p>
      </footer>
    </article>
  );
}
