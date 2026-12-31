// colatch.ai/ . Every product claim here is how Connect works today (lib/net/deal.ts, dealflow.ts, app/(net)/faq).
// Campaign stills and films are work Colatch the agency ran (colatch.com/work); captions say so.
import { page, pic, inr, SITE, CO } from "./shell";

export const price = (fee, pct) => { const c = Math.round((fee * pct) / 100), g = Math.round(c * 0.18); return { fee, c, g, all: fee + c + g }; };

const FAQ = (pct) => [
  ["How do brands pay?", "By bank transfer to Colatch. Our finance team records the payment with its bank reference, and the creator starts work after that."],
  ["When does a creator get paid?", "After the post is live and our team has checked it against the brief. The money goes by bank transfer and the reference number shows on the creator's earnings page."],
  ["Can I ask for changes to a draft?", "Yes. Every deal includes a set number of revision rounds, and you can see how many are left on the deal."],
  ["Is there a monthly fee?", `No. You pay the creator's fee and our ${pct}% on the bookings you approve. There is no subscription.`],
  ["What if something goes wrong?", "Either side can raise a dispute from the deal page. Our team reviews it, writes down the decision and tells both sides."],
];

// [file, widths, height/width, alt, name, brand line, YouTube id, face position]
const WALL = [
  ["jiomart-festive", [480, 720, 1064], 1.783, "A food creator holding a tray of festive desserts", "Festive reel", "JioMart", "5shddTm85mA", 58],
  ["axis", [480, 714], 1.785, "Ankit Bhatia holding an Axis Bank card", "Ankit Bhatia", "Axis Bank", "XVh0sz0d2D8", 52],
  ["jiomart-fashion", [480, 720, 1064], 1.783, "A creator styling an outfit beside a mirror", "Fashion reel", "JioMart", "MafS7xleWIU", 50],
  ["wow", [480, 710], 1.173, "Binda Rawal carrying a tray of food", "Binda Rawal", "Wow Meals", "ZubcihgOEcE", 55],
  ["jiomart-tech", [480, 720, 1064], 1.783, "A creator demonstrating a gadget", "Gadget reel", "JioMart", "afEk4Pls620", 52],
];
const RAIL = [
  ["majesty", null, 1400, 787, "Stefy Patel smiling on a bed in a Majesty Mattress film", "Majesty Mattress", "with Stefy Patel, 2024", "ZWW8MDxGRsA", "wide"],
  ["realme", [480, 714], 714, 1274, "A hand pointing at the back of a Realme phone", "Realme", "28 reels across cities", "pbs-DOaLNN0", ""],
  ["sbi", [480, 714], 714, 1274, "An animated character in a blue India shirt on an SBI set", "SBI", "with Being Suku, 2024", "ODXzi85HXl0", ""],
  ["jimny-snow", [480, 714], 714, 1274, "A yellow Jimny parked in snow", "Jimny", "Creator reel", "_xULsos-7cY", ""],
  ["jimny", [480, 714], 714, 1274, "A person walking at night, lit from behind", "Jimny", "Creator reel", "7bzdhbRSJXs", ""],
];
const srcs = (n, ws) => (ws ? `src="/site/${n}-${ws[ws.length - 1]}.webp" srcset="${ws.map((w) => `/site/${n}-${w}.webp ${w}w`).join(",")}"` : `src="/site/${n}.webp"`);
const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16l13-8z"/></svg>';
const STAR = `<svg class="star" viewBox="0 0 200 200" aria-hidden="true"><defs><linearGradient id="fo" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#B8801F"/><stop offset=".3" stop-color="#E8B84B"/><stop offset=".55" stop-color="#F6DC8A"/><stop offset=".7" stop-color="#FBEFC7"/><stop offset="1" stop-color="#D9A93A"/></linearGradient></defs><path fill="url(#fo)" d="M100 0C106 62 138 94 200 100 138 106 106 138 100 200 94 138 62 106 0 100 62 94 94 62 100 0Z"/></svg>`;
const IDEAS = [
  ["Festive food reel", "2 food creators in Mumbai for a festive sweets launch. Hindi, 50K+ followers, 1 reel each."],
  ["Store opening", "A lifestyle creator in Pune for our store opening on a weekend. Marathi and Hindi, 1 reel and 3 stories."],
  ["App launch", "3 finance educators for a new savings app. English and Hindi, YouTube Shorts and Instagram."],
];
const logo = (n, e, t, w) => `<li style="--l:url(/site/${n}.${e});width:${w}px"><span class="v">${t}</span></li>`;

const CSS = `
.v{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.hero{position:relative;display:grid;grid-template-columns:minmax(0,41fr) minmax(0,59fr);height:clamp(600px,calc(100svh - 129px),980px);padding-left:var(--g);overflow:clip}
.hero .tx{align-self:center;padding:24px clamp(24px,4vw,64px) 24px 0}.hero h1{font-size:clamp(46px,5.5vw,92px);line-height:.98;letter-spacing:-.055em}
.hero p{font-size:19px;line-height:1.55;max-width:30em;margin:26px 0 34px;color:var(--on2)}
.wall{display:flex;gap:6px;height:100%;position:relative}
.wall [data-v]{all:unset;box-sizing:border-box;position:relative;flex:1 1 0;min-width:0;overflow:hidden;cursor:pointer;background:var(--p7);transition:flex-grow .9s cubic-bezier(.2,.8,.2,1)}
.wall [data-v][aria-pressed=true]{flex-grow:6.4}
.wall [data-v]:focus-visible{outline:3px solid #fff;outline-offset:-6px}
.wall img{position:absolute;top:0;left:50%;height:100%;width:var(--iw,36vw);max-width:none;transform:translateX(-50%);object-position:var(--x) 22%;transition:scale 1.4s cubic-bezier(.2,.8,.2,1);scale:1.06}
.wall [data-v][aria-pressed=true] img{scale:1}
.wall [data-v]::after{content:"";position:absolute;inset:0;background:var(--p9);opacity:.5;transition:opacity .6s}.wall [data-v]:hover::after{opacity:.2}
.wall [data-v][aria-pressed=true]::after{opacity:1!important;background:linear-gradient(to bottom,transparent 58%,rgba(46,27,54,.92))}
.wall .sl{position:absolute;z-index:1;left:50%;bottom:28px;writing-mode:vertical-rl;rotate:180deg;translate:-50% 0;font-size:16px;font-weight:500;white-space:nowrap;transition:opacity .3s}
.wall [data-v][aria-pressed=true] .sl{opacity:0}
.wall .cp{position:absolute;z-index:1;left:28px;bottom:26px;display:flex;align-items:center;gap:16px;opacity:0;white-space:nowrap;transition:opacity .3s;font-size:16px;line-height:1.35}
.wall [data-v][aria-pressed=true] .cp{opacity:1;transition:opacity .6s .45s}.wall .cp b{display:block;font-weight:700;font-size:22px}
.pl{flex:none;width:60px;height:60px;border-radius:50%;background:#fff;display:grid;place-items:center;transition:scale .25s}.pl svg{width:22px;fill:var(--p9);margin-left:3px}button:hover .pl,button:focus-visible .pl{scale:1.1}
.pz{position:absolute;z-index:2;right:16px;top:16px;width:44px;height:44px;border:0;border-radius:50%;background:rgba(46,27,54,.72);cursor:pointer;display:grid;place-items:center}.pz svg{width:16px;fill:#fff}.pz .b2,.pz[aria-pressed=true] .b1{display:none}.pz[aria-pressed=true] .b2{display:block}
@media(prefers-reduced-motion:no-preference){.js .wall [data-v]:not(:first-child){animation:up 1s cubic-bezier(.2,.8,.2,1) both}.js .wall [data-v]:nth-child(2){animation-delay:.08s}.js .wall [data-v]:nth-child(3){animation-delay:.16s}.js .wall [data-v]:nth-child(4){animation-delay:.24s}.js .wall [data-v]:nth-child(5){animation-delay:.32s}}
@keyframes up{from{clip-path:inset(100% 0 0)}to{clip-path:inset(0)}}
.lg2{display:flex;flex-wrap:wrap;align-items:center;gap:24px clamp(28px,4vw,56px);padding-block:40px;border-bottom:1px solid var(--p1)}
.lg2 p{flex:0 1 190px;font-size:15px;line-height:1.4}.lg2 ul{flex:1;display:flex;flex-wrap:wrap;gap:20px 40px;align-items:center;justify-content:space-between}
.lg2 li{height:34px;background:var(--p6);-webkit-mask:var(--l) center/contain no-repeat;mask:var(--l) center/contain no-repeat;position:relative}
.big{font-size:clamp(38px,5.4vw,84px);line-height:1;letter-spacing:-.055em}
.cmp label{display:block;font-size:19px;color:var(--ink2);margin-bottom:20px}
.cmp textarea{display:block;width:100%;border:0;border-bottom:2px solid var(--p7);border-radius:0;padding:0 0 20px;font:300 clamp(28px,4.3vw,64px)/1.16 U,sans-serif;letter-spacing:-.045em;color:var(--p7);background:none;resize:none;height:3.9em;outline:0;caret-color:var(--p6)}
.cmp textarea::placeholder{color:#8A6E96;opacity:1}.cmp textarea:focus{border-color:var(--p9);box-shadow:0 2px 0 var(--p9)}
.cmp .ro{display:flex;flex-wrap:wrap;gap:14px 24px;justify-content:space-between;align-items:center;margin-top:24px}.cmp .id{display:flex;flex-wrap:wrap;gap:8px 10px;align-items:center}
.cmp .id button{font:inherit;font-size:16px;min-height:44px;padding:0 16px;border:1px solid var(--p2);border-radius:4px;background:none;color:var(--p6);cursor:pointer}.cmp .id button:hover{border-color:var(--p6)}
.wrk{padding-bottom:0}.hh{display:flex;gap:24px 48px;align-items:end;justify-content:space-between;margin-bottom:44px}.hh .big{max-width:11em}
.ar{display:flex;gap:8px;flex:none}.ar button{width:56px;height:56px;border-radius:50%;border:1px solid #8A6E96;background:none;cursor:pointer;display:grid;place-items:center;transition:background .2s}.ar button:hover{background:var(--p7)}.ar svg{width:20px;stroke:#fff;fill:none;stroke-width:1.6}
.rail{display:flex;gap:16px;overflow-x:auto;scroll-snap-type:x proximity;scroll-padding-inline:var(--g);padding-inline:var(--g);scrollbar-width:none;--rh:clamp(400px,46vw,700px)}.rail::-webkit-scrollbar{display:none}
.rail li{flex:none;scroll-snap-align:start}.rail button{all:unset;display:block;position:relative;cursor:pointer;overflow:hidden;height:var(--rh);aspect-ratio:9/16;background:var(--p7)}.rail .wide button{aspect-ratio:16/10.5}
.rail button:focus-visible{outline:3px solid #fff;outline-offset:-6px}.rail img{width:100%;height:100%;transition:scale 1.1s cubic-bezier(.2,.8,.2,1)}.rail button:hover img{scale:1.04}
.rail .pl{position:absolute;left:24px;bottom:24px}.rail p{padding-top:14px;line-height:1.4}.rail b{display:block;font-weight:700}
.led{padding-block:clamp(56px,6vw,88px) clamp(56px,7vw,104px)}.led li{display:flex;justify-content:space-between;align-items:baseline;gap:20px;border-bottom:1px solid #543661;padding:clamp(14px,1.5vw,22px) 0;font-weight:300;font-size:clamp(30px,4.6vw,68px);letter-spacing:-.05em;line-height:1.1}.led li:first-child{border-top:1px solid #543661}.led li span{font-size:clamp(17px,1.6vw,24px);letter-spacing:-.01em;font-weight:400}.led p{padding-top:24px}
.st{display:grid;grid-template-columns:minmax(0,4fr) minmax(0,7fr);gap:28px clamp(32px,6vw,96px);padding-block:clamp(36px,4vw,56px);border-top:1px solid var(--p2);align-items:center}.st:last-child{padding-bottom:0}
.st h3{font-weight:300;font-size:clamp(28px,2.9vw,42px);letter-spacing:-.045em;line-height:1.1}.st p{margin-top:14px;max-width:30em}.st .i{background:var(--p7);padding:clamp(20px,4.4vw,64px)}.st .i img{width:100%;background:#fff}.st .n img{max-width:460px;margin-inline:auto}
.tl li{display:grid;grid-template-columns:190px 1fr;gap:20px;padding:20px 0;border-bottom:1px solid var(--p2);font-size:19px}.tl li:first-child{border-top:1px solid var(--p2)}.tl b{font-weight:500;color:var(--p7)}
.how{background:var(--p0)}.how .big{margin-bottom:clamp(36px,4vw,60px)}
.pr{display:grid;grid-template-columns:minmax(0,6fr) minmax(0,6fr);gap:48px clamp(40px,7vw,110px);align-items:start}
.pr output{display:block;font-weight:300;font-size:clamp(64px,9.4vw,148px);line-height:1;letter-spacing:-.065em;color:var(--p7);margin:8px 0 28px -.03em;font-variant-numeric:tabular-nums;font-family:U,R,sans-serif}
.pr label{display:flex;justify-content:space-between;font-size:17px;margin-bottom:6px}.pr input{width:100%;height:44px;accent-color:var(--p6);cursor:pointer;margin:0}
.pr table{width:100%;border-collapse:collapse}.pr th,.pr td{text-align:left;font-weight:400;padding:17px 0;border-top:1px solid var(--p2);font-size:19px}.pr td{text-align:right;font-weight:500}.pr th span{color:var(--ink2);font-size:16px;display:block}
.pr .p{max-width:32em;margin:22px 0 40px}.pr .q{margin-top:22px}
.cr{background:var(--p7);position:relative;overflow:clip}.cr .w{position:relative;padding-block:clamp(88px,12vw,190px)}.cr h2{max-width:9em}.cr ul{margin:32px 0 40px;max-width:30em;font-size:19px}.cr li{padding:14px 0;border-top:1px solid #6A4A78}.cr li:last-child{border-bottom:1px solid #6A4A78}
.star{position:absolute;right:-9vw;top:50%;width:min(68vw,1000px);translate:0 -50%;pointer-events:none}
@supports(animation-timeline:view()){@media(prefers-reduced-motion:no-preference){.star{animation:sp linear both;animation-timeline:view()}@keyframes sp{from{rotate:-50deg;scale:.55}to{rotate:40deg;scale:1.12}}}}
.cr .b{background:#fff;color:var(--p9);border-color:#fff}.cr .b:hover{background:var(--p1)}.cr .b.ol{background:none;color:#fff;border-color:#B4A0BD}
.fq{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:32px clamp(32px,6vw,96px)}
.fq details{border-top:1px solid var(--p2)}.fq details:last-of-type{border-bottom:1px solid var(--p2)}.fq summary{cursor:pointer;list-style:none;display:flex;justify-content:space-between;gap:20px;padding:22px 0;font-size:21px;line-height:1.35;color:var(--p7)}.fq summary::-webkit-details-marker{display:none}
.fq summary::after{content:"+";font-weight:300;font-size:30px;line-height:1}.fq [open] summary::after{content:"–"}.fq details p{padding:0 40px 24px 0;max-width:38em}
.tk{display:grid;grid-template-columns:repeat(2,minmax(0,1fr)) minmax(0,2fr);background:var(--p0)}.tk figure{position:relative}.tk figure img{width:100%;height:100%;aspect-ratio:4/5}.tk figcaption{position:absolute;inset:auto 0 0;padding:70px 20px 18px;color:#fff;background:linear-gradient(to bottom,transparent,rgba(46,27,54,.9))}
.tk>div{align-self:center;padding:40px var(--g) 40px clamp(28px,5vw,88px)}.tk>div p{margin:20px 0 30px;max-width:30em}
dialog{border:0;padding:0;margin:auto;background:var(--p9);color:#fff;width:min(94vw,calc((100dvh - 120px)*var(--r,.5625)));max-width:none;max-height:none;overflow:hidden}dialog::backdrop{background:rgba(31,21,36,.9)}
dialog iframe{display:block;width:100%;aspect-ratio:var(--r,.5625);border:0;background:#000}dialog div{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:6px 8px 6px 16px;font-size:15px}dialog button{font:500 16px U,sans-serif;min-height:44px;padding:0 14px;background:none;border:0;color:#fff;cursor:pointer}
@media(max-width:900px){.hero{grid-template-columns:minmax(0,1fr);height:auto;padding:0}.hero .tx{padding:28px var(--g) 36px}.wall{height:min(128vw,76svh)}.wall img{--iw:74vw}.wall [data-v][aria-pressed=true]{flex-grow:7.5}.wall{gap:4px}.wall .sl{bottom:20px;font-size:14px}
.lg2 p{flex-basis:100%}.st,.pr,.fq{grid-template-columns:minmax(0,1fr)}.tk{grid-template-columns:1fr 1fr}.tk>div{grid-column:1/-1;padding:48px var(--g) 64px}.star{right:-22vw;top:31vw;width:78vw}.cr .w{padding-top:80vw}}
@media(max-width:560px){.hero p{font-size:18px;margin:20px 0 26px}.wall .cp{left:16px;bottom:18px;gap:12px}.pl{width:52px;height:52px}.lg2 li{height:26px;scale:.86;transform-origin:left}.lg2 ul{gap:18px 24px;justify-content:flex-start}.ar{display:none}.rail .wide button{aspect-ratio:1/1.2}.tl li{grid-template-columns:1fr;gap:2px}.st .i:not(.n) img{height:170px;object-position:0 0}.cmp textarea{height:5.9em}.cmp .b{width:100%}}
`;

const JS = `document.documentElement.classList.add("js");(()=>{const $=(q,r=document)=>r.querySelector(q),A=(q,r=document)=>[...r.querySelectorAll(q)],w=$(".wall"),B=A("button[data-v]",w),z=$(".pz"),d=$("dialog"),still=matchMedia("(prefers-reduced-motion:reduce)").matches;let i=0,t,n=0,off=still;
const go=k=>{i=k;B.forEach((b,j)=>b.setAttribute("aria-pressed",j===k))},tick=()=>{clearInterval(t);if(!off)t=setInterval(()=>{if(++n>14)return stop();go((i+1)%B.length)},3800)},stop=()=>{off=true;clearInterval(t);z.setAttribute("aria-pressed","true");z.setAttribute("aria-label","Start the slideshow")};
const play=b=>{clearInterval(t);const r=b.dataset.w?1.7778:.5625;d.style.setProperty("--r",r);$("iframe",d).src="https://www.youtube-nocookie.com/embed/"+b.dataset.v+"?autoplay=1&rel=0&playsinline=1";$("a",d).href="https://www.youtube.com/watch?v="+b.dataset.v;$("iframe",d).title=b.getAttribute("aria-label");d.showModal();$("button",d).focus()};
B.forEach((b,k)=>{b.addEventListener("pointerenter",e=>{if(e.pointerType==="mouse"){clearInterval(t);go(k)}});b.addEventListener("click",()=>{if(i===k)play(b);else{stop();go(k)}})});w.addEventListener("pointerleave",tick);w.addEventListener("focusin",()=>clearInterval(t));
z.onclick=e=>{if(off){off=false;n=0;z.setAttribute("aria-pressed","false");z.setAttribute("aria-label","Pause the slideshow");tick()}else stop()};if(still)stop();else new IntersectionObserver(e=>e[0].isIntersecting?tick():clearInterval(t)).observe(w);
A(".rail button").forEach(b=>b.onclick=()=>play(b));$("button",d).onclick=()=>d.close();d.onclick=e=>{if(e.target===d)d.close()};d.addEventListener("close",()=>{$("iframe",d).removeAttribute("src");tick()});
const r=$(".rail");A(".ar button").forEach((b,k)=>b.onclick=()=>r.scrollBy({left:(k?1:-1)*innerWidth*.6,behavior:still?"auto":"smooth"}));
const x=$("#need");A(".id button").forEach(b=>b.onclick=()=>{x.value=b.dataset.t;x.focus()});
const f=$("#fee"),P=+f.dataset.p,m=v=>"\\u20b9"+v.toLocaleString("en-IN"),c=()=>{const v=+f.value,a=Math.round(v*P/100),g=Math.round(a*.18);$("#o").textContent=m(v+a+g);$("#c1").textContent=$("#c0").textContent=m(v);$("#c2").textContent=m(a);$("#c3").textContent=m(g);f.setAttribute("aria-valuetext",m(v))};f.oninput=c;c()})()`;

export const homeHtml = ({ pct = 15 } = {}) => {
  const p = price(20000, pct), faq = FAQ(pct);
  const body = `
<section class="dk hero"><div class="tx"><h1>Book the right creators for your brand.</h1>
<p>Tell us who you need. The Colatch team sends you a shortlist, usually in 2 working days, and looks after the deal, the drafts and the payment.</p>
<div class="row"><a class="b au" href="/brief">Post a brief</a><a class="b ol" href="/join">Join as a creator</a></div></div>
<div class="wall" role="group" aria-label="Creators from our campaigns">${WALL.map(([n, ws, r, alt, who, brand, v, x], i) => `<button type="button" data-v="${v}"${n === "wow" ? ' data-w="1"' : ""} aria-pressed="${i === 0}" aria-label="${who} for ${brand}, play film" style="--x:${x}%"><img ${srcs(n, ws)} sizes="(max-width:900px) 74vw, 36vw" width="${ws[ws.length - 1]}" height="${Math.round(ws[ws.length - 1] * r)}" alt="${alt}" ${i ? "" : 'fetchpriority="high"'}><span class="sl" aria-hidden="true">${who === "Ankit Bhatia" || who === "Binda Rawal" ? who : brand}</span><span class="cp"><span class="pl">${PLAY}</span><span><b>${who}</b>for ${brand}</span></span></button>`).join("")}<button type="button" class="pz" aria-pressed="false" aria-label="Pause the slideshow"><svg class="b1" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h5v18H5zM14 3h5v18h-5z"/></svg><svg class="b2" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3v18l15-9z"/></svg></button></div></section>

<section class="w"><div class="lg2"><p class="m">Some of the brands our agency has worked with</p><ul>${logo("sbi", "svg", "SBI", 84)}${logo("axis-bank", "webp", "Axis Bank", 124)}${logo("tanishq", "svg", "Tanishq", 108)}${logo("dream11", "svg", "Dream11", 104)}${logo("times-of-india", "svg", "The Times of India", 150)}${logo("honda", "png", "Honda", 130)}</ul></div></section>

<section class="w s"><form class="cmp" action="/brief"><label for="need">Who do you need? Write it like a WhatsApp message.</label><textarea id="need" name="need" maxlength="600" placeholder="4 Bhangra dancers in Delhi for a festive kurta launch"></textarea>
<div class="ro"><div class="id"><span class="m">Try one:</span>${IDEAS.map(([a, b]) => `<button type="button" data-t="${b}">${a}</button>`).join("")}</div><button class="b">Continue with this brief</button></div></form></section>

<section class="dk s wrk" id="work"><div class="w hh"><h2 class="big">Campaigns we have run with creators</h2><div class="ar"><button type="button" aria-label="Previous films"><svg viewBox="0 0 24 24"><path d="M20 12H4m7-7-7 7 7 7"/></svg></button><button type="button" aria-label="More films"><svg viewBox="0 0 24 24"><path d="M4 12h16m-7-7 7 7-7 7"/></svg></button></div></div>
<ul class="rail" tabindex="0" aria-label="Campaign films">${RAIL.map(([n, ws, w, h, alt, who, what, v, c]) => `<li class="${c}"><button type="button" data-v="${v}"${c ? ' data-w="1"' : ""} aria-label="${who} ${what}, play film"><img ${srcs(n, ws)}${ws ? ' sizes="(max-width:900px) 60vw, 28vw"' : ""} width="${w}" height="${h}" alt="${alt}" loading="lazy"><span class="pl">${PLAY}</span></button><p><b>${who}</b><span class="m">${what}</span></p></li>`).join("")}</ul>
<div class="w led"><ul><li>Reliance Mart<span class="m num">65 creator reels</span></li><li>Rominus<span class="m num">54 creator reels</span></li><li>Realme<span class="m num">28 creator reels</span></li><li>JioMart<span class="m num">8 creator videos</span></li></ul><p><a href="https://colatch.com/work">See all our work on colatch.com</a></p></div></section>

<section class="w s how" id="how"><h2 class="big">How a booking works</h2>
<div class="st"><div><h3>Post your brief</h3><p>Say who you need, which city, what they should post and when. The form tells you if something is missing.</p></div><div class="i">${pic("app-brief", 1514, 416, "The brief form with a festive kurta campaign typed in and a brief strength of 86")}</div></div>
<div class="st"><div><h3>Pick from your shortlist</h3><p>Our team reads every brief and sends you creators who fit, each with a price. Creators see only the campaign. Your budget, name and phone number stay with us.</p></div><div class="i n">${pic("app-creators", 820, 576, "The preview of a brief as creators will see it, without budget or contact details")}</div></div>
<div class="st"><div><h3>Approve the work</h3><p>Everything after that happens on one deal page, so nobody has to dig through chats for the latest version.</p></div><ul class="tl"><li><b>You pay Colatch</b><span class="m">By bank transfer, before the creator starts.</span></li><li><b>You review the draft</b><span class="m">Approve it, or say what to change.</span></li><li><b>The creator posts</b><span class="m">We open the live link and check it against the brief.</span></li><li><b>We pay the creator</b><span class="m">By bank transfer, with the reference on record.</span></li></ul></div></section>

<section class="w s" id="pricing"><div class="pr"><div><h2 class="big">What it costs</h2><p class="p">You pay the creator's fee, plus ${pct}% to Colatch for finding them and running the deal. Posting a brief is free.</p>
<label for="fee"><span>If the creator charges</span><b class="num" id="c0" style="font-weight:500">${inr(p.fee)}</b></label><input id="fee" type="range" min="5000" max="200000" step="1000" value="20000" data-p="${pct}"></div>
<div><p class="m">You pay</p><output id="o" for="fee">${inr(p.all)}</output><table><tbody><tr><th scope="row">Creator's fee</th><td class="num" id="c1">${inr(p.fee)}</td></tr><tr><th scope="row">Colatch fee, ${pct}%</th><td class="num" id="c2">${inr(p.c)}</td></tr><tr><th scope="row">GST, 18% on the Colatch fee only</th><td class="num" id="c3">${inr(p.g)}</td></tr></tbody></table><p class="m sm q">Book the same creator again and our fee is 12%. A shortlist in 6 working hours adds 5% of creator fees.</p></div></div></section>

<section class="dk cr">${STAR}<div class="w"><h2 class="big">Are you a creator? Get paid for what you do.</h2><ul><li>You set your own rates.</li><li>You see briefs that match your work, city and language.</li><li>The brand pays before you start shooting.</li><li>Colatch never charges creators.</li></ul><div class="row"><a class="b" href="/join">Join free</a><a class="b ol" href="/creator/login">Creator login</a></div></div></section>

<section class="w s"><div class="fq"><div><h2 class="big">Common questions</h2><p style="margin-top:20px"><a href="/faq">Read all questions</a></p></div><div>${faq.map(([q, a]) => `<details><summary>${q}</summary><p class="m">${a}</p></details>`).join("")}</div></div></section>

<section class="tk"><figure>${pic("dharmishtha", 640, 640, "Portrait of Dharmishtha Mehta")}<figcaption><b>Dharmishtha Mehta</b>Founder</figcaption></figure><figure>${pic("kshitij", 640, 640, "Portrait of Kshitij Mehta")}<figcaption><b>Kshitij Mehta</b>Co-Founder</figcaption></figure>
<div><h2>Not sure what to ask for? Call us.</h2><p>Tell us about the product and the budget, and we will suggest the kind of creators that make sense. We are in Gurugram and pick up Monday to Saturday, 10 am to 7 pm.</p><div class="row"><a class="b" href="tel:${CO.tel}">${CO.phone}</a><a class="b" style="background:none;color:var(--p6)" href="/contact">Contact the team</a></div></div></section>
<dialog aria-label="Campaign film"><iframe title="Campaign film" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe><div><a href="https://www.youtube.com/@Colatchentertainment" target="_blank" rel="noopener">Watch on YouTube</a><button type="button">Close</button></div></dialog>`;
  return page({
    path: "/", title: "Colatch Connect: book Indian creators for your brand", desc: "Post a brief and get a shortlist of Indian creators, usually in 2 working days. Colatch handles the deal, the drafts and the creator's payment.",
    css: CSS, body, preload: '<link rel="preload" as="image" type="image/webp" fetchpriority="high" href="/site/jiomart-festive-720.webp" imagesrcset="/site/jiomart-festive-480.webp 480w,/site/jiomart-festive-720.webp 720w,/site/jiomart-festive-1064.webp 1064w" imagesizes="(max-width:900px) 74vw, 36vw">', script: `<script>${JS}</script>`,
    ld: { "@context": "https://schema.org", "@graph": [
      { "@type": "Organization", "@id": "https://colatch.com/#organization", name: "Colatch", legalName: "Colatch Media Pvt Ltd", url: "https://colatch.com", logo: `${SITE}/img/icon-512.png`, telephone: CO.tel, email: CO.mail, sameAs: ["https://www.instagram.com/colatchofficial/", "https://www.linkedin.com/company/colatch"] },
      { "@type": "WebSite", name: "Colatch Connect", url: SITE + "/", publisher: { "@id": "https://colatch.com/#organization" } },
      { "@type": "FAQPage", mainEntity: faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) }] },
  });
};
