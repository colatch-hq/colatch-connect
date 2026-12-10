import { notFound } from "next/navigation";
import TeamShell from "../../../_ui/TeamShell";
import { requireTeam } from "../../_guard";
import NotLive, { pageFor } from "@/components/cx/NotLive";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }) {
  return { title: pageFor("team", params.key)?.title || "Colatch Connect", robots: { index: false } };
}

export default async function Page({ params }) {
  if (!pageFor("team", params.key)) notFound();
  const me = await requireTeam();
  return <TeamShell active={params.key} email={me.email} role={me.role}><NotLive role="team" slug={params.key} /></TeamShell>;
}
