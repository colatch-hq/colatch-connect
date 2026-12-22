// Runs the next brief of the Discovery plan for a signed-in owner or admin. The Discover page calls it in a loop.
import { NextResponse } from "next/server";
import { currentTeam } from "@/lib/net/creatorAuth";
import { runNext, planStatus } from "@/lib/net/discoveryPlan";
import { audit, logError } from "@/lib/net/security";

export const dynamic = "force-dynamic";
// One run reads the web and checks each candidate: up to about 2 minutes.
export const maxDuration = 150;

export async function POST(req) {
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== req.headers.get("host")) return NextResponse.json({ state: "stopped", message: "Wrong origin." }, { status: 403 });
  const me = await currentTeam().catch(() => null);
  if (!me) return NextResponse.json({ state: "stopped", message: "Sign in again." }, { status: 401 });
  if (me.role !== "owner" && me.role !== "admin") return NextResponse.json({ state: "stopped", message: "Only owners and admins can run the plan." }, { status: 403 });
  try {
    const r = await runNext(me.id);
    if (r.result) await audit({ kind: "team", id: me.id }, "discovery.plan_run", "discovery_run", r.result.runId, { brief: String(r.brief || "").slice(0, 120), added: r.result.added });
    return NextResponse.json({ ...r, status: await planStatus() });
  } catch (e) {
    await logError("discovery/plan", e);
    return NextResponse.json({ state: "stopped", message: "Something went wrong. Try again." }, { status: 500 });
  }
}
