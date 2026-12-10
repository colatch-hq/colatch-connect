import { notFound, redirect } from "next/navigation";
import PublicShell from "../../../_ui/PublicShell";
import { currentCreator } from "@/lib/net/creatorAuth";
import NotLive, { pageFor } from "@/components/cx/NotLive";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }) {
  return { title: pageFor("creator", params.key)?.title || "Colatch Connect", robots: { index: false } };
}

export default async function Page({ params }) {
  if (!pageFor("creator", params.key)) notFound();
  const me = await currentCreator();
  if (!me) redirect("/creator/login");
  const c = me.creator;
  return (
    <PublicShell creatorName={c.name || c.handle} active={params.key}
      user={{ name: c.name || "@" + c.handle, sub: "@" + c.handle, photo: me.claimPending ? null : c.profile_pic || null }}>
      <NotLive role="creator" slug={params.key} />
    </PublicShell>
  );
}
