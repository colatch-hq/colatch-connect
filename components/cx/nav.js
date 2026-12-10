// Menus for each signed-in role, in the v29 shape: a few top-level entries, then collapsible groups.
// Every entry is a page that exists in the app today. `key` matches the `active` value pages pass to the shell.
// Items: { key, href, label, icon } · groups: { group, items: [...] }.

export const TEAM_NAV = [
  { key: "home", href: "/team", label: "Dashboard", icon: "home" },
  { key: "disputes", href: "/team/disputes", label: "Issues", icon: "issues", count: "issues" },
  { group: "Marketplace", items: [
    { key: "finder", href: "/team/creators", label: "Creators", icon: "creators", count: "creators" },
    { key: "brands", href: "/team/brands", label: "Brands", icon: "brands" },
    { key: "campaigns", href: "/team/campaigns", label: "Campaigns", icon: "campaigns", count: "campaigns" },
    { key: "crm", href: "/team/crm", label: "Deals", icon: "deals", count: "deals" },
  ] },
  { group: "Trust and growth", items: [
    { key: "reports", href: "/team/reports", label: "Off-platform reports", icon: "shield", count: "reports" },
    { key: "referrals", href: "/team/referrals", label: "Affiliate program", icon: "graph" },
    { key: "celeb", href: "/", label: "Celebrity match", icon: "star" },
  ] },
  { group: "Money and insight", items: [
    { key: "finance", href: "/team/finance", label: "Money", icon: "money" },
    { key: "insights", href: "/team/insights", label: "Insights", icon: "reports" },
    { key: "cpv", href: "/team/cpv", label: "CPV calculator", icon: "calc" },
  ] },
  { group: "Admin", items: [
    { key: "members", href: "/team/members", label: "Team members", icon: "people" },
    { key: "notifications", href: "/team/notifications", label: "Notifications", icon: "bell" },
    { key: "audit", href: "/team/audit", label: "Audit log", icon: "audit" },
    { key: "system", href: "/team/system", label: "System health", icon: "pulse" },
    { key: "integrations", href: "/team/integrations", label: "Integrations", icon: "plug" },
    { key: "settings", href: "/team/settings", label: "My settings", icon: "gear" },
  ] },
];
// Phone tab bar: four destinations + More (opens the full menu).
export const TEAM_TABS = ["home", "campaigns", "crm", "finance"];

export const BRAND_NAV = [
  { key: "home", href: "/brand", label: "Home", icon: "home" },
  { group: "Plan and find", items: [
    { key: "brief", href: "/brief", label: "Post a brief", icon: "brief" },
    { key: "ideas", href: "/pitches", label: "Creator ideas", icon: "spark" },
  ] },
  { group: "Run", items: [
    { key: "campaigns", href: "/brand?view=campaigns", label: "Campaigns", icon: "campaigns", count: "campaigns" },
  ] },
  { group: "Money and results", items: [
    { key: "money", href: "/brand?view=money", label: "Money", icon: "money" },
  ] },
  { key: "settings", href: "/brand/settings", label: "Account", icon: "bill" },
];
export const BRAND_TABS = ["home", "campaigns", "brief", "money"];

export const CREATOR_NAV = [
  { key: "home", href: "/creator", label: "Home", icon: "home" },
  { group: "Work", items: [
    { key: "briefs", href: "/creator?view=foryou", label: "Opportunities", icon: "campaigns", count: "briefs" },
    { key: "deals", href: "/creator/applications", label: "Offers & deals", icon: "deals", count: "deals" },
    { key: "pitch", href: "/creator/pitch", label: "Pitch an idea", icon: "spark" },
  ] },
  { group: "Money", items: [
    { key: "earnings", href: "/creator/earnings", label: "Earnings", icon: "money" },
  ] },
  { group: "You", items: [
    { key: "profile", href: "/creator/profile", label: "Profile", icon: "passport" },
    { key: "score", href: "/creator/score", label: "Colatch Score", icon: "score" },
    { key: "settings", href: "/creator/settings", label: "Settings", icon: "gear" },
  ] },
  { key: "help", href: "/faq", label: "Help", icon: "help" },
];
export const CREATOR_TABS = ["home", "briefs", "deals", "earnings"];

export const NAV = { team: TEAM_NAV, brand: BRAND_NAV, creator: CREATOR_NAV };
export const TABS = { team: TEAM_TABS, brand: BRAND_TABS, creator: CREATOR_TABS };

/** Flat list of every item, for lookups. */
export const flat = (nav) => nav.flatMap((n) => (n.group ? n.items : [n]));
