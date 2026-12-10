import { notFound } from "next/navigation";
import TeamShell from "../../../_ui/TeamShell";
import { requireTeam } from "../../_guard";
import NotLive, { pageFor } from "@/components/cx/NotLive";
import { LivePage, hasLive } from "@/components/cx/live";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }) {
  return { title: pageFor("team", params.key)?.title || "Colatch Connect", robots: { index: false } };
}

export default async function Page({ params, searchParams }) {
  if (!pageFor("team", params.key)) notFound();
  const me = await requireTeam();
  return <TeamShell active={params.key} email={me.email} role={me.role}>{hasLive("team", params.key)
    ? <LivePage role="team" slug={params.key} who={{ role: "team" }} reader={{ kind: "team", id: me.email }} searchParams={searchParams} />
    : <NotLive role="team" slug={params.key} />}</TeamShell>;
}
