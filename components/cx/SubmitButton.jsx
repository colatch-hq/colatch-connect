"use client";
// A submit button that shows it is working and can't be pressed twice while the server is busy.
import { useFormStatus } from "react-dom";
export default function SubmitButton({ children, busy = "Working…", note, className = "btn", disabled, ...rest }) {
  const { pending } = useFormStatus();
  return <>
    <button {...rest} className={className} disabled={disabled || pending} aria-busy={pending || undefined}>{pending ? <><span className="cx-spin" aria-hidden="true" />{busy}</> : children}</button>
    {note && pending && <p className="hint" role="status" style={{ margin: "10px 0 0" }}>{note}</p>}
  </>;
}
