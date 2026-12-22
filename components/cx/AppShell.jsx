// The workspace shell for signed-in people (team, brand, creator), as in the Colatch Connect prototype: a white
// sidebar with the Colatch lockup, the role's menu under small group labels and the account card at the foot; a
// 56px white top bar with breadcrumbs, "Viewing as", search (⌘K), the light/dark switch and notifications; and a
// 5-item tab bar on phones (the first four menu items + More). Server component; browser code is in ShellClient.
//
// <AppShell role="creator" active="home" user={{ name, sub, photo }} crumbs={[{ label: "Home" }]} counts={{ deals: 2 }}>
//   ...page...
// </AppShell>
import Icon from "./icons";
import { NAV, SETTINGS, itemFor, tabsFor } from "./nav";
import { MenuButton, Scrim, ThemeButton, SearchKeys } from "./ShellClient";
import { initials } from "./util";

export { initials };

const SIGN_OUT = { team: "/team/logout", brand: "/brand/logout", creator: "/creator/logout" };
const VIEWING = { team: "Colatch team", brand: "Brand", creator: "Creator" };
// Applies the saved theme before first paint, so a dark-mode user never sees a white flash.
const THEME_JS = "try{var t=localStorage.getItem('cx-theme');if(t)document.documentElement.setAttribute('data-theme',t)}catch(e){}";

function Item({ it, on, counts }) {
  const n = it.count ? Number(counts?.[it.count]) || 0 : 0;
  return (
    <a className="cx-mi" href={it.href} aria-current={on ? "page" : undefined}>
      <Icon name={it.icon} /><span>{it.label}</span>{n ? <span className="cx-ct">{n.toLocaleString("en-IN")}</span> : null}
    </a>
  );
}

export default function AppShell({ role = "team", active = "home", user = {}, crumbs = [], counts = {}, search = null, bell = null, children }) {
  const nav = NAV[role] || NAV.team;
  const cur = itemFor(role, active)?.key || active;
  const trail = crumbs.length ? crumbs : [{ label: itemFor(role, active)?.label || "Home" }];
  return (
    <div className="cx cx-shell">
      <script dangerouslySetInnerHTML={{ __html: THEME_JS }} />
      <a className="cx-skip" href="#main">Skip to content</a>
      <aside className="cx-rail" id="cx-rail" aria-label="Menu">
        <a className="cx-brand" href={nav[0]?.href || "/"} aria-label="Colatch Connect home">
          <img className="cx-light" src="/img/colatch-lockup-nodesc.svg" alt="Colatch" width="96" height="30" />
          <img className="cx-dark" src="/img/colatch-lockup-reversed.svg" alt="" width="118" height="37" />
          <span className="cx-prod">Connect</span>
        </a>
        <nav className="cx-menu" aria-label="Main">
          {nav.map((n) => n.group
            ? <div key={n.group} role="group" aria-label={n.group}><span className="cx-mgrp" aria-hidden="true">{n.group}</span>{n.items.map((i) => <Item key={i.key} it={i} on={i.key === cur} counts={counts} />)}</div>
            : <Item key={n.key} it={n} on={n.key === cur} counts={counts} />)}
        </nav>
        <div className="cx-who">
          <a href={SETTINGS[role]} title="Account and settings">
            <span className="cx-av" aria-hidden="true">{user.photo ? <img src={user.photo} alt="" /> : initials(user.name)}</span>
            <div><b>{user.name || "Signed in"}</b>{user.sub && <small>{user.sub}</small>}</div>
          </a>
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
          <span className="cx-viewing" title="You are signed in as this role"><small>Viewing as</small> <b>{role === "team" ? VIEWING.team : user.name || VIEWING[role]}</b></span>
          {search && (
            <form className="cx-search" role="search" action={search.action}>
              <Icon name="search" />
              <label className="cx-sr" htmlFor="cx-q">{search.label}</label>
              <input id="cx-q" name="q" type="search" placeholder={search.placeholder || search.label} autoComplete="off" />
              <kbd aria-hidden="true">⌘K</kbd>
              <SearchKeys />
            </form>
          )}
          <ThemeButton><Icon name="moon" className="cx-moon" /><Icon name="sun" className="cx-sun" /></ThemeButton>
          {bell && <a className="cx-iconbtn" href={bell.href} aria-label={bell.label || "Notifications"}><Icon name="bell" />{bell.dot ? <i /> : null}</a>}
        </header>
        <main className="cx-page" id="main" tabIndex={-1}>{children}</main>
      </div>
      <nav className="cx-tabbar" aria-label="Quick navigation">
        {tabsFor(role).map((t) => {
          const n = t.count ? Number(counts?.[t.count]) || 0 : 0;
          return <a key={t.key} href={t.href} aria-current={t.key === cur ? "page" : undefined}><Icon name={t.icon} /><span>{t.label.split(" ")[0]}</span>{n ? <i>{n > 999 ? `${Math.floor(n / 1000)}K` : n}</i> : null}</a>;
        })}
        <MenuButton className="" label="More"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" /></svg><span>More</span></MenuButton>
      </nav>
    </div>
  );
}
