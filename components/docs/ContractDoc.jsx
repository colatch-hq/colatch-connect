// A contract and its signing record, as a printable page.
import { PARTIES, PARTY_LABEL } from "@/lib/net/contracts";
import { dayTime } from "@/components/team/labels";

export default function ContractDoc({ k, sigs, showTrail = false }) {
  return (
    <article className="doc-page" aria-label="Contract">
      <header className="doc-head">
        <div><div className="doc-mark">COLATCH</div><h1>Creator collaboration agreement</h1></div>
        <dl className="doc-meta"><dt>Version</dt><dd>{k.version}</dd><dt>Status</dt><dd>{k.status === "signed" ? "Signed by all" : k.status === "void" ? "Replaced" : "Out for signing"}</dd><dt>Issued</dt><dd>{dayTime(k.created_at)}</dd></dl>
      </header>
      <div className="doc-body">{k.body}</div>
      <section className="doc-sigs" aria-label="Signatures">
        {PARTIES.map((p) => { const s = sigs[p]; return (
          <div key={p} className="doc-sig"><h2>{PARTY_LABEL[p]}</h2>
            {s?.signed_at ? <><b>{s.name}</b><div>{s.email}</div><div>{dayTime(s.signed_at)}</div>{showTrail && <div style={{ color: "#6A6675", fontSize: 12, marginTop: 4 }}>IP {s.ip || "—"} · {String(s.user_agent || "").slice(0, 80)}</div>}</> : <div style={{ color: "#6A6675" }}>Not signed yet</div>}
          </div>); })}
      </section>
      <footer className="doc-foot">Signed electronically on Colatch Connect. Text fingerprint (SHA-256): <code style={{ wordBreak: "break-all" }}>{k.body_hash}</code>. Any change to the text changes this fingerprint.</footer>
    </article>
  );
}
