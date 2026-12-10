import { notFound, redirect } from "next/navigation";
import PublicShell from "../../../_ui/PublicShell";
import { currentBrand } from "@/lib/net/creatorAuth";
import NotLive, { pageFor } from "@/components/cx/NotLive";
import { LivePage, hasLive } from "@/components/cx/live";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }) {
  return { title: pageFor("brand", params.key)?.title || "Colatch Connect", robots: { index: false } };
}

export default async function Page({ params, searchParams }) {
  if (!pageFor("brand", params.key)) notFound();
  const me = await currentBrand();
  if (!me) redirect(`/brand/login?next=/brand/f/${params.key}`);
  return (
    <PublicShell mode="client" brandName={me.name || me.email} active={params.key}
      user={{ name: me.company || me.name || me.email, sub: me.name && me.company ? me.name : "Brand account" }}>
      {hasLive("brand", params.key)
        ? <LivePage role="brand" slug={params.key} who={{ role: "brand", id: me.id }} reader={{ kind: "brand", id: String(me.id) }} searchParams={searchParams} />
        : <NotLive role="brand" slug={params.key} />}
    </PublicShell>
  );
}
