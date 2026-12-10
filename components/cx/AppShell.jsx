// The v29 workspace shell for signed-in people (team, brand, creator): a light sidebar with the Colatch lockup and
// grouped menus, a frosted top bar with breadcrumbs, and a 5-item tab bar on phones. Server component; the only
// browser code is the phone menu toggle (ShellClient).
//
// <AppShell role="creator" active="home" user={{ name, sub, photo }} crumbs={[{ label: "Home" }]} counts={{ deals: 2 }}>
//   ...page...
// </AppShell>
import Icon from "./icons";
import { NAV, TABS, flat } from "./nav";
import { MenuButton, Scrim } from "./ShellClient";

const PRODUCT = { team: "Team desk", brand: "For brands", creator: "For creators" };
const SIGN_OUT = { team: "/team/logout", brand: "/brand/logout", creator: "/creator/logout" };

export const initials = (s) => String(s || "?").replace(/^@/, "").split(/[\s._-]+/).filter((w) => /^[\p{L}\p{N}]/u.test(w)).map((w) => w[0]).join("").slice(0, 2).toUpperCase() || "?";

function Item({ it, active, counts }) {
  const n = it.count ? counts?.[it.count] : null;
  const on = it.key === active;
  return (
    <a className="cx-mi" href={it.href} aria-current={on ? "page" : undefined}>
      <Icon name={it.icon} /><span>{it.label}</span>{n ? <span className="cx-ct">{n}</span> : null}
    </a>
  );
}

export default function AppShell({ role = "team", active = "home", user = {}, crumbs = [], counts = {}, search = null, bell = null, children }) {
  const nav = NAV[role] || NAV.team;
  const items = flat(nav);
  const tabs = (TABS[role] || []).map((k) => items.find((i) => i.key === k)).filter(Boolean);
  const trail = crumbs.length ? crumbs : [{ label: items.find((i) => i.key === active)?.label || "Home" }];
  return (
    <div className="cx cx-shell">
      <a className="cx-skip" href="#main">Skip to content</a>
      <aside className="cx-rail" id="cx-rail" aria-label="Menu">
        <a className="cx-brand" href={items[0]?.href || "/"} aria-label={`Colatch Connect · ${PRODUCT[role]}`}>
          <img src="/img/colatch-lockup.svg" alt="Colatch" width="200" height="63" />
          <span className="cx-prod">Connect <small>{PRODUCT[role]}</small></span>
        </a>
        <nav className="cx-menu" aria-label="Main">
          {nav.map((n) => {
            if (!n.group) return <Item key={n.key} it={n} active={active} counts={counts} />;
            const open = n.items.some((i) => i.key === active);
            const total = n.items.reduce((s, i) => s + (i.count && Number(counts?.[i.count]) > 0 ? Number(counts[i.count]) : 0), 0);
            return (
              <details key={n.group} className="cx-mg" open={open || undefined}>
                <summary><span>{n.group}</span>{total ? <span className="cx-ct">{total}</span> : null}<i aria-hidden="true">›</i></summary>
                <div className="cx-mgb">{n.items.map((i) => <Item key={i.key} it={i} active={active} counts={counts} />)}</div>
              </details>
            );
          })}
        </nav>
        <div className="cx-who">
          <span className="cx-av" aria-hidden="true">{user.photo ? <img src={user.photo} alt="" /> : initials(user.name)}</span>
          <div><b>{user.name || "Signed in"}</b>{user.sub && <small>{user.sub}</small>}</div>
          <a className="cx-out" href={SIGN_OUT[role]} aria-label="Sign out" title="Sign out"><Icon name="out" /></a>
        </div>
      </aside>
      <Scrim />
      <div className="cx-main">
        <header className="cx-top">
          <MenuButton><Icon name="menu" /></MenuButton>
          <nav className="cx-crumbs" aria-label="Breadcrumb">
            {trail.map((c, i) => i < trail.length - 1
              ? <span key={i} style={{ display: "contents" }}><a href={c.href}>{c.label}</a><span aria-hidden="true">/</span></span>
              : <b key={i} aria-current="page">{c.label}</b>)}
          </nav>
          {search && (
            <form className="cx-search" role="search" action={search.action}>
              <Icon name="search" />
              <label className="cx-sr" htmlFor="cx-q">{search.label}</label>
              <input id="cx-q" name="q" type="search" placeholder={search.placeholder || search.label} autoComplete="off" />
            </form>
          )}
          {bell && <a className="cx-iconbtn" href={bell.href} aria-label={bell.label || "Notifications"}><Icon name="bell" />{bell.dot ? <i /> : null}</a>}
        </header>
        <main className="cx-page" id="main" tabIndex={-1}>{children}</main>
      </div>
      <nav className="cx-tabbar" aria-label="Quick navigation">
        {tabs.map((t) => {
          const n = t.count ? Number(counts?.[t.count]) || 0 : 0;
          return <a key={t.key} href={t.href} aria-current={t.key === active ? "page" : undefined}><Icon name={t.icon} /><span>{t.label.split(" ")[0]}</span>{n ? <i>{n}</i> : null}</a>;
        })}
        <MenuButton className="" label="More"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" /></svg><span>More</span></MenuButton>
      </nav>
    </div>
  );
}
