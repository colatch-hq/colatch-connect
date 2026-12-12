// Shows ?ok= / ?err= messages that Server Actions pass back through redirect().
export function flashUrl(path, key, msg) {
  // Keep any #anchor at the end, after the message (a "?ok=…" after "#" would never reach the page).
  const i = path.indexOf("#");
  const base = i >= 0 ? path.slice(0, i) : path, hash = i >= 0 ? path.slice(i) : "";
  return `${base}${base.includes("?") ? "&" : "?"}${key}=${encodeURIComponent(msg)}${hash}`;
}
export default function Flash({ sp }) {
  if (!sp) return null;
  return (
    <>
      {sp.ok && <div className="note good" role="status">{sp.ok}</div>}
      {sp.err && <div className="note bad" role="alert">{sp.err}</div>}
    </>
  );
}
