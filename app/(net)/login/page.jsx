// One login for everyone. The email decides where you land: Colatch team → /team, brand → /brand, creator → /creator.
// Each account type keeps its own table, session cookie and throttling. The three tables are looked up together, and
// the password is checked against every account that uses the email (team first, then brand, then creator), so a
// person with, say, a brand and a creator account on one email can still sign in to whichever the password opens.
import { redirect } from "next/navigation";
import { SplitAuth } from "@/components/ui";
import Flash, { flashUrl } from "../_ui/flash";
import { env } from "@/lib/net/env";
import { currentTeam, currentBrand, currentCreator, startTeamSession, startBrandSession, startCreatorSession } from "@/lib/net/creatorAuth";
import { audit } from "@/lib/net/security";
import { checkLoginAny, TOO_MANY } from "../reset/_lib";

export const metadata = { title: "Log in", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const KINDS = [
  { kind: "team", sql: "SELECT id, password_hash, salt, disabled_at FROM team_users WHERE email=?", home: "/team" },
  { kind: "brand", sql: "SELECT id, password_hash, salt, disabled_at FROM brand_accounts WHERE email=?", home: "/brand" },
  { kind: "creator", sql: "SELECT id, password_hash, salt FROM creator_accounts WHERE email=?", home: "/creator" },
];

async function login(fd) {
  "use server";
  const email = String(fd.get("email") ?? "").trim().toLowerCase().slice(0, 254);
  const password = String(fd.get("password") ?? "");
  // All three lookups at once, so response time doesn't show which table an email is in.
  const rows = email ? await Promise.all(KINDS.map((k) => env.DB.prepare(k.sql).bind(email).first().catch(() => null))) : [];
  const candidates = KINDS.map((k, i) => (rows[i] ? { ...k, row: rows[i] } : null)).filter(Boolean);
  const { res, hit } = await checkLoginAny(email, password, candidates);
  if (res === "blocked") redirect(flashUrl("/login", "err", TOO_MANY));
  if (res !== "ok" || !hit) redirect(flashUrl("/login", "err", "Wrong email or password."));
  const id = hit.row.id;
  if (hit.kind === "team") {
    await env.DB.prepare("UPDATE team_users SET last_login_at=datetime('now') WHERE id=?").bind(id).run();
    await audit({ kind: "team", id }, "team.login", "team_user", id);
    await startTeamSession(id);
  } else if (hit.kind === "brand") {
    await env.DB.prepare("UPDATE brand_accounts SET last_login_at=now() WHERE id=?").bind(id).run();
    await audit({ kind: "brand", id }, "brand.login", "brand_account", id);
    await startBrandSession(id);
  } else {
    await env.DB.prepare("UPDATE creator_accounts SET last_login_at=datetime('now') WHERE id=?").bind(id).run();
    await audit({ kind: "creator", id }, "creator.login", "creator_account", id);
    await startCreatorSession(id);
  }
  redirect(hit.home);
}

export default async function Page({ searchParams }) {
  if (await currentTeam().catch(() => null)) redirect("/team");
  if (await currentBrand().catch(() => null)) redirect("/brand");
  if (await currentCreator().catch(() => null)) redirect("/creator");
  return (
    <main id="main" tabIndex={-1} className="ui-flush">
      <SplitAuth
        top={<a href="/join">New creator? Join free</a>}
        panel={{
          eyebrow: "Colatch Connect",
          title: "One login for the <em>team</em>, brands and creators.",
          lede: "Sign in with your email. Colatch takes you to the right desk: the team desk, your brand workspace, or your creator home.",
          quote: { text: "Every brief, deal and rupee on one desk.", source: "Colatch Connect" },
        }}
        intro={{ eyebrow: "Welcome back", title: "Log <b>in</b>.", sub: "Team, brand or creator: same door." }}
      >
        <form className="panel pad" action={login}>
          <div style={{ marginBottom: 14 }}><Flash sp={searchParams} /></div>
          <div className="stack">
            <div className="fld"><label htmlFor="f-login-email">Email</label><input id="f-login-email" name="email" type="email" required autoComplete="email" /></div>
            <div className="fld"><label htmlFor="f-login-password">Password</label><input id="f-login-password" name="password" type="password" required autoComplete="current-password" /></div>
          </div>
          <button className="btn-foil" style={{ marginTop: 20, width: "100%", justifyContent: "center" }}>Log in</button>
          <p className="hint" style={{ margin: "16px 0 0" }}>
            Forgot your password? <a className="link" href="/reset/request">Reset it</a>. Brand without an account? <a className="link" href="/brand/join">Create one</a>.
          </p>
        </form>
      </SplitAuth>
    </main>
  );
}
