// colatch.ai/ : a static page with no framework script. The markup lives in lib/home/page.js.
import { homeHtml } from "../lib/home/page";

export const dynamic = "force-static";
export const revalidate = 86400;

export function GET() {
  const n = Number(process.env.COLATCH_FEE_PCT); // same rule as feePct() in lib/net/deal.ts
  const pct = process.env.COLATCH_FEE_PCT && Number.isFinite(n) && n >= 0 && n < 60 ? n : 15;
  return new Response(homeHtml({ site: (process.env.SITE_URL || "https://colatch.ai").replace(/\/$/, ""), pct }), { headers: { "content-type": "text/html; charset=utf-8" } });
}
