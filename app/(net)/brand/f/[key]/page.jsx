import { notFound, redirect } from "next/navigation";
import PublicShell from "../../../_ui/PublicShell";
import { currentBrand } from "@/lib/net/creatorAuth";
import NotLive, { pageFor } from "@/components/cx/NotLive";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }) {
  return { title: pageFor("brand", params.key)?.title || "Colatch Connect", robots: { index: false } };
}

export default async function Page({ params }) {
  if (!pageFor("brand", params.key)) notFound();
  const me = await currentBrand();
  if (!me) redirect(`/brand/login?next=/brand/f/${params.key}`);
  return (
    <PublicShell mode="client" brandName={me.name || me.email} active={params.key}
      user={{ name: me.company || me.name || me.email, sub: me.name && me.company ? me.name : "Brand account" }}>
      <NotLive role="brand" slug={params.key} />
    </PublicShell>
  );
}
