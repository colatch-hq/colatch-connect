// Menus for the v29 workspace, matching the prototype item for item. The data lives in hubs.js
// (menu items are hubs; each hub has tabs that open a real page or a "Not live yet" page).
// `active` values passed by pages are tab keys; locate() finds the menu item (hub) they belong to.
import { TEAM_NAV, BRAND_NAV, CREATOR_NAV, PAGES, FEATURES } from "./hubs";

export { TEAM_NAV, BRAND_NAV, CREATOR_NAV, PAGES, FEATURES };

// Phone tab bar: four hubs + More (opens the full menu).
export const TEAM_TABS = ["home", "campaigns", "deals", "funding"];
export const BRAND_TABS = ["home", "campaigns", "brief", "funding"];
export const CREATOR_TABS = ["home", "briefs", "offers", "earnings"];

export const NAV = { team: TEAM_NAV, brand: BRAND_NAV, creator: CREATOR_NAV };
export const TABS = { team: TEAM_TABS, brand: BRAND_TABS, creator: CREATOR_TABS };

/** Flat list of every menu item (hub), for lookups. */
export const flat = (nav) => nav.flatMap((n) => (n.group ? n.items : [n]));

/** { hub, tab } for a page key: a tab key, a hidden key (admin pages without a tab) or a hub key. */
export function locate(role, key) {
  for (const hub of flat(NAV[role] || [])) {
    const tab = hub.tabs.find((t) => t.key === key);
    if (tab) return { hub, tab };
    if (hub.hidden?.includes(key) || hub.key === key) return { hub, tab: null };
  }
  return { hub: null, tab: null };
}
