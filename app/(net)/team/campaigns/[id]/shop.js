"use server";
// Campaign › Shopify sales tracking: save or remove the store's webhook signing secret.
import { redirect } from "next/navigation";
import { requireTeam } from "../../_guard";
import { flashUrl } from "../../../_ui/flash";
import { saveShopSecret, clearShop } from "@/lib/net/shopify";
import { audit } from "@/lib/net/security";

export async function shopAction(fd) {
  const id = String(fd.get("id") ?? "");
  const back = `/team/campaigns/${encodeURIComponent(id)}`;
  const me = await requireTeam("shortlist", back);
  let msg = "", err = "";
  try {
    if (fd.get("action") === "clear") { await clearShop(id); msg = "Shopify tracking removed."; }
    else { await saveShopSecret(id, String(fd.get("secret") || ""), String(fd.get("domain") || "")); msg = "Shopify connected. Orders with a creator's code now count on their deal."; }
    await audit({ kind: "team", id: me.email }, "campaign.shopify", "campaign", id, { action: String(fd.get("action") || "save") });
  } catch (e) { err = e instanceof Error ? e.message : "Couldn't save."; }
  redirect((err ? flashUrl(back, "err", err) : flashUrl(back, "ok", msg)) + "#shop");
}
