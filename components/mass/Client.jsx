"use client";
import { useEffect, useState } from "react";

/** Ticks every box named "ids" that belongs to one form, and shows how many are ticked. */
export function PickAll({ form }) {
  const [n, setN] = useState(0);
  const boxes = () => [...document.querySelectorAll('input[name="ids"]')].filter((b) => b.getAttribute("form") === form);
  const count = () => setN(boxes().filter((b) => b.checked).length);
  useEffect(() => {
    count();
    const on = (e) => { if (e.target?.name === "ids") count(); };
    document.addEventListener("change", on);
    return () => document.removeEventListener("change", on);
  });
  return (
    <span className="mc-pickall">
      <label><input type="checkbox" checked={n > 0 && n === boxesCount(form)} onChange={(e) => { const v = e.target.checked; boxes().forEach((b) => { b.checked = v; }); count(); }} /> Select all on this page</label>
      <b aria-live="polite">{n} selected</b>
    </span>
  );
}
function boxesCount(form) {
  if (typeof document === "undefined") return -1;
  return [...document.querySelectorAll('input[name="ids"]')].filter((b) => b.getAttribute("form") === form).length;
}

/** Copies a link. Falls back to selecting the text when the browser refuses. */
export function CopyLink({ path, label = "Copy link" }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="btn sm" aria-live="polite" onClick={async () => {
      const url = new URL(path, location.origin).toString();
      try { await navigator.clipboard.writeText(url); setDone(true); setTimeout(() => setDone(false), 2000); }
      catch { window.prompt("Copy this link", url); }
    }}>{done ? "Copied" : label}</button>
  );
}
