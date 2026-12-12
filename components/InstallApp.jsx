"use client";
// Registers the service worker so phones can install Colatch Connect from the browser ("Add to Home screen").
import { useEffect } from "react";
export default function InstallApp() {
  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    if (location.hostname === "localhost" && !location.search.includes("sw=1")) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
  }, []);
  return null;
}
