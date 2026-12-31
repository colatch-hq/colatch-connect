// colatch.ai/ . Every product claim here is how Connect works today (lib/net/deal.ts, dealflow.ts, app/(net)/faq).
// Campaign photos are stills from work Colatch the agency ran (colatch.com/work); captions say so.
import { page, pic, inr, SITE, CO } from "./shell";

export const price = (fee, pct) => { const c = Math.round((fee * pct) / 100), g = Math.round(c * 0.18); return { fee, c, g, all: fee + c + g }; };

const FAQ = (pct) => [
  ["How do brands pay?", "By bank transfer to Colatch. Our finance team records the payment with its bank reference, and the creator starts work after that."],
  ["When does a creator get paid?", "After the post is live and our team has checked it against the brief. The money goes by bank transfer and the reference number shows on the creator's earnings page."],
  ["Can I ask for changes to a draft?", "Yes. Every deal includes a set number of revision rounds, and you can see how many are left on the deal."],
  ["Is there a monthly fee?", `No. You pay the creator's fee and our ${pct}% on the bookings you approve. There is no subscription.`],
  ["What if something goes wrong?", "Either side can raise a dispute from the deal page. Our team reviews it, writes down the decision and tells both sides."],
];

const shot = (n, w, h, alt, who, what, cls = "") => `<figure class="${cls}">${pic(n, w, h, alt)}<figcaption><b>${who}</b><span class="m">${what}</span></figcaption></figure>`;
const logo = (n, e, t, w) => `<li style="--l:url(/site/${n}.${e});width:${w}px"><span class="v">${t}</span></li>`;

const CSS = `
.v{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.hero{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.3fr);gap:clamp(32px,4vw,64px);align-items:end;padding-block:clamp(28px,3vw,44px) 0}
.hero>div:first-child{padding-bottom:clamp(48px,6vw,88px)}
.hero p{font-size:19px;line-height:1.55;max-width:33em;margin:24px 0 32px;color:var(--on2)}.hero .sm{font-size:15px;margin:20px 0 0}
.reel{margin-right:calc(-1*var(--g));display:grid;grid-template-columns:repeat(3,1fr);gap:10px}.reel img{width:100%;aspect-ratio:9/16}.reel figure{flex-direction:column-reverse;justify-content:flex-end}.reel figcaption{padding:0 0 12px}
.lg2{display:flex;flex-wrap:wrap;align-items:center;gap:24px clamp(28px,4vw,56px);padding-block:36px;border-bottom:1px solid var(--p1)}
.lg2 p{flex:0 1 190px;font-size:15px;line-height:1.4}.lg2 ul{flex:1;display:flex;flex-wrap:wrap;gap:20px 40px;align-items:center;justify-content:space-between}
.lg2 li{height:34px;background:var(--p6);-webkit-mask:var(--l) center/contain no-repeat;mask:var(--l) center/contain no-repeat;position:relative}
.hh{display:grid;grid-template-columns:minmax(0,7fr) minmax(0,5fr);gap:20px 48px;align-items:end;margin-bottom:44px}.hh p{max-width:34em}
.wk{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:40px 20px}
.wk img{width:100%}.wk .a{grid-column:span 7}.wk .c{grid-column:span 5}.wk .a img,.wk .c img{height:clamp(260px,32vw,430px)}.wk .c img{object-position:50% 28%}
.wk .d{grid-column:span 3}.wk .d img{aspect-ratio:4/5;object-position:50% 40%}
.wk .z img{object-position:50% 100%!important}
.led{grid-column:span 3;border-top:1px solid var(--p7);align-self:start}.led li{display:flex;justify-content:space-between;gap:12px;padding:11px 0;border-bottom:1px solid var(--p2);font-size:16px}.led b{font-weight:500}.led p{padding-top:16px;font-size:15px}
.how{background:var(--p0)}
.st{display:grid;grid-template-columns:minmax(0,4fr) minmax(0,7fr);gap:24px clamp(32px,6vw,96px);padding-block:40px;border-top:1px solid var(--p2);align-items:start}.st:last-child{padding-bottom:0}
.st h3{font-size:24px}.st p{margin-top:10px;max-width:30em}.st .i{border:1px solid var(--p2);background:#fff}.st .i img{width:100%;background:#fff}
.st .n{max-width:440px}.tl li{display:grid;grid-template-columns:170px 1fr;gap:20px;padding:14px 0;border-bottom:1px solid var(--p2)}.tl li:first-child{padding-top:0}.tl b{font-weight:500}
.pr{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,6fr);gap:40px clamp(40px,8vw,120px)}
.pr table{width:100%;border-collapse:collapse}.pr caption{text-align:left;color:var(--ink2);padding-bottom:12px}
.pr th,.pr td{text-align:left;font-weight:400;padding:16px 0;border-top:1px solid var(--p2);vertical-align:top}.pr td{text-align:right;font-weight:500}.pr th span{display:block;font-size:15px;color:var(--ink2)}
.pr tfoot th,.pr tfoot td{border-top:2px solid var(--p7);font-size:24px;font-weight:500;color:var(--p7);padding-top:18px}
.pr .p{margin-top:20px;max-width:32em}.pr ul{margin-top:28px;border-top:1px solid var(--p2)}.pr ul li{padding:12px 0;border-bottom:1px solid var(--p2)}
.cr{background:var(--p7)}.cr>div{display:grid;grid-template-columns:minmax(0,6fr) minmax(0,5fr);gap:48px clamp(40px,7vw,104px);align-items:center}
.cr ul{margin:28px 0 36px;border-top:1px solid #6A4A78}.cr li{padding:13px 0;border-bottom:1px solid #6A4A78}.cr img{width:100%;background:#F4F4F6}
.fq{display:grid;grid-template-columns:minmax(0,4fr) minmax(0,7fr);gap:32px clamp(32px,6vw,96px)}
.fq details{border-top:1px solid var(--p2)}.fq details:last-of-type{border-bottom:1px solid var(--p2)}.fq summary{cursor:pointer;list-style:none;display:flex;justify-content:space-between;gap:20px;padding:18px 0;font-weight:500;font-size:19px;line-height:1.35;color:var(--p7)}.fq summary::-webkit-details-marker{display:none}
.fq summary::after{content:"+";font-weight:300;font-size:28px;line-height:1}.fq [open] summary::after{content:"–"}.fq details p{padding:0 40px 22px 0;max-width:38em}
.tk{border-top:1px solid var(--p1)}.tk>div{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,6fr);gap:40px clamp(40px,8vw,120px);align-items:center}
.tk .f{display:grid;grid-template-columns:1fr 1fr;gap:20px}.tk .f img{width:100%;aspect-ratio:1}.tk p{margin:18px 0 28px;max-width:32em}
@media(max-width:900px){.hero,.hh,.st,.pr,.cr>div,.fq,.tk>div{grid-template-columns:minmax(0,1fr)}.hero>div:first-child{padding-bottom:0}.hero{align-items:start}.reel{margin-right:0}
.lg2 p{flex-basis:100%}.wk .a,.wk .c{grid-column:span 12}.wk .d,.led{grid-column:span 6}.tk .f{order:2}}
@media(max-width:560px){.hero p{font-size:18px}.reel{grid-auto-flow:column;grid-template-columns:none;grid-auto-columns:62%;overflow-x:auto;scroll-snap-type:x mandatory;margin-inline:calc(-1*var(--g));padding-inline:var(--g);scroll-padding-inline:var(--g);scrollbar-width:none}.reel figure{scroll-snap-align:start}
.lg2 li{height:26px;scale:.86;transform-origin:left}.lg2 ul{gap:18px 24px;justify-content:flex-start}.wk{gap:32px 14px}.wk .a img,.wk .c img{height:auto;aspect-ratio:4/3.4}.led{grid-column:span 12}.wk .d:nth-of-type(5){grid-column:span 12}.wk .d:nth-of-type(5) img{aspect-ratio:4/3.4}
.tl li{grid-template-columns:1fr;gap:2px}.st .i:not(.n) img{height:190px;object-position:0 0}.st{padding-block:32px}.hh{margin-bottom:32px}}
`;

export const homeHtml = ({ pct = 15 } = {}) => {
  const p = price(20000, pct), faq = FAQ(pct);
  const body = `
<section class="dk"><div class="w hero"><div><h1>Book the right creators for your brand.</h1>
<p>Tell us who you need. The Colatch team sends you a shortlist, usually in 2 working days, and looks after the deal, the drafts and the creator's payment.</p>
<div class="row"><a class="b au" href="/brief">Post a brief</a><a class="b ol" href="/join">Join as a creator</a></div>
<p class="sm">Posting a brief is free. You are charged only for creators you approve.</p></div>
<div class="reel">
<figure>${pic("axis", 499, 895, "Ankit Bhatia holding an Axis Bank card in a creator video", 'fetchpriority="high"')}<figcaption><b>Ankit Bhatia</b><span class="m">for Axis Bank</span></figcaption></figure>
<figure>${pic("jiomart-festive", 499, 895, "A food creator holding a tray of festive desserts in a JioMart video", "")}<figcaption><b>Festive reel</b><span class="m">for JioMart</span></figcaption></figure>
<figure>${pic("wow", 710, 833, "Binda Rawal carrying a tray of food in a Wow Meals video", "")}<figcaption><b>Binda Rawal</b><span class="m">for Wow Meals</span></figcaption></figure></div></div></section>

<section class="w"><div class="lg2"><p class="m">Some of the brands our agency has worked with</p><ul>${logo("sbi", "svg", "SBI", 84)}${logo("axis-bank", "webp", "Axis Bank", 124)}${logo("tanishq", "svg", "Tanishq", 108)}${logo("dream11", "svg", "Dream11", 104)}${logo("times-of-india", "svg", "The Times of India", 150)}${logo("honda", "png", "Honda", 130)}</ul></div></section>

<section class="w s" id="work"><div class="hh"><h2>Campaigns we have run with creators</h2><p class="m">Colatch is a celebrity and influencer marketing agency first. The same team runs the campaigns you book here.</p></div>
<div class="wk">${shot("majesty", 1400, 787, "Stefy Patel smiling in a Majesty Mattress video", "Majesty Mattress", "with Stefy Patel, 2024", "a")}
${shot("jiomart-tech", 500, 895, "A creator demonstrating a small gadget in a JioMart video", "JioMart", "Instagram reels and YouTube shorts", "c")}
${shot("sbi", 499, 895, "Being Suku on a sofa in an SBI video", "SBI", "with Being Suku, 2024", "d")}
${shot("jiomart-fashion", 499, 895, "A creator styling an outfit in a JioMart video", "JioMart", "Fashion reel", "d")}
${shot("realme", 499, 895, "A hand pointing at the back of a Realme phone", "Realme", "Reels from creators in different cities", "d z")}
<div class="led"><ul><li><b>Reliance Mart</b><span class="m num">65 reels</span></li><li><b>Rominus</b><span class="m num">54 reels</span></li><li><b>Realme</b><span class="m num">28 reels</span></li><li><b>JioMart</b><span class="m num">8 videos</span></li></ul><p><a href="https://colatch.com/work">See all our work on colatch.com</a></p></div></div></section>

<section class="w s how" id="how"><div class="hh"><h2>How a booking works</h2></div>
<div class="st"><div><h3>1. Post your brief</h3><p>Write it the way you would on WhatsApp: who you need, which city, what they should post and when. The form tells you if something is missing.</p></div><div class="i">${pic("app-brief", 1514, 416, "The brief form with a festive kurta campaign typed in and a brief strength of 86")}</div></div>
<div class="st"><div><h3>2. Pick from your shortlist</h3><p>Our team reads every brief and sends you creators who fit, each with a price. Creators see only the campaign. Your budget, name and phone number stay with us.</p></div><div class="i n">${pic("app-creators", 820, 576, "The preview of a brief as creators will see it, without budget or contact details")}</div></div>
<div class="st"><div><h3>3. Approve the work</h3><p>Everything after that happens on one deal page, so nobody has to dig through chats for the latest version.</p></div><ul class="tl"><li><b>You pay Colatch</b><span class="m">By bank transfer, before the creator starts.</span></li><li><b>You review the draft</b><span class="m">Approve it, or say what to change.</span></li><li><b>The creator posts</b><span class="m">Our team opens the live link and checks it against the brief.</span></li><li><b>We pay the creator</b><span class="m">By bank transfer, with the reference number on record.</span></li></ul></div></section>

<section class="w s" id="pricing"><div class="pr"><div><h2>What it costs</h2><p class="p">You pay the creator's fee, plus ${pct}% to Colatch for finding them and running the deal. Every amount is listed before you approve anyone.</p>
<ul><li>Posting a brief: free</li><li>Booking the same creator again: 12% instead of ${pct}%</li><li>Shortlist in 6 working hours: adds 5% of creator fees</li></ul></div>
<table><caption>Example: one creator who charges ${inr(p.fee)}</caption><tbody><tr><th scope="row">Creator's fee</th><td class="num">${inr(p.fee)}</td></tr><tr><th scope="row">Colatch fee<span>${pct}% of the creator's fee</span></th><td class="num">${inr(p.c)}</td></tr><tr><th scope="row">GST<span>18%, on the Colatch fee only</span></th><td class="num">${inr(p.g)}</td></tr></tbody><tfoot><tr><th scope="row">You pay</th><td class="num">${inr(p.all)}</td></tr></tfoot></table></div></section>

<section class="dk cr"><div class="w s"><div><h2>Are you a creator?</h2><ul><li>You set your own rates.</li><li>You see briefs that match your work, city and language.</li><li>The brand pays before you start shooting.</li><li>Colatch never charges creators.</li></ul>
<div class="row"><a class="b au" href="/join">Join free</a><a class="b ol" href="/creator/login">Creator login</a></div></div>${pic("app-join", 922, 735, "The creator sign-up form asking what kind of work you do")}</div></section>

<section class="w s"><div class="fq"><div><h2>Common questions</h2><p style="margin-top:16px"><a href="/faq">Read all questions</a></p></div><div>${faq.map(([q, a]) => `<details><summary>${q}</summary><p class="m">${a}</p></details>`).join("")}</div></div></section>

<section class="tk"><div class="w s"><div class="f">
<figure>${pic("dharmishtha", 640, 640, "Dharmishtha Mehta")}<figcaption><b>Dharmishtha Mehta</b><span class="m">Founder</span></figcaption></figure><figure>${pic("kshitij", 640, 640, "Kshitij Mehta")}<figcaption><b>Kshitij Mehta</b><span class="m">Co-Founder</span></figcaption></figure></div>
<div><h2>Not sure what to ask for? Call us.</h2><p>Tell us about the product and the budget, and we will suggest the kind of creators that make sense. We are in Gurugram and pick up ${CO.hours.replace("Monday to Saturday, ", "Monday to Saturday from ")}.</p><div class="row"><a class="b" href="tel:${CO.tel}">${CO.phone}</a><a class="b" style="background:none;color:var(--p6)" href="/contact">Contact the team</a></div></div></div></section>`;
  return page({
    path: "/", title: "Colatch Connect: book Indian creators for your brand", desc: "Post a brief and get a shortlist of Indian creators, usually in 2 working days. Colatch handles the deal, the drafts and the creator's payment.",
    css: CSS, body, preload: '<link rel="preload" href="/site/axis.webp" as="image" type="image/webp" fetchpriority="high">',
    ld: { "@context": "https://schema.org", "@graph": [
      { "@type": "Organization", "@id": "https://colatch.com/#organization", name: "Colatch", legalName: "Colatch Media Pvt Ltd", url: "https://colatch.com", logo: `${SITE}/img/icon-512.png`, telephone: CO.tel, email: CO.mail, sameAs: ["https://www.instagram.com/colatchofficial/", "https://www.linkedin.com/company/colatch"] },
      { "@type": "WebSite", name: "Colatch Connect", url: SITE + "/", publisher: { "@id": "https://colatch.com/#organization" } },
      { "@type": "FAQPage", mainEntity: faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) }] },
  });
};
