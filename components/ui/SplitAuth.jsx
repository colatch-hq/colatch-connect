// The v29 sign-in layout: a plum Colatch panel on the left (lockup, eyebrow, big light headline with a plum
// phrase, lede, pull-quote, two stats) and the form column on the right. On phones the panel shrinks to a
// compact band on top (lockup, headline) and the form follows.
// Any existing <form> (including `form.panel.pad` with `.fld` fields and a `.btn-foil` button) works unchanged
// as children: the v29 field and button styles are applied inside the form column.
import { rich, cx } from "./rich";

const ROLES = [["team", "Team", "/team/login"], ["brand", "Brand", "/brand/login"], ["creator", "Creator", "/creator/login"]];
const PRODUCT = { team: "Team desk", brand: "For brands", creator: "For creators" };

/**
 * SplitAuth({ panel, intro, top, role, children })
 * panel: { eyebrow, title, lede?, quote?: { text, source }, stats?: [{ value, label, gold? }] }
 *        title supports <b>/<em> for the plum phrase.
 * intro: { eyebrow?, title, sub? } — the form column's heading; title is the page <h1> (<b> = plum).
 * top:   node for the form column's top-right ("New here? Join free").
 * role:  "team" | "brand" | "creator" — labels the lockup and shows the "Log in as" switch on login pages.
 */
export default function SplitAuth({ panel = {}, intro, top, role, switcher = false, children, className }) {
  const stats = (panel.stats || []).slice(0, 2);
  return (
    <div className={cx("cx cx-auth", className)}>
      <aside className="cx-auth__panel" aria-label="About Colatch">
        <div>
          <a className="cx-auth__logo" href="/" aria-label="Colatch">
            <img src="/img/colatch-lockup-reversed.svg" alt="Colatch" width="190" height="60" />
            <span>Connect{role && <small>{PRODUCT[role]}</small>}</span>
          </a>
          {panel.eyebrow && <p className="cx-eb" style={{ marginTop: 36 }}>{panel.eyebrow}</p>}
          {panel.title && <p className="cx-auth__display">{rich(panel.title)}</p>}
          {panel.lede && <p className="cx-auth__lede">{panel.lede}</p>}
        </div>
        {(panel.quote || stats.length > 0) && (
          <div className="cx-auth__pfoot">
            {panel.quote && (
              <figure className="cx-auth__quote">
                <blockquote>{panel.quote.text}</blockquote>
                {panel.quote.source && <figcaption>{panel.quote.source}</figcaption>}
              </figure>
            )}
            {stats.length > 0 && (
              <dl className="cx-auth__stats">
                {stats.map((s, i) => (
                  <div className={s.gold ? "feat" : undefined} key={i}>
                    <dd>{typeof s.value === "number" ? s.value.toLocaleString("en-IN") : s.value}</dd>
                    <dt>{s.label}</dt>
                  </div>
                ))}
              </dl>
            )}
          </div>
        )}
      </aside>
      <section className="cx-auth__col" aria-labelledby={intro?.title ? "ui-auth-h" : undefined}>
        <div className="cx-auth__top"><nav aria-label="Colatch"><a href="/">Home</a><a href="/about">About</a><a href="/contact">Contact</a></nav><span>{top}</span></div>
        <div className="cx-auth__form">
          {intro && (
            <div className="cx-auth__intro">
              {intro.eyebrow && <p className="cx-eb">{intro.eyebrow}</p>}
              <h1 className="cx-auth__title" id="ui-auth-h">{rich(intro.title)}</h1>
              {intro.sub && <p className="cx-auth__sub">{intro.sub}</p>}
            </div>
          )}
          {children}
          {switcher && role && (
            <nav className="cx-auth__switch" aria-label="Log in as">
              <span>Log in as</span>
              {ROLES.map(([k, label, href]) => <a key={k} href={href} aria-current={k === role ? "page" : undefined}>{label}</a>)}
            </nav>
          )}
        </div>
      </section>
    </div>
  );
}
