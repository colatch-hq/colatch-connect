// colatch.ai/contact . The form posts to app/contact/route.js and works without JavaScript.
import { page, pic, esc, SITE, CO } from "./shell";
export const WHO = { brand: "A brand or agency", creator: "A creator", other: "Someone else" };
const CSS = `
.ct{padding-block:clamp(36px,4vw,60px) clamp(48px,5vw,76px)}.ct p{font-size:19px;margin-top:20px;max-width:34em;color:var(--on2)}
.cg{display:grid;grid-template-columns:minmax(0,7fr) minmax(0,4fr);gap:56px clamp(40px,8vw,120px)}
form{display:grid;grid-template-columns:1fr 1fr;gap:24px 20px;margin-top:32px}form>*{grid-column:1/-1}form .h{grid-column:span 1}
label,legend{display:block;font-weight:500;padding:0 0 8px}label span{font-weight:400;color:var(--ink2)}
input:not([type=radio]),textarea{width:100%;min-height:52px;padding:12px 14px;font:inherit;color:var(--ink);background:#fff;border:1px solid #8A6E96;border-radius:4px}textarea{min-height:160px;resize:vertical;display:block}
input:focus,textarea:focus{outline:2px solid var(--p6);outline-offset:0;border-color:var(--p6)}
fieldset{border:0;padding:0}.ra{display:flex;flex-wrap:wrap;gap:10px}.ra label{display:flex;align-items:center;gap:10px;min-height:48px;padding:0 18px 0 14px;border:1px solid var(--p2);border-radius:4px;font-weight:400;cursor:pointer}.ra label:has(:checked){border-color:var(--p6);background:var(--p0);font-weight:500}.ra input{accent-color:var(--p6);width:18px;height:18px}
.hp{position:absolute;left:-9999px}.er{border-left:3px solid var(--p6);background:var(--p1);padding:14px 18px;margin-top:28px}
aside dl{border-top:1px solid var(--p7)}aside dl div{padding:18px 0;border-bottom:1px solid var(--p2)}aside dt{font-size:15px;color:var(--ink2)}aside dd{font-size:19px;line-height:1.5}aside dd b{font-weight:500}
.lo{background:var(--p0)}.lo>div{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:24px 40px;align-items:center;padding-block:48px}.lo h2{font-size:30px}
.ok{padding-block:clamp(64px,9vw,140px)}.ok p{font-size:19px;margin:20px 0 32px;max-width:34em}
@media(max-width:900px){.cg,.lo>div{grid-template-columns:minmax(0,1fr)}}@media(max-width:560px){form .h{grid-column:1/-1}.ra label{flex:1 1 100%}form .b{width:100%}}
`;
const meta = { path: "/contact", title: "Contact Colatch", desc: `Call or WhatsApp ${CO.phone}, email ${CO.mail}, or send the Colatch team a message. Office in Sector 49, Gurugram.`, css: CSS };
export const contactHtml = ({ v = {}, error = "" } = {}) => page({
  ...meta, robots: error ? "noindex" : "",
  ld: { "@context": "https://schema.org", "@type": "ContactPage", url: SITE + "/contact", mainEntity: { "@type": "Organization", "@id": "https://colatch.com/#organization", name: "Colatch", telephone: CO.tel, email: CO.mail, address: { "@type": "PostalAddress", streetAddress: "Spaze I-Tech Park, Sector 49, Sohna Road", addressLocality: "Gurugram", addressRegion: "Haryana", addressCountry: "IN" } } },
  body: `
<section class="dk"><div class="w ct"><h1>Talk to the Colatch team</h1><p>For the quickest answer, call or WhatsApp us. If you prefer to write, use the form and we will reply within 24 hours on working days.</p></div></section>
<section class="w s"><div class="cg"><div><h2 id="f">Send us a message</h2>${error ? `<p class="er" role="alert">${esc(error)}</p>` : ""}
<form method="post" action="/contact" aria-labelledby="f"><fieldset><legend>You are</legend><div class="ra">${Object.entries(WHO).map(([k, t]) => `<label><input type="radio" name="who" value="${k}"${(v.who || "brand") === k ? " checked" : ""}>${t}</label>`).join("")}</div></fieldset>
<div class="h"><label for="n">Your name</label><input id="n" name="name" autocomplete="name" maxlength="80" required value="${esc(v.name)}"></div>
<div class="h"><label for="p">Phone <span>(optional)</span></label><input id="p" name="phone" type="tel" autocomplete="tel" maxlength="20" value="${esc(v.phone)}"></div>
<div><label for="e">Email</label><input id="e" name="email" type="email" autocomplete="email" maxlength="254" required value="${esc(v.email)}"></div>
<div><label for="m">How can we help?</label><textarea id="m" name="message" maxlength="3000" required>${esc(v.message)}</textarea></div>
<div class="hp" aria-hidden="true"><label for="w">Leave this empty</label><input id="w" name="website" tabindex="-1" autocomplete="off"></div>
<div><button class="b">Send message</button></div></form></div>
<aside aria-label="Contact details"><dl><div><dt>Phone</dt><dd><a class="num" href="tel:${CO.tel}">${CO.phone}</a></dd></div><div><dt>WhatsApp</dt><dd><a href="${CO.wa}">Start a chat</a></dd></div><div><dt>Email</dt><dd><a href="mailto:${CO.mail}">${CO.mail}</a></dd></div><div><dt>Hours</dt><dd>${CO.hours}</dd></div><div><dt>Office</dt><dd>${CO.addr.join("<br>")}<br><a href="${CO.map}">Open in Google Maps</a></dd></div></dl></aside></div></section>
<section class="lo"><div class="w"><div><h2>Already have an account?</h2><p class="m">Messages about a live deal are answered faster from the deal page. <a href="/reset/request">Forgot your password?</a></p></div><div class="row"><a class="b" href="/creator/login">Creator login</a><a class="b" href="/brand/login">Brand login</a></div></div></section>`,
});
export const sentHtml = () => page({ ...meta, title: "Message sent · Colatch", robots: "noindex", body: `<section class="w ok"><h1>Thanks, we have your message.</h1><p class="m">Someone from the team will reply within 24 hours on working days. If it is urgent, call <a class="num" href="tel:${CO.tel}">${CO.phone}</a>.</p><div class="row"><a class="b" href="/">Back to home</a></div></section>` });
