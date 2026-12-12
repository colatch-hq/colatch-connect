// The v29 light frame for logged-out public pages (FAQ, brief, shortlist and receipt links, public profiles):
// a white 56px top bar with the Colatch lockup and the main links, the grey cx workspace below, and a slim footer.
// Older page content inside picks up the cx palette because .cx remaps the net.css token names (app/cx.css).
import { ThemeButton } from "./ShellClient";
import Icon from "./icons";

const THEME_JS = "try{var t=localStorage.getItem('cx-theme');if(t)document.documentElement.setAttribute('data-theme',t)}catch(e){}";

export default function PublicFrame({ mode = "creator", path = "", hero = null, narrow = false, children }) {
  const isClient = mode === "client";
  const on = (p) => (path === p || path.startsWith(p + "/") ? "page" : undefined);
  const links = isClient
    ? [["/pitches", "Creator ideas"], ["/faq", "How it works"], ["/join", "I'm a creator"], ["/login", "Log in"]]
    : [["/brief", "For brands"], ["/faq", "How it works"], ["/login", "Log in"]];
  const cta = isClient ? ["/brief", "Post a brief"] : ["/join", "Join free"];
  return (
    <div className="cx cx-pub">
      <script dangerouslySetInnerHTML={{ __html: THEME_JS }} />
      <a className="cx-skip" href="#main">Skip to content</a>
      <header className="cx-pubtop">
        <div className="cx-pubin">
          <a className="cx-brand" href={isClient ? "/brief" : "/join"} aria-label={isClient ? "Colatch for brands" : "Colatch for creators"}>
            <img className="cx-light" src="/img/colatch-lockup-nodesc.svg" alt="Colatch" width="96" height="30" />
            <img className="cx-dark" src="/img/colatch-lockup-reversed.svg" alt="" width="118" height="37" />
            <span className="cx-prod">{isClient ? "For brands" : "Creators"}</span>
          </a>
          <nav className="cx-pubnav" aria-label="Main">
            {links.map(([href, label]) => <a key={href} href={href} aria-current={on(href)}>{label}</a>)}
          </nav>
          <a className="cx-btn pri cx-pubcta" href={cta[0]}>{cta[1]}</a>
          <ThemeButton><Icon name="moon" className="cx-moon" /><Icon name="sun" className="cx-sun" /></ThemeButton>
        </div>
      </header>
      <main className={`cx-page cx-pubmain${narrow ? " cx-pubnarrow" : ""}`} id="main" tabIndex={-1}>
        {hero}
        {children}
      </main>
      <footer className="cx-pubfoot">
        <div className="cx-pubin">
          <span>Colatch · Celebrity &amp; Influencer Marketing · India</span>
          <span><a href="/faq">FAQ</a> · <a href="/remove">Remove my data</a> · marketing@colatch.com · <a href="https://colatch.com">colatch.com</a></span>
        </div>
      </footer>
    </div>
  );
}
