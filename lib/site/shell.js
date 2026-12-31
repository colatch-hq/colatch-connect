// Shared frame for the static public pages: /, /about, /contact.
// Plain HTML on purpose: no React and no framework script. Type, colour and image rules follow the Colatch Brand OS
// (Ubuntu only, the plum ramp, one gold accent per view, square photos with no shadow or overlay).
export const SITE = (process.env.SITE_URL || "https://colatch.ai").replace(/\/$/, "");
export const HTML = { "content-type": "text/html; charset=utf-8" };
export const CO = {
  phone: "+91 97641 40627", tel: "+919764140627", wa: "https://wa.me/919764140627", mail: "marketing@colatch.com", hours: "Monday to Saturday, 10 am to 7 pm",
  addr: ["Colatch Media Pvt Ltd", "Spaze I-Tech Park, Sector 49", "Sohna Road, Gurugram"], map: "https://www.google.com/maps/search/?api=1&query=Colatch+Spaze+I-Tech+Park+Sector+49+Gurugram",
};
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export const inr = (n) => "₹" + n.toLocaleString("en-IN");
export const pic = (n, w, h, alt, a = 'loading="lazy"') => `<img src="/site/${n}.webp" width="${w}" height="${h}" alt="${esc(alt)}" ${a}>`;

const CSS = `
@font-face{font-family:U;src:url(/site/ubuntu-300.woff2) format("woff2");font-weight:300;font-display:swap}
@font-face{font-family:U;src:url(/site/ubuntu-400.woff2) format("woff2");font-weight:400;font-display:swap}
@font-face{font-family:U;src:url(/site/ubuntu-500.woff2) format("woff2");font-weight:500;font-display:swap}
@font-face{font-family:U;src:url(/site/ubuntu-700.woff2) format("woff2");font-weight:700;font-display:swap}
@font-face{font-family:R;src:url(/site/rupee-300.woff2) format("woff2");font-weight:300;unicode-range:U+20B9;font-display:swap}
@font-face{font-family:R;src:url(/site/rupee-400.woff2) format("woff2");font-weight:400;unicode-range:U+20B9;font-display:swap}
@font-face{font-family:R;src:url(/site/rupee-500.woff2) format("woff2");font-weight:500;unicode-range:U+20B9;font-display:swap}
@font-face{font-family:R;src:url(/site/rupee-700.woff2) format("woff2");font-weight:700;unicode-range:U+20B9;font-display:swap}
@view-transition{navigation:auto}
:root{--p9:#2E1B36;--p7:#472B53;--p6:#543661;--p5:#6A4A78;--p3:#B4A0BD;--p2:#D8CCDD;--p1:#EFE9F1;--p0:#F8F5F9;--ink:#1F1524;--ink2:#5C5265;--on2:#CDBFD5;--g:clamp(20px,4.6vw,140px);color-scheme:light}
*{box-sizing:border-box;margin:0;min-width:0}
html{font-size:max(16px,calc(16px + (100vw - 1600px)*.0078));-webkit-text-size-adjust:100%;scroll-padding-top:24px}
body{font:400 17px/1.6 U,R,system-ui,sans-serif;color:var(--ink);background:#fff;overflow-x:clip;-webkit-font-smoothing:antialiased}
img{display:block;max-width:100%;height:auto;object-fit:cover;background:var(--p1)}
a{color:inherit;text-underline-offset:4px;text-decoration-thickness:1px}
h1,h2{font-weight:300;letter-spacing:-.045em;color:var(--p7);text-wrap:balance}
h1{font-size:clamp(42px,5vw,72px);line-height:1.03;margin-left:-.04em}
h2{font-size:clamp(32px,3.3vw,46px);line-height:1.1}
h3{font-size:20px;line-height:1.3;font-weight:500;letter-spacing:-.01em;color:var(--p7)}
ul,ol{list-style:none;padding:0}
:focus-visible{outline:2px solid var(--p5);outline-offset:3px}.dk :focus-visible{outline-color:#fff}
.skip{position:absolute;left:-999px;z-index:9;background:#fff;color:var(--ink);padding:12px}.skip:focus{left:8px;top:8px}
.w{padding-inline:var(--g)}.s{padding-block:clamp(64px,7.5vw,112px)}
.dk{background:var(--p9);color:#fff}.dk h1,.dk h2,.dk h3{color:#fff}.dk .m{color:var(--on2)}
.m{color:var(--ink2)}.sm{font-size:15px;line-height:1.5}.num{font-variant-numeric:tabular-nums;white-space:nowrap}
.b{display:inline-flex;align-items:center;justify-content:center;min-height:52px;padding:0 26px;background:var(--p6);color:#fff;border:1px solid var(--p6);border-radius:4px;font:500 17px/1 U,sans-serif;text-decoration:none;white-space:nowrap;cursor:pointer;transition:background .16s,border-color .16s}
.b:hover{background:var(--p9);border-color:var(--p9)}
.b.au{background:linear-gradient(135deg,#D9A93A,#F2D163);border-color:transparent;background-origin:border-box;color:var(--ink)}.b.au:hover{background:#F2D163}
.b.ol{background:none;border-color:#8A6E96;color:#fff}.b.ol:hover{border-color:#fff}
.row{display:flex;flex-wrap:wrap;gap:12px}
figure{display:flex;flex-direction:column}figcaption{padding-top:12px;font-size:15px;line-height:1.4}figcaption b{display:block;font-weight:700}
/* header */
.top{border-bottom:1px solid #472B53;font-size:15px}
.top>div{display:flex;justify-content:space-between;align-items:center;min-height:44px;gap:20px}
.top nav{display:flex;margin-right:-14px;margin-left:auto}
.top nav a{padding:10px 14px;text-decoration:none;font-weight:500}.top nav a+a{border-left:1px solid #543661}
.top a:hover{text-decoration:underline}.top .m a{text-decoration:none}
.hd{display:flex;align-items:center;min-height:84px;gap:32px}
.hd .lg img{width:142px;height:auto;background:none}
.hd>nav{display:flex;gap:4px;margin-left:auto}.hd>nav a{padding:10px 14px;text-decoration:none;font-size:16px}
.hd>nav a:hover,.hd [aria-current]{text-decoration:underline!important}
.hd>.b{min-height:44px;padding:0 20px;font-size:16px}
.mn{display:none}
@media(min-width:1180px){body>header{position:relative}.top{position:absolute;inset:0 0 auto;border:0;pointer-events:none}.top>div{min-height:84px;padding-right:calc(var(--g) + 158px)}.top nav{pointer-events:auto;margin-right:0}.top .m{display:none}.hd>nav{margin-right:236px}}
/* footer */
.ft{font-size:15px;line-height:1.5}.ft a{text-decoration:none}.ft a:hover{text-decoration:underline}
.fg{display:grid;grid-template-columns:2fr 1fr 1fr 1fr;gap:40px;padding-block:64px 56px}
.fg img{width:150px;background:none;margin-bottom:20px}.fg h2{font:500 15px/1.5 U,sans-serif;letter-spacing:0;margin-bottom:10px}.fg li a{display:inline-block;padding:5px 0;color:var(--on2)}
.fb{border-top:1px solid #472B53;padding-block:20px 28px;display:flex;flex-wrap:wrap;gap:8px 24px;justify-content:space-between}
@media(max-width:900px){
.hd{min-height:72px}.hd>nav,.hd>.b{display:none}.mn{display:block;margin-left:auto}
.mn summary{list-style:none;cursor:pointer;padding:12px 0 12px 16px;font-weight:500}.mn summary::-webkit-details-marker{display:none}
.mn[open] summary span:first-child,.mn:not([open]) summary span:last-child{display:none}
.mn nav{position:absolute;z-index:5;left:0;right:0;margin-top:10px;background:var(--p9);border-block:1px solid #543661;padding:8px var(--g) 24px}
.mn nav a{display:block;padding:14px 0;border-bottom:1px solid #472B53;text-decoration:none;font-size:18px}.mn nav a.b{display:flex;margin-top:20px;padding:0;border:0;font-size:17px}
.fg{grid-template-columns:1fr 1fr;gap:32px 20px;padding-block:48px}.fg>:first-child{grid-column:1/-1}}
@media(max-width:560px){.top .m{display:none}.top nav{margin-left:-14px;flex:1}.top nav a{flex:1;text-align:center}.top nav a:first-child{border:0}.w .row .b{flex:1 1 auto}}
`;

const NAV = [["/#work", "Our work"], ["/#how", "How it works"], ["/#pricing", "Pricing"], ["/about", "About"], ["/contact", "Contact"]];

export const header = (path) => {
  const links = NAV.map(([h, t]) => `<a href="${h}"${h === path ? ' aria-current="page"' : ""}>${t}</a>`).join("");
  return `<a class="skip" href="#main">Skip to content</a>
<header class="dk"><div class="top"><div class="w"><span class="m">Call or WhatsApp <a class="num" href="tel:${CO.tel}">${CO.phone}</a></span><nav aria-label="Log in"><a href="/creator/login">Creator login</a><a href="/brand/login">Brand login</a></nav></div></div>
<div class="w hd"><a class="lg" href="/" aria-label="Colatch home"><img class="l1" src="/img/colatch-lockup-reversed.svg" alt="Colatch" width="142" height="45">${path === "/" ? '<img class="l2" src="/img/colatch-lockup.svg" alt="Colatch" width="142" height="45">' : ""}</a><nav aria-label="Main">${links}</nav><a class="b ol" href="/brief">Post a brief</a>
<details class="mn"><summary><span>Menu</span><span>Close</span></summary><nav aria-label="Menu">${links}<a class="b" href="/brief">Post a brief</a></nav></details></div></header>`;
};

const col = (t, l) => `<div><h2>${t}</h2><ul>${l.map(([h, x]) => `<li><a href="${h}">${x}</a></li>`).join("")}</ul></div>`;
export const footer = () => `<footer class="dk ft"><div class="w fg"><div><img src="/img/colatch-lockup-reversed.svg" alt="Colatch" width="150" height="48" loading="lazy"><address class="m" style="font-style:normal">${CO.addr.join("<br>")}</address></div>
${col("Brands", [["/brief", "Post a brief"], ["/brand/login", "Brand login"], ["/brand/join", "Create an account"], ["/pitches", "Creator ideas"]])}
${col("Creators", [["/join", "Join free"], ["/creator/login", "Creator login"], ["/faq", "Questions"], ["/remove", "Remove my data"]])}
${col("Colatch", [["/about", "About"], ["/contact", "Contact"], ["https://colatch.com/work", "Agency work"], ["https://www.instagram.com/colatchofficial/", "Instagram"], ["https://www.linkedin.com/company/colatch", "LinkedIn"]])}</div>
<div class="w fb m"><span>© ${new Date().getFullYear()} Colatch Media Pvt Ltd</span><span><a href="mailto:${CO.mail}">${CO.mail}</a></span></div></footer>`;

// Everything is sized in rem so the page grows with the screen: 16px up to 1600px wide, about 27px on a 4K monitor.
const rem = (css) => css.replace(/@media[^{]+|(\d*\.?\d+)px/g, (m, n) => (n === undefined || +n < 3 ? m : `${+(n / 16).toFixed(4)}rem`));
const root = (css) => rem(css).replace("font-size:max(1rem,calc(1rem + (100vw - 100rem)*.0078))", "font-size:max(16px,calc(16px + (100vw - 1600px)*.0078))");

export const page = ({ path, title, desc, css = "", body, ld, preload = "", robots = "", script = "" }) => `<!DOCTYPE html>
<html lang="en-IN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><meta name="description" content="${esc(desc)}">${robots ? `<meta name="robots" content="${robots}">` : `<link rel="canonical" href="${SITE}${path === "/" ? "/" : path}">`}
<meta property="og:type" content="website"><meta property="og:site_name" content="Colatch"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${SITE}${path}"><meta property="og:image" content="${SITE}/site/og.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#2E1B36"><link rel="icon" href="/img/colatch-emblem.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/img/apple-touch-icon.png"><link rel="manifest" href="/connect.webmanifest">
<link rel="preload" href="/site/ubuntu-300.woff2" as="font" type="font/woff2" crossorigin><link rel="preload" href="/site/ubuntu-400.woff2" as="font" type="font/woff2" crossorigin>${preload}
<style>${root(CSS + css).replace(/\/\*.*?\*\//g, "").replace(/\n/g, "")}</style>${ld ? `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>` : ""}
<script type="speculationrules">{"prefetch":[{"where":{"or":[{"href_matches":"/about"},{"href_matches":"/contact"},{"href_matches":"/brief"},{"href_matches":"/join"},{"href_matches":"/*/login"}]},"eagerness":"moderate"}]}</script></head>
<body>${header(path)}<main id="main" tabindex="-1">${body.replace(/ style="[^"]*"/g, rem)}</main>${footer()}${script}</body></html>`;
