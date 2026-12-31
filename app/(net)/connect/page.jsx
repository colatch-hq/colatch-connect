// Colatch Connect's front door (the "Colatch Connect" button on colatch.com lands here).
// Signed in: straight to your own workspace. Signed out: pick who you are, then log in or join.
import { redirect } from "next/navigation";
import { currentTeam, currentBrand, currentCreator } from "@/lib/net/creatorAuth";
import Icon from "@/components/cx/icons";

export const dynamic = "force-dynamic";
export const metadata = { title: "Colatch Connect", description: "Briefs, creators, deals and payouts on one desk, for brands, creators and the Colatch team." };

const DOORS = [
  { icon: "brands", title: "I'm a brand", sub: "Post a brief, approve creators, review drafts and see every rupee you've paid.", login: "/brand/login", join: { href: "/brand/join", label: "Create a brand account" } },
  { icon: "creators", title: "I'm a creator", sub: "Find briefs that fit you, track your deals and get paid on time.", login: "/creator/login", join: { href: "/join", label: "Join free" } },
  { icon: "home", title: "Colatch team", sub: "Campaigns, creators, deals and payouts for the whole network.", login: "/team/login" },
];

export default async function ConnectHome() {
  const [team, brand, creator] = await Promise.all([currentTeam().catch(() => null), currentBrand().catch(() => null), currentCreator().catch(() => null)]);
  if (team) redirect("/team");
  if (brand) redirect("/brand");
  if (creator) redirect("/creator");
  return (
    <div className="cx cx-door">
      <main className="cx-door__in" id="main">
        <a className="cx-door__logo" href="/" aria-label="Colatch home">
          <img src="/img/colatch-lockup-nodesc.svg" alt="Colatch" width="120" height="38" /><span>Connect</span>
        </a>
        <h1 className="cx-h1 cx-door__title">Who are you here as?</h1>
        <p className="cx-sub">One place for briefs, creators, deals and payouts. Pick your side to log in.</p>
        <div className="cx-door__grid">
          {DOORS.map((d) => (
            <section className="cx-card cx-door__card" key={d.title}>
              <span className="cx-kic"><Icon name={d.icon} /></span>
              <h2 className="cx-h2">{d.title}</h2>
              <p className="cx-door__sub">{d.sub}</p>
              <div className="cx-door__acts">
                <a className="cx-btn pri" href={d.login}>Log in</a>
                {d.join && <a className="cx-btn" href={d.join.href}>{d.join.label}</a>}
              </div>
            </section>
          ))}
        </div>
        <p className="cx-small cx-muted">Looking for a celebrity instead? <a className="cx-link" href="https://colatch.com">Visit colatch.com</a></p>
      </main>
    </div>
  );
}
