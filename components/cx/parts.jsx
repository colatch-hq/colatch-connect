// Page building blocks for the v29 design (server components, no browser code).
// Titles accept the safe <b>/<em> markup from components/ui/rich.
import { rich } from "@/components/ui/rich";
import Icon, { kpiIcon } from "./icons";
import { initials } from "./util";

const cn = (...a) => a.filter(Boolean).join(" ");

/** Page header: an 18px semibold title, a grey sub line and actions. The eyebrow prop is accepted but hidden in this design. */
export function PageHead({ eyebrow, title, sub, actions, level = 1 }) {
  const H = `h${level}`;
  return (
    <div className="cx-ph">
      <div>
        {eyebrow && <p className="cx-eb">{eyebrow}</p>}
        <H className="cx-h1">{rich(title)}</H>
        {sub && <p className="cx-sub">{rich(sub)}</p>}
      </div>
      {actions && <div className="cx-acts">{actions}</div>}
    </div>
  );
}

/** One KPI tile. The first tile on a page is usually `feat` (gold wash). `chip` is the small comparison on the right. */
export function Kpi({ label, value, foot, chip, feat, href, icon, title }) {
  const El = href ? "a" : "div";
  return (
    <El className={cn("cx-kpi", feat && "feat")} href={href} title={title}>
      <div className="cx-ktop"><span className="cx-kic"><Icon name={icon || kpiIcon(label)} /></span>{chip && <span className="cx-kchip">{chip}</span>}</div>
      <div className="cx-v">{value}</div>
      <div className="cx-l">{label}</div>
      {foot && <div className="cx-d">{foot}</div>}
    </El>
  );
}
export function Kpis({ items, label = "At a glance" }) {
  return <section className="cx-kpis" aria-label={label}>{items.slice(0, 4).map((k, i) => <Kpi key={i} {...k} />)}</section>;
}

/** Card with a title row (title + optional right-side extra) and a body. flush: table-style tight padding. */
export function Card({ title, extra, flush, children, className, id, level = 2 }) {
  const H = `h${level}`;
  const hid = id ? `${id}-h` : undefined;
  return (
    <section className={cn("cx-card", className)} id={id} aria-labelledby={hid}>
      {(title || extra) && <div className="cx-hd">{title && <H className="cx-h2" id={hid}>{rich(title)}</H>}{extra}</div>}
      <div className={cn("cx-bd", flush && "flush")}>{children}</div>
    </section>
  );
}

const TONES = { solid: "solid", soft: "soft", out: "out", gold: "gold", done: "done", bad: "bad" };
export function Pill({ tone = "soft", children }) {
  return <span className={cn("cx-pill", TONES[tone] || "soft")}>{children}</span>;
}

/** Avatar: a photo when there is one, otherwise initials on the Colatch gradient. square for brands. */
export function Av({ name, photo, square, size, seed }) {
  const g = GRADS[Math.abs(hash(seed ?? name)) % GRADS.length];
  return <span className={cn("cx-av", square && "b", size)} style={photo ? undefined : { background: g }} aria-hidden="true">{photo ? <img src={photo} alt="" loading="lazy" /> : initials(name)}</span>;
}
const GRADS = ["linear-gradient(145deg,#8A6E96,#E8B84B)", "linear-gradient(200deg,#B4A0BD,#C8962E)", "linear-gradient(200deg,#6A4A78,#E8B84B)", "linear-gradient(200deg,#543661,#F2D163)", "linear-gradient(200deg,#C8962E,#8A6E96)", "linear-gradient(200deg,#6A4A78,#B4A0BD)"];
const hash = (s) => [...String(s || "")].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7);

export function WhoCell({ name, sub, photo, square, verified, seed }) {
  return (
    <div className="cx-who-cell">
      <Av name={name} photo={photo} square={square} seed={seed} />
      <div><b>{name}{verified && <span className="cx-tick" title="Verified">✓</span>}</b>{sub && <small>{sub}</small>}</div>
    </div>
  );
}

/** "Needs you now": a strip of up to 4 grey action tiles. items: [{ title, sub, href }] */
export function Needs({ title = "Needs you now", items, empty }) {
  return (
    <section className="cx-card cx-needs" aria-label={title}>
      <div className="cx-bd">
        <div className="cx-lvh"><b>{title}</b><span className="cx-small cx-muted">{items.length ? `${items.length} ${items.length === 1 ? "thing" : "things"}` : "All clear"}</span></div>
        {items.length ? (
          <div className="cx-ndg">{items.map((n, i) => (
            <a key={i} className="cx-nd" href={n.href}><b>{n.title}</b>{n.sub && <small>{n.sub}</small>}<i aria-hidden="true">›</i></a>
          ))}</div>
        ) : <p className="cx-empty" style={{ padding: 0, margin: 0 }}>{empty || "Nothing is waiting on you right now."}</p>}
      </div>
    </section>
  );
}

/** List row. Pass `href` to make the whole row a link. */
export function Li({ href, children, className }) {
  return href ? <a className={cn("cx-li", className)} href={href}>{children}</a> : <div className={cn("cx-li", className)}>{children}</div>;
}

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** Date chip for "Coming up": day number over the month, in Indian time. */
export function DateBox({ t }) {
  const d = new Date(Number(t) + 5.5 * 36e5);
  return <span className="cx-datebox" aria-hidden="true"><b>{d.getUTCDate()}</b>{MON[d.getUTCMonth()]}</span>;
}

/** Horizontal bars (Campaigns by stage). rows: [{ label, n }] */
export function Bars({ rows, label }) {
  const max = Math.max(1, ...rows.map((r) => Number(r.n) || 0));
  return (
    <div className="cx-bars" role="list" aria-label={label}>
      {rows.map((r) => (
        <div className="cx-bar" role="listitem" key={r.label}>
          <span>{r.label}</span><span className="cx-tr"><i style={{ width: `${((Number(r.n) || 0) / max) * 100}%` }} /></span><span className="cx-bv">{r.value ?? r.n}</span>
        </div>
      ))}
    </div>
  );
}

const niceTop = (max) => { if (max <= 0) return 1; const e = Math.pow(10, Math.floor(Math.log10(max))); const f = max / e; return [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((x) => f <= x) * e; };

/**
 * Column chart in the v29 style: rounded pill columns, the current month dark plum, an optional second stacked
 * series (expected) in pale plum, value labels above, and a dashed average line. data: [{ label, v, v2?, cur? }]
 */
export function ColChart({ data, fmt = String, label = "Bar chart", legend, avg = true, empty }) {
  const W = 600, H = 230, L = 46, T = 26, B = 28, ih = H - T - B, iw = W - L - 8;
  const tot = data.map((d) => (d.v || 0) + (d.v2 || 0));
  const top = niceTop(Math.max(0, ...tot) * 1.08);
  const bw = iw / Math.max(1, data.length);
  const y = (v) => T + ih - ih * (v / top);
  const nz = data.filter((d) => d.v > 0);
  const mean = nz.length ? nz.reduce((s, d) => s + d.v, 0) / nz.length : 0;
  const hasCur = data.some((d) => d.cur);
  if (!tot.some((v) => v > 0)) return <div className="cx-empty"><b>Nothing here yet.</b>{empty || "Figures show here once there are some to chart."}</div>;
  return (
    <div className="cx-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
        {[0, 1, 2, 3, 4].map((t) => { const yy = y((top * t) / 4); return <g key={t}><line x1={L} x2={W} y1={yy} y2={yy} stroke="var(--grid)" /><text x={L - 8} y={yy + 4} textAnchor="end">{fmt((top * t) / 4)}</text></g>; })}
        {data.map((d, i) => {
          const cur = d.cur || (!hasCur && i === data.length - 1);
          const w0 = bw * 0.6, pw = Math.min(w0, 34), px = L + i * bw + bw * 0.2 + (w0 - pw) / 2, r = pw / 2.6;
          const y1 = y(d.v || 0), lab = (d.v || 0) + (d.v2 || 0);
          return (
            <g key={i}>
              <title>{`${d.label}: ${fmt(d.v || 0)}${d.v2 ? ` paid + ${fmt(d.v2)} expected` : ""}`}</title>
              {d.v > 0 && <rect x={px} y={y1} width={pw} height={Math.max(pw / 2, T + ih - y1)} rx={r} fill={cur ? "var(--bar-hi)" : "var(--bar)"} />}
              {d.v2 > 0 && (() => { const y2 = y((d.v || 0) + d.v2); return <rect x={px} y={y2} width={pw} height={y1 - y2 + (d.v > 0 ? pw / 2 : 0)} rx={r} fill="var(--bar-soft)" />; })()}
              {lab > 0 && <text className="vl" x={px + pw / 2} y={y(lab) - 8} textAnchor="middle">{fmt(lab)}</text>}
              <text x={px + pw / 2} y={H - 8} textAnchor="middle" style={cur ? { fill: "var(--ink)", fontWeight: 500 } : undefined}>{d.label}</text>
            </g>
          );
        })}
        {avg && mean > 0 && <g><line x1={L} x2={W} y1={y(mean)} y2={y(mean)} stroke="var(--ink-4)" strokeWidth="1" strokeDasharray="3 4" /><text x={W} y={y(mean) - 6} textAnchor="end" style={{ fill: "var(--ink-3)", fontWeight: 500 }}>avg {fmt(mean)}</text></g>}
      </svg>
      {legend && <div className="cx-legend">{legend.map((l) => <span key={l.label} style={{ "--k": l.color }}>{l.label}</span>)}</div>}
    </div>
  );
}

/** Pill-tab switcher between views of one hub page. tabs: [{ href, label, on }] */
export function HubTabs({ tabs, label }) {
  return <nav className="cx-hubtabs" aria-label={label}>{tabs.map((t) => <a key={t.href} href={t.href} aria-current={t.on ? "page" : undefined}>{t.label}</a>)}</nav>;
}

export function Empty({ title, children, action }) {
  return <div className="cx-empty">{title && <b>{title}</b>}{children}{action && <div style={{ marginTop: 10 }}>{action}</div>}</div>;
}

/** Activity feed row icon (✎ draft, ✓ approved, ₹ money, ↻ changes). */
export function FeedIcon({ kind }) {
  const ch = { draft: "✎", approved: "✓", money: "₹", changes: "↻", live: "●", new: "+", default: "•" }[kind] || "•";
  return <span className="cx-ic" aria-hidden="true">{ch}</span>;
}
