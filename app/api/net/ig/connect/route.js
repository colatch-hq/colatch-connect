// Starts "Connect Instagram" for the signed-in creator.
import { currentCreator } from "@/lib/net/creatorAuth";
import { authorizeUrl, igLoginReady } from "@/lib/net/igconnect";

export const dynamic = "force-dynamic";

const back = (msg, kind = "err") => new Response(null, { status: 302, headers: { Location: `/creator/profile?msg=${encodeURIComponent(msg)}&tone=${kind === "ok" ? "good" : "bad"}#instagram` } });

export async function GET() {
  const me = await currentCreator();
  if (!me) return new Response(null, { status: 302, headers: { Location: "/login?next=/creator/profile" } });
  if (!igLoginReady()) return back("Instagram connect is not switched on yet. Colatch is setting it up.");
  return new Response(null, { status: 302, headers: { Location: await authorizeUrl(me.creator.id) } });
}
