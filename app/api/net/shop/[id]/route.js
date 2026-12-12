// Shopify "Order creation" webhook for one campaign. Verified with the campaign's signing secret.
import { handleOrder } from "@/lib/net/shopify";
import { logError } from "@/lib/net/security";

export const dynamic = "force-dynamic";

export async function POST(req, { params }) {
  const raw = await req.text();
  if (raw.length > 1_000_000) return new Response("too large", { status: 413 });
  try {
    const r = await handleOrder(String(params.id || "").slice(0, 60), raw, req.headers.get("x-shopify-hmac-sha256"));
    return new Response(r.note, { status: r.status });
  } catch (e) {
    await logError("shopify/webhook", e, { campaign: params.id });
    return new Response("error", { status: 500 });
  }
}
