// Real pages for keys that used to render NotLive. A key listed here renders from live data; any other key stays NotLive.
import { Inbox, Content, Calendar } from "./comms";
import { MoneyFlow, Invoices, Results } from "./money";
import { AccountHealth, RelationshipGraph, CampaignDNA } from "./intel";

const LIVE = {
  team: { inbox: Inbox, content: Content, "post-monitor": Content, "proof-desk": Content, "money-flow": MoneyFlow, "account-health": AccountHealth, "relationship-graph": RelationshipGraph, "campaign-dna": CampaignDNA },
  brand: { inbox: Inbox, content: Content, "post-monitor": Content, "money-flow": MoneyFlow, invoices: Invoices, results: Results, "campaign-dna": CampaignDNA },
  creator: { inbox: Inbox, calendar: Calendar, "money-flow": MoneyFlow, "cash-flow": MoneyFlow, invoices: Invoices, "earnings-statement": Invoices },
};
// Filters that link to a different key land on the content page's own filter.
const DEFAULT_F = { "post-monitor": "live", "proof-desk": "live" };

export function hasLive(role, key) { return Boolean(LIVE[role]?.[key]); }

/** who: { role, id }; reader: { kind, id } for unread counts. */
export function LivePage({ role, slug, who, reader, searchParams }) {
  const C = LIVE[role]?.[slug];
  const f = typeof searchParams?.f === "string" ? searchParams.f : DEFAULT_F[slug] || "";
  const base = `/${role}/f/${slug}`;
  return <C who={who} reader={reader} base={base} f={f} />;
}
