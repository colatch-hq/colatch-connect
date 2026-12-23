// Menus for the workspace, item for item from the Colatch Connect prototype (claude.ai artifact, v17 light system).
// Each item opens a real page, or a "Not live yet" page (/{role}/f/{key}) for features the app can't run on real data.
// `also` lists the other page keys that light up the item (detail pages, admin sub-pages, older keys).
// hubs.js still holds the full feature registry (FEATURES, PAGES) behind the not-live pages and the Go-live map.
import { TEAM_NAV as TEAM_HUBS, BRAND_NAV as BRAND_HUBS, CREATOR_NAV as CREATOR_HUBS, PAGES, FEATURES } from "./hubs";

export { PAGES, FEATURES };

export const TEAM_NAV = [
  { key: "home", label: "Dashboard", icon: "home", href: "/team" },
  { key: "inbox", label: "Inbox", icon: "inbox", href: "/team/f/inbox" },
  { key: "issues", label: "Issues", icon: "issues", href: "/team/disputes", count: "issues", also: ["disputes", "reports"] },
  { group: "Marketplace", items: [
    { key: "creators", label: "Creators", icon: "creators", href: "/team/creators", count: "creators", also: ["finder", "celebrities", "audience"] },
    { key: "discovery", label: "Discover creators", icon: "discover", href: "/team/discovery" },
    { key: "brands", label: "Brands", icon: "brands", href: "/team/brands", count: "brands" },
    { key: "agencies", label: "Agencies", icon: "agency", href: "/team/f/agencies" },
    { key: "campaigns", label: "Campaigns", icon: "campaigns", href: "/team/campaigns", count: "campaigns", also: ["shortlist-desk"] },
    { key: "mass", label: "Mass campaigns", icon: "mass", href: "/team/mass" },
    { key: "deals", label: "Deals", icon: "deals", href: "/team/crm", count: "deals", also: ["crm", "offers", "agreements"] },
    { key: "content", label: "Content", icon: "content", href: "/team/f/content", also: ["post-monitor", "proof-desk"] },
  ] },
  { group: "Money", items: [
    { key: "money-flow", label: "Money Flow", icon: "flow", href: "/team/f/money-flow" },
    { key: "finance", label: "Payouts", icon: "money", href: "/team/finance", also: ["upfront-funding", "payout-promise", "fair-price"] },
  ] },
  { group: "Intelligence", items: [
    { key: "relationship-graph", label: "Relationship Graph", icon: "graph", href: "/team/f/relationship-graph" },
    { key: "campaign-dna", label: "Campaign DNA", icon: "dna", href: "/team/f/campaign-dna" },
    { key: "account-health", label: "Account health", icon: "health", href: "/team/f/account-health" },
    { key: "insights", label: "Reports", icon: "reports", href: "/team/insights", also: ["cpv"] },
    { key: "admin", label: "Settings", icon: "gear", href: "/team/admin",
      also: ["settings", "members", "notifications", "audit", "system", "integrations", "referrals", "go-live", "api", "data-sources", "problems",
        "discovery-agent", "work-history", "outreach", "representation", "brand-trust"] },
  ] },
];

export const BRAND_NAV = [
  { key: "home", label: "Brand home", icon: "home", href: "/brand", also: ["for-you"] },
  { key: "brief", label: "Create brief", icon: "brief", href: "/brief", also: ["instant-shortlist", "campaign-planner", "packages"] },
  { key: "campaign-dna", label: "Campaign Memory", icon: "dna", href: "/brand/f/campaign-dna" },
  { key: "campaigns", label: "Campaigns", icon: "campaigns", href: "/brand?view=campaigns", also: ["boost", "offers", "agreements", "ambassadors"] },
  { group: "Creators", items: [
    { key: "discover", label: "Discover creators", icon: "discover", href: "/brand/f/discover",
      also: ["ideas", "customer-match", "compare", "celebrities", "audience", "discovery-agent", "work-history", "representation", "outreach"] },
    { key: "shortlist", label: "Approve creators", icon: "creators", href: "/brand?view=campaigns#shortlists", count: "shortlist" },
    { key: "content", label: "Content & drafts", icon: "content", href: "/brand/f/content", also: ["post-monitor"] },
    { key: "inbox", label: "Messages", icon: "inbox", href: "/brand/f/inbox" },
  ] },
  { group: "Money & results", items: [
    { key: "money", label: "Money Flow", icon: "flow", href: "/brand?view=money", also: ["money-flow", "upfront-funding", "fair-price"] },
    { key: "invoices", label: "Invoices", icon: "bill", href: "/brand/f/invoices", also: ["plan-billing"] },
    { key: "results", label: "Results", icon: "reports", href: "/brand/f/results", also: ["sales-tracking", "hook-test", "commission", "listening"] },
  ] },
];

export const CREATOR_NAV = [
  { key: "home", label: "Your move", icon: "home", href: "/creator", also: ["for-you"] },
  { key: "briefs", label: "Opportunities", icon: "campaigns", href: "/creator?view=foryou", also: ["pitch", "packages"] },
  { key: "deals", label: "My deals", icon: "deals", href: "/creator/applications", count: "deals", also: ["offers", "ambassadors", "agreements"] },
  { key: "inbox", label: "Messages", icon: "inbox", href: "/creator/f/inbox" },
  { key: "calendar", label: "Calendar", icon: "cal", href: "/creator/f/calendar" },
  { group: "Business", items: [
    { key: "earnings", label: "Earnings & wallet", icon: "money", href: "/creator/earnings", also: ["cash-flow", "earnings-statement", "commission", "rate-advisor", "payout-promise", "invoices"] },
    { key: "money-flow", label: "Money Flow", icon: "flow", href: "/creator/f/money-flow" },
    { key: "profile", label: "Creator Passport", icon: "passport", href: "/creator/profile",
      also: ["get-verified", "settings", "scam-shield", "brand-trust", "representation", "academy", "mobile-app", "problems", "faq"] },
    { key: "score", label: "Colatch Score", icon: "score", href: "/creator/score" },
  ] },
];

export const NAV = { team: TEAM_NAV, brand: BRAND_NAV, creator: CREATOR_NAV };
const HUBS = { team: TEAM_HUBS, brand: BRAND_HUBS, creator: CREATOR_HUBS };

/** Settings live behind the account card at the foot of the menu, as in the prototype. */
export const SETTINGS = { team: "/team/admin", brand: "/brand/settings", creator: "/creator/settings" };

/** Flat list of every menu item. */
export const flat = (nav) => nav.flatMap((n) => (n.group ? n.items : [n]));

/** Phone tab bar: the first four menu items, then More (opens the full menu). Labels are the first word, as in the prototype. */
// Phone tab bar: the four destinations used most. The team gets Campaigns there (the agency's core work);
// Issues stays in the menu and surfaces on the dashboard's "Needs the team today" list.
const TAB_KEYS = { team: ["home", "campaigns", "creators", "inbox"] };
export const tabsFor = (role) => {
  const all = flat(NAV[role] || []);
  const keys = TAB_KEYS[role];
  return keys ? keys.map((k) => all.find((i) => i.key === k)).filter(Boolean) : all.slice(0, 4);
};

/** The menu item a page key belongs to (its own key or one of its `also` keys). */
export function itemFor(role, key) {
  return flat(NAV[role] || []).find((i) => i.key === key || i.also?.includes(key)) || null;
}

/** The feature group (from the registry) a not-live page belongs to, for its "Live today" links. */
export function hubFor(role, key) {
  for (const hub of flat(HUBS[role] || [])) {
    if (hub.key === key || hub.hidden?.includes(key) || hub.tabs.some((t) => t.key === key)) return hub;
  }
  return null;
}

/** Breadcrumb label for a page key: the menu item's label, or the feature's own name for a page under it. */
export function labelFor(role, key) {
  const item = itemFor(role, key);
  if (item && item.key === key) return item.label;
  const tab = hubFor(role, key)?.tabs.find((t) => t.key === key);
  return tab?.label || item?.label || null;
}
