// colatch.ai/about . Company figures are the approved ones from colatch.com (src/data/claims.js).
import { page, pic, SITE, CO } from "./shell";
const CSS = `
.ab{display:grid;grid-template-columns:minmax(0,6fr) minmax(0,5fr);gap:clamp(32px,6vw,96px);align-items:end;padding-top:clamp(36px,4vw,60px)}.ab>div{padding-bottom:clamp(40px,6vw,88px)}
.ab p{font-size:19px;line-height:1.55;margin-top:24px;max-width:32em;color:var(--on2)}.ab img{width:100%;aspect-ratio:1/1.02}
.cap{padding-top:12px;text-align:right;font-size:15px}
.two{display:grid;grid-template-columns:minmax(0,4fr) minmax(0,7fr);gap:28px clamp(32px,6vw,96px)}.two .t p+p{margin-top:18px}.two .t{max-width:38em;font-size:19px;line-height:1.6}
.fo{background:var(--p0)}.fo .g{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:32px 20px;margin-top:44px}.fo figure{grid-column:span 4}.fo img{width:100%;aspect-ratio:1}
.nm{display:grid;grid-template-columns:repeat(4,1fr);margin-top:44px;border-top:1px solid var(--p7)}.nm div{padding:22px 20px 0 0}.nm dt{color:var(--ink2);font-size:16px;line-height:1.4}.nm dd{font-size:clamp(38px,4.4vw,60px);font-weight:300;letter-spacing:-.05em;line-height:1.1;color:var(--p7)}.nm div{display:flex;flex-direction:column-reverse;justify-content:flex-end;gap:6px}
.rl li{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.5fr);gap:8px 32px;padding:22px 0;border-top:1px solid var(--p2)}.rl li:last-child{border-bottom:1px solid var(--p2)}
.en{background:var(--p7)}.en>div{display:flex;flex-wrap:wrap;gap:28px;justify-content:space-between;align-items:center;padding-block:clamp(48px,5vw,72px)}
@media(max-width:900px){.ab,.two{grid-template-columns:minmax(0,1fr)}.ab>div{padding-bottom:0}.fo figure{grid-column:span 6}.fo figure:last-child{grid-column:span 12}.fo figure:last-child img{aspect-ratio:4/3}.nm{grid-template-columns:1fr 1fr}}
@media(max-width:560px){.rl li{grid-template-columns:minmax(0,1fr)}.two .t,.ab p{font-size:18px}}
`;
export const aboutHtml = () => page({
  path: "/about", title: "About Colatch: the team behind Colatch Connect", desc: "Colatch is a celebrity and influencer marketing agency in Gurugram. Meet the founders and see how we run creator bookings on Colatch Connect.", css: CSS,
  preload: '<link rel="preload" href="/site/expo.webp" as="image" type="image/webp" fetchpriority="high">',
  ld: { "@context": "https://schema.org", "@type": "AboutPage", url: SITE + "/about", mainEntity: { "@type": "Organization", "@id": "https://colatch.com/#organization", name: "Colatch", legalName: "Colatch Media Pvt Ltd", founder: [{ "@type": "Person", name: "Dharmishtha Mehta" }, { "@type": "Person", name: "Kshitij Mehta" }], telephone: CO.tel, email: CO.mail } },
  body: `
<section class="dk"><div class="w ab"><div><h1>We cast people for brand campaigns.</h1><p>Colatch is a celebrity and influencer marketing agency in Gurugram. We find the right face for a campaign, agree the terms and stay with it until the last post is live.</p></div>${pic("expo", 900, 900, "Dharmishtha and Kshitij Mehta with Saina Nehwal at the Colatch stand", 'fetchpriority="high"')}</div></section>
<p class="w cap m">Our founders with Saina Nehwal at the Colatch stand</p>
<section class="w s"><div class="two"><h2>What Connect is for</h2><div class="t"><p>Colatch Connect is where brands book creators through us. A brand posts a brief, our team shortlists people who fit, and each booking gets its own page with the price, the draft, the live link and the payment.</p><p>It is run by the same people who handle our agency campaigns. If you get stuck, you can call us and speak to someone who knows your deal.</p></div></div></section>
<section class="w s fo"><h2>The founders</h2><div class="g"><figure>${pic("dharmishtha", 640, 640, "Portrait of Dharmishtha Mehta")}<figcaption><b>Dharmishtha Mehta</b><span class="m">Founder</span></figcaption></figure><figure>${pic("kshitij", 640, 640, "Portrait of Kshitij Mehta")}<figcaption><b>Kshitij Mehta</b><span class="m">Co-Founder</span></figcaption></figure><figure>${pic("expo-2", 720, 720, "The founders with Suniel Shetty")}<figcaption><b>With Suniel Shetty</b><span class="m">Kshitij and Dharmishtha</span></figcaption></figure></div></section>
<section class="w s"><div class="two" style="align-items:end"><h2>The agency so far</h2><p class="m">These figures cover all of Colatch's work, not only bookings made on Connect.</p></div>
<dl class="nm"><div><dt>celebrities and creators on our roster</dt><dd>500+</dd></div><div><dt>brands launched</dt><dd>40+</dd></div><div><dt>combined reach</dt><dd>4M+</dd></div><div><dt>of clients come back</dt><dd>97%</dd></div></dl></section>
<section class="w s" style="padding-top:0"><div class="two"><h2>What you can expect from us</h2><ul class="rl"><li><h3>A person reads your brief</h3><p class="m">Software helps us search. Someone on our team checks every brief and every shortlist.</p></li><li><h3>You see each amount</h3><p class="m">The creator's fee, our fee and GST are listed separately before you approve anyone.</p></li><li><h3>Creators never pay us</h3><p class="m">Joining is free, and so is applying for a brief.</p></li></ul></div></section>
<section class="dk en"><div class="w"><h2>Have a campaign in mind?</h2><div class="row"><a class="b au" href="/brief">Post a brief</a><a class="b ol" href="/contact">Contact us</a></div></div></section>`,
});
