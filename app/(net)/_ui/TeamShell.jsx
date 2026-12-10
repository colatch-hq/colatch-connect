// Shell for every Colatch team page: the v29 workspace shell (light sidebar with grouped menus, top bar,
// phone tab bar) from components/cx. Same props as before, so the 21 team pages need no change.
// Leave `title` out when the page renders its own header as the first child.
import AppShell from "@/components/cx/AppShell";
import { PageHead } from "@/components/cx/parts";
import { locate } from "@/components/cx/nav";
import { env } from "@/lib/net/env";
import { currentTeam } from "@/lib/net/creatorAuth";

const ROLE_NAME = { owner: "Owner", admin: "Admin", shortlist: "Shortlister", finance: "Finance", viewer: "Viewer" };
// Old `active` keys that now live under another menu entry.
const ALIAS = { bell: "notifications" };

/** Menu counts. Read-only and best effort: a failed count just hides its badge. */
async function teamCounts() {
  try {
    const r = await env.DB.prepare(`SELECT
        (SELECT COUNT(*) FROM creators WHERE status <> 'blacklisted') creators,
        (SELECT COUNT(*) FROM campaigns WHERE status IN ('pending','open')) campaigns,
        (SELECT COUNT(*) FROM creator_deals WHERE stage NOT IN ('cancelled','dropped') AND pay_status NOT IN ('paid','refunded')) deals,
        (SELECT COUNT(*) FROM bypass_reports WHERE status='open') reports,
        (SELECT COUNT(DISTINCT COALESCE(NULLIF(LOWER(client_company),''), LOWER(brand))) FROM campaigns) brands`).first();
    const disputes = await env.DB.prepare("SELECT COUNT(*) n FROM disputes WHERE status NOT IN ('resolved','closed','rejected')").first().catch(() => null);
    return { brands: r?.brands, creators: r?.creators, campaigns: r?.campaigns, deals: r?.deals, reports: r?.reports, issues: Number(disputes?.n || 0) + Number(r?.reports || 0) };
  } catch {
    return {};
  }
}

export default async function TeamShell({ active, eyebrow = "Colatch Connect", title, email = "", role = "", name = "", actions = null, crumbs = null, tabs = true, children }) {
  const key = ALIAS[active] || active;
  const counts = await teamCounts();
  const who = name || (await currentTeam().catch(() => null))?.name || "";
  const { hub, tab } = locate("team", key);
  const here = { label: tab?.label || hub?.label };
  const trail = crumbs || (key === "home" ? [{ label: "Dashboard" }] : [{ href: "/team", label: "Dashboard" }, { label: here?.label || "Team" }]);
  return (
    <AppShell role="team" active={key} counts={counts} crumbs={trail} hubTabs={tabs}
      user={{ name: who || email || "Colatch team", sub: ROLE_NAME[role] ? `Colatch team · ${ROLE_NAME[role]}` : "Colatch team" }}
      search={{ action: "/team/creators", label: "Search creators", placeholder: "Search creators, handles, cities…" }}
      bell={{ href: "/team/notifications", label: "Notifications" }}>
      {title != null && <PageHead eyebrow={eyebrow} title={title} actions={actions} />}
      {children}
    </AppShell>
  );
}
