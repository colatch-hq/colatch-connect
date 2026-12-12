// Instagram Login comes back here with ?code&state (or ?error when the creator said no).
import { finishConnect } from "@/lib/net/igconnect";
import { logError } from "@/lib/net/security";

export const dynamic = "force-dynamic";

const back = (msg, kind) => new Response(null, { status: 302, headers: { Location: `/creator/profile?msg=${encodeURIComponent(msg)}&tone=${kind === "ok" ? "good" : "bad"}#instagram` } });

export async function GET(req) {
  const u = new URL(req.url);
  if (u.searchParams.get("error")) return back("Instagram was not connected. You can try again any time.", "err");
  const code = String(u.searchParams.get("code") || "").replace(/#_$/, "");
  const state = String(u.searchParams.get("state") || "");
  if (!code || !state) return back("Instagram didn't send the details back. Try again.", "err");
  try {
    const r = await finishConnect(state, code);
    return back(`Instagram connected${r.username ? ` (@${r.username})` : ""}. Your followers and audience now come straight from Instagram.`, "ok");
  } catch (e) {
    await logError("ig/callback", e);
    return back(e instanceof Error ? e.message.slice(0, 200) : "Couldn't connect Instagram. Try again.", "err");
  }
}
