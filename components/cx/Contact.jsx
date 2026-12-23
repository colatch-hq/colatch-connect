// Contact buttons for a creator. <ContactIcons c={creator} /> in tables, <ContactBar c={creator} /> on the profile.
// These open WhatsApp, the phone or the mail app; the app itself never sends anything.
import Icon from "./icons";
import { contactLinks } from "@/lib/net/contact";

const ext = { target: "_blank", rel: "noopener noreferrer" };

export function ContactIcons({ c }) {
  const l = contactLinks(c), who = c.name || c.handle;
  return (
    <span className="cx-cts">
      {l.wa && <a className="cx-ct1" href={l.wa} {...ext} title="WhatsApp" aria-label={`WhatsApp ${who}`}><Icon name="chat" /></a>}
      {l.tel && <a className="cx-ct1" href={l.tel} title="Call" aria-label={`Call ${who}`}><Icon name="phone" /></a>}
      {l.mail && <a className="cx-ct1" href={l.mail} title="Email" aria-label={`Email ${who}`}><Icon name="mail" /></a>}
      <a className="cx-ct1" href={l.profile} {...ext} title={`Open on ${l.site}`} aria-label={`Open ${who} on ${l.site}`}><Icon name={l.site === "YouTube" ? "video" : "insta"} /></a>
    </span>
  );
}

export function ContactBar({ c, addHref }) {
  const l = contactLinks(c);
  return (
    <>
      {l.wa && <a className="cx-ctb main" href={l.wa} {...ext}><Icon name="chat" />WhatsApp</a>}
      {l.tel && <a className="cx-ctb" href={l.tel}><Icon name="phone" />Call</a>}
      {l.mail && <a className="cx-ctb" href={l.mail}><Icon name="mail" />Email</a>}
      <a className={`cx-ctb${l.tel || l.mail ? "" : " main"}`} href={l.profile} {...ext}><Icon name={l.site === "YouTube" ? "video" : "insta"} />{l.site}</a>
      {addHref && !l.tel && <a className="cx-ctb none" href={addHref}><Icon name="phone" />Add phone</a>}
      {addHref && !l.mail && <a className="cx-ctb none" href={addHref}><Icon name="mail" />Add email</a>}
    </>
  );
}
