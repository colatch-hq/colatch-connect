"use client";
// Browser bits of the workspace shell. Phone menu: the hamburger, the tab bar's "More" and the scrim open/close the sidebar.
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

/** Light/dark switch, as in the prototype. The choice is kept in this browser only (localStorage). */
export function ThemeButton({ children }) {
  const flip = () => {
    const d = document.documentElement;
    const t = d.getAttribute("data-theme") === "dark" ? "light" : "dark";
    d.setAttribute("data-theme", t);
    try { localStorage.setItem("cx-theme", t); } catch {}
  };
  return <button type="button" className="cx-iconbtn cx-theme" aria-label="Switch light or dark theme" onClick={flip}>{children}</button>;
}

/** ⌘K / Ctrl+K focuses the search box. */
export function SearchKeys() {
  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { const q = document.getElementById("cx-q"); if (q) { e.preventDefault(); q.focus(); } }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  return null;
}
