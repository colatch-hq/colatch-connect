// Razorpay webhook (event payment_link.paid). Verified with RAZORPAY_WEBHOOK_SECRET.
import { handleRazorpay } from "@/lib/net/payments";
import { logError } from "@/lib/net/security";

export const dynamic = "force-dynamic";

export async function POST(req) {
  const raw = await req.text();
  if (raw.length > 500_000) return new Response("too large", { status: 413 });
  try {
    const r = await handleRazorpay(raw, req.headers.get("x-razorpay-signature"));
    return new Response(r.note, { status: r.status });
  } catch (e) {
    await logError("razorpay/webhook", e);
    return new Response("error", { status: 500 });
  }
}
