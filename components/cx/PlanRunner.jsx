"use client";
// Runs the Discovery plan one brief at a time while this page stays open, with live progress and a Stop button.
import { useRef, useState } from "react";

export default function PlanRunner({ initial, disabled }) {
  const [st, setSt] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState([]);
  const stop = useRef(false);
  const pct = st.total ? Math.round((st.done / st.total) * 100) : 0;

  async function go() {
    stop.current = false;
    setBusy(true);
    for (;;) {
      if (stop.current) { setLog((l) => [{ t: "Stopped. Press Run the plan to carry on.", ok: false }, ...l]); break; }
      setLog((l) => [{ t: "Running the next brief… (about a minute)", ok: true, live: true }, ...l.filter((x) => !x.live)]);
      let j;
      try {
        const r = await fetch("/api/net/discovery/plan", { method: "POST", headers: { "content-type": "application/json" } });
        j = await r.json();
      } catch { j = { state: "stopped", message: "Lost the connection. Check the internet and press Run again." }; }
      if (j.status) setSt(j.status);
      setLog((l) => [{ t: j.brief ? `${j.brief} → ${j.message}` : j.message, ok: j.state === "ran" && !/^Failed/.test(j.message) }, ...l.filter((x) => !x.live)].slice(0, 30));
      if (j.state !== "ran") break;
    }
    setBusy(false);
  }

  return (
    <div className="stack">
      <div className="spread" style={{ gap: 10, flexWrap: "wrap" }}>
        <div style={{ minWidth: 0 }}>
          <b>{st.done} of {st.total} briefs run</b> · <span className="hint">{st.added} creators added to the review queue{st.failed ? ` · ${st.failed} failed` : ""}</span>
          <div style={{ height: 8, background: "var(--cx-line, #eee)", borderRadius: 6, overflow: "hidden", marginTop: 6 }} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Plan progress">
            <div style={{ width: `${pct}%`, height: "100%", background: "linear-gradient(90deg,#2E2466,#C58B2E)", transition: "width .4s" }} />
          </div>
        </div>
        {busy ? <button type="button" className="btn sm" onClick={() => { stop.current = true; }}>Stop after this brief</button>
          : <button type="button" className="btn plum" disabled={disabled || st.queued === 0} onClick={go}>{st.done ? "Carry on with the plan" : "Run the plan"}</button>}
      </div>
      {busy && <p className="hint" style={{ margin: 0 }}>Keep this page open. It runs one brief at a time and stops by itself at today's limit.</p>}
      {log.length > 0 && <ol className="hint" style={{ margin: 0, paddingLeft: 18, maxHeight: 220, overflow: "auto" }} aria-live="polite">
        {log.map((x, i) => <li key={i} style={{ color: x.ok ? undefined : "var(--cx-bad, #a33)" }}>{x.t}</li>)}
      </ol>}
    </div>
  );
}
