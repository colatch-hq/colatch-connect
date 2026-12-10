"use client";
// Phone menu for the v29 shell: the hamburger, the tab bar's "More" and the scrim open/close the sidebar.
// Esc closes it, and so does following any link inside it. Desktop never needs this (the rail is always shown).
import { useEffect } from "react";

const shell = () => document.querySelector(".cx-shell");
const setOpen = (open) => {
  const s = shell();
  if (!s) return;
  s.classList.toggle("menu-open", open);
  document.querySelectorAll("[data-cx-menu]").forEach((b) => b.setAttribute("aria-expanded", String(open)));
  if (open) s.querySelector(".cx-rail a, .cx-rail summary")?.focus();
};

export function MenuButton({ className = "cx-iconbtn cx-menubtn", children, label = "Open menu" }) {
  return (
    <button type="button" className={className} aria-label={label} aria-controls="cx-rail" aria-expanded="false" data-cx-menu=""
      onClick={() => setOpen(!shell()?.classList.contains("menu-open"))}>
      {children}
    </button>
  );
}

export function Scrim() {
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    const onClick = (e) => { if (e.target.closest?.(".cx-rail a")) setOpen(false); };
    document.addEventListener("keydown", onKey);
    document.addEventListener("click", onClick);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("click", onClick); };
  }, []);
  return <div className="cx-scrim" aria-hidden="true" onClick={() => setOpen(false)} />;
}
