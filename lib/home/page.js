// colatch.ai homepage. Plain HTML on purpose: no React, no framework script, two 6 KB fonts, WebP photos.
// Served by app/route.js. Every claim here is how Connect works today (lib/net/deal.ts, dealflow.ts, app/(net)/faq).
const T = { ink: "#0b0b0c", gold: "#c8962e" };
const inr = (n) => "₹" + n.toLocaleString("en-IN");
const img = (n, sizes, attrs) => `<img src="/home/${n}-1344.webp" srcset="/home/${n}-640.webp 640w,/home/${n}-960.webp 960w,/home/${n}-1344.webp 1344w" sizes="${sizes}" width="1344" height="895" ${attrs}>`;

const EXAMPLE = "4 Bhangra dancers in Delhi for a festive kurta launch. Punjabi speaking, 50K+ followers.";

// One sample deal runs through the whole page, so every amount below comes from the same sum.
export const price = (fee, pct) => { const c = Math.round((fee * pct) / 100), g = Math.round(c * 0.18); return { fee, c, g, all: fee + c + g }; };
const CREATORS = [["Bhangra dancer", "Delhi, Punjabi, 82K followers", 18000], ["Bhangra duo", "Delhi, Hindi and Punjabi, 1.4L followers", 24000], ["Folk dancer", "Delhi, Punjabi, 56K followers", 15000]];

// The weave: who moves, and what they do. 0 brand, 1 creator, 2 Colatch.
const WHO = ["Brand", "Creator", "Colatch"];
const MOVES = [
  [0, "Approves the creator and the price"],
  [1, "Accepts the terms"],
  [0, `Pays ${inr(21186)}`],
  [2, "Records it with the bank reference. Now work begins"],
  [1, "Shoots, and sends a draft"],
  [0, "Asks for one change"],
  [1, "Sends it again"],
  [0, "Approves the draft"],
  [1, "Posts it, and shares the link"],
  [2, "Checks the live post against the brief"],
];
const ROW = 104;
function weave(xs) {
  let d = `M${xs[MOVES[0][0]]} 0`;
  MOVES.forEach(([lane], i) => {
    const y = i * ROW, x = xs[lane], next = MOVES[i + 1];
    d += `V${y + 60}`;
    if (next) { const nx = xs[next[0]], ny = (i + 1) * ROW + 6; d += `C${x} ${y + 98} ${nx} ${y + 70} ${nx} ${ny}`; }
  });
  return d + `V${MOVES.length * ROW + 80}`;
}
const thread = (cls, vb, d) => `<svg class="th ${cls}" viewBox="${vb}" preserveAspectRatio="none" aria-hidden="true"><path d="${d}"/><path class="tw" d="${d}"/></svg>`;

const FAQ = [
  ["How do brands pay?", "By bank transfer to Colatch. Our finance team records each payment with its bank reference, and the price for that creator is locked from then on."],
  ["When does a creator get paid?", "After the post is live and our team has checked it against the brief. The payout goes by bank transfer, and the reference shows on the creator's earnings page."],
  ["Can a brand ask for changes?", "Yes. Each deal includes a set number of revision rounds, shown on the deal. If the brand doesn't reply within the review window, the draft is approved automatically."],
  ["What if something goes wrong?", "Either side can raise a dispute from the deal. Our team reviews it, writes down the outcome and tells both sides."],
];

const CSS = `
@font-face{font-family:D;src:url(/home/diodrum-Regular.woff2) format("woff2");font-weight:400;font-display:swap}
@font-face{font-family:D;src:url(/home/diodrum-Medium.woff2) format("woff2");font-weight:500;font-display:swap}
@view-transition{navigation:auto}
:root{color-scheme:light;--g:max(20px,calc((100vw - 1360px)/2));--t:clamp(5px,.52vw,9px);--w:min(66vw,138svh,1300px);--rail:calc(var(--g) + var(--t)/2)}
*{box-sizing:border-box;margin:0;min-width:0}
html{scroll-behavior:smooth;-webkit-text-size-adjust:100%}
body{font:400 17px/1.5 D,system-ui,sans-serif;color:${T.ink};background:#fff;overflow-x:clip;-webkit-font-smoothing:antialiased}
a{color:inherit}img{display:block;height:auto}
h1,h2{font-weight:500;letter-spacing:-.035em;line-height:.96;text-wrap:balance}
h2{font-size:clamp(38px,5.4vw,84px)}
:focus-visible{outline:3px solid currentColor;outline-offset:4px}
.num{font-variant-numeric:tabular-nums lining-nums;white-space:nowrap}
.b{flex:none;white-space:nowrap;display:inline-flex;align-items:center;min-height:52px;padding:0 26px;background:${T.ink};color:#fff;border:1px solid ${T.ink};font:500 17px/1 D,sans-serif;text-decoration:none;cursor:pointer;transition:background .2s,color .2s}
.b:hover{background:#fff;color:${T.ink}}
.b.w{background:#fff;color:${T.ink};border-color:#fff}.b.w:hover{background:transparent;color:#fff}
.skip{position:absolute;left:-999px;z-index:9;background:#fff;padding:12px}.skip:focus{left:12px;top:12px}
.th{position:absolute;overflow:visible;fill:none;stroke:currentColor;stroke-width:var(--t);pointer-events:none}
.th path{vector-effect:non-scaling-stroke;stroke-linejoin:round}
.th .tw{stroke:#4b4b50;stroke-width:calc(var(--t)*.7);stroke-dasharray:1 3}
.dark .th .tw{stroke:#b4b4b9}

header{position:absolute;inset:0 0 auto;z-index:3;display:flex;align-items:center;gap:28px;padding:22px var(--g)}
header img{width:132px}
header nav{margin-left:auto;display:flex;gap:28px;align-items:center}
header a{text-decoration:none;white-space:nowrap}nav a{padding:12px 0;border-bottom:1px solid transparent}nav a:hover{border-color:currentColor}

.hero{position:relative;min-height:clamp(640px,100svh,1100px);display:flex;align-items:center;padding:104px var(--g) 56px}
.hero>img{position:absolute;right:0;bottom:0;width:var(--w)}
.hero>div{position:relative;z-index:1;width:min(560px,46vw)}
h1{font-size:clamp(60px,8.7vw,152px);line-height:.86;letter-spacing:-.05em;margin-left:-.05em;white-space:nowrap}
.lead{font-size:clamp(18px,1.45vw,22px);line-height:1.42;max-width:25em;margin:28px 0 34px}
.brief label{display:block;font-weight:500;margin-bottom:10px}
.brief textarea{display:block;width:100%;height:112px;resize:none;border:1px solid ${T.ink};border-radius:0;background:#fff;color:inherit;padding:16px 18px;font:400 18px/1.45 D,sans-serif}
.brief textarea::placeholder{color:#5d5d62;opacity:1}
.brief textarea:focus{outline:3px solid ${T.ink};outline-offset:-1px}
.read{display:grid;grid-template-columns:1.25fr 1fr 1fr 1fr;border:1px solid ${T.ink};border-top:0;background:#fff}
.read div{padding:10px 12px 11px;border-left:1px solid #d9d9dc}.read div:first-child{border:0;padding-left:18px}
.read dt{font-size:14px;color:#5d5d62}.read dd{font-weight:500;min-height:1.5em;overflow-wrap:anywhere;line-height:1.3}
.read dd.in{animation:in .45s cubic-bezier(.2,.7,.25,1)}
@keyframes in{from{transform:translateY(-14px);opacity:0}}
.go{display:flex;align-items:center;gap:20px;margin-top:16px}.go p{font-size:15px;line-height:1.4;color:#4c4c51}

.list{position:relative;padding:clamp(150px,17vw,270px) var(--g) clamp(90px,10vw,160px) calc(var(--g) + clamp(44px,8.5vw,136px))}
.th.a{top:0;left:var(--rail);width:calc(100vw - var(--rail) - .4684*var(--w));height:clamp(140px,16vw,250px)}
.rail{position:absolute;left:var(--rail);width:1px;top:clamp(139px,15.95vw,249px);bottom:0}
.rail .th{inset:0;width:1px;height:100%}
.two{display:grid;grid-template-columns:minmax(0,7fr) minmax(0,5fr);gap:24px 64px;align-items:end;margin-bottom:clamp(36px,5vw,72px)}
.two p{font-size:19px;max-width:30em}
fieldset{border:0;padding:0}
.c{display:grid;grid-template-columns:28px minmax(0,1.5fr) repeat(3,minmax(0,.62fr)) minmax(0,.9fr);gap:8px 20px;align-items:center;padding:22px 0;border-top:1px solid ${T.ink};cursor:pointer}
.c input{appearance:none;width:24px;height:24px;border:1px solid ${T.ink};margin:0;cursor:pointer;display:grid;place-items:center}
.c input:checked{background:${T.ink}}.c input:checked::after{content:"";width:12px;height:6px;border:solid #fff;border-width:0 0 2px 2px;transform:translateY(-2px) rotate(-45deg)}
.c b{display:block;font-weight:500;font-size:clamp(21px,1.9vw,28px);line-height:1.15;letter-spacing:-.02em}.c small,.sum small{font-size:15px;color:#4c4c51}
.c span{text-align:right}.c span small{display:block}
.c .all{font-weight:500;font-size:clamp(23px,2.3vw,34px);letter-spacing:-.03em}
.c:not(:has(:checked)) span{color:#66666b}
.sum{display:flex;justify-content:space-between;align-items:baseline;gap:20px;border-top:3px solid ${T.ink};padding-top:18px}
.sum output{flex:none;font-weight:500;font-size:clamp(34px,4.4vw,68px);letter-spacing:-.045em;line-height:1}

.dark{background:#000;color:#fff}
.moves{position:relative;padding:0 var(--g)}
.moves .rail{top:0;bottom:auto;height:clamp(300px,31vw,470px)}
.head{position:relative}.moves .head .rail{left:calc(var(--t)/2)}
.line{position:absolute;left:0;right:0;bottom:calc(var(--t)/-2);height:var(--t);background:${T.ink}}
.moves .two{padding:clamp(90px,10vw,160px) 0 0 clamp(44px,8.5vw,136px);height:clamp(300px,31vw,470px);align-content:start;margin:0}
.moves .two p{color:#c9c9cd}
.weave{position:relative;height:${MOVES.length * ROW + 80}px;list-style:none;padding:0}
.weave .th{inset:0 0 0 calc(var(--t)/2);width:100%;height:100%}.weave .m{display:none}
.weave li{position:absolute;width:31%;padding:2px 12px 0 clamp(18px,2vw,30px);line-height:1.3;font-size:clamp(17px,1.5vw,21px)}
.weave b{display:block;font-weight:400;font-size:15px;color:#a5a5aa}
.weave .l1{left:33.333%}.weave .l2{left:66.666%}

.paid{position:relative;padding:0 var(--g) clamp(90px,10vw,150px)}
.paid .turn{position:relative;height:clamp(360px,37vw,600px)}
.paid .th{left:0;top:0;width:calc(66.666% + var(--t)/2);height:100%}
.paid .fig{position:absolute;left:-.04em;bottom:.2em;font-weight:500;font-size:clamp(84px,18.4vw,264px);line-height:.74;letter-spacing:-.065em}
.paid .th.m,.line{display:none}
.dot{position:absolute;left:0;bottom:0;width:calc(var(--t)*3);height:calc(var(--t)*3);border-radius:50%;background:${T.gold};transform:translate(-20%,50%)}
.paid .two{margin:48px 0 0;align-items:start}.paid .two h2{font-size:clamp(30px,3.4vw,54px);line-height:1}

.seat{position:relative;overflow:hidden;min-height:min(66.6vw,1000px);display:flex;align-items:center}
.seat>img{position:absolute;right:0;bottom:0;width:100%;height:100%;object-fit:cover;object-position:70% 70%}
.seat>div{position:relative;width:min(560px,48vw);margin-left:var(--g);padding:90px 0 200px}
.seat p{font-size:19px;color:#d6d6da;margin:26px 0 32px;max-width:27em}

.cost{padding:clamp(90px,10vw,160px) var(--g);display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:clamp(70px,9vw,130px) 64px}
.cost dl div{display:flex;justify-content:space-between;align-items:baseline;gap:24px;border-top:1px solid ${T.ink};padding:18px 0 22px}
.cost dt{font-size:19px;max-width:22em}.cost dt small{display:block;font-size:15px;color:#4c4c51}
.cost dd{flex:none;font-weight:500;font-size:clamp(32px,4.2vw,64px);line-height:1;letter-spacing:-.045em}
details{border-top:1px solid ${T.ink}}summary{cursor:pointer;list-style:none;padding:20px 0;font-weight:500;font-size:21px;letter-spacing:-.015em;display:flex;justify-content:space-between;gap:20px}
summary::-webkit-details-marker{display:none}summary::after{content:"+";font-weight:400;font-size:28px;line-height:1}details[open] summary::after{content:"\\2013"}
details p{padding:0 48px 26px 0;max-width:40em}

footer{padding:clamp(80px,9vw,140px) var(--g) 36px}
footer h2{font-size:clamp(52px,10.4vw,176px);line-height:.88;letter-spacing:-.055em;margin-left:-.04em}
footer .go{margin:40px 0 clamp(80px,10vw,150px);gap:14px;flex-wrap:wrap}
footer .b.o{background:transparent;color:#fff;border-color:#77777b}footer .b.o:hover{background:#fff;color:#000}
.base{display:flex;flex-wrap:wrap;gap:12px 30px;align-items:center;border-top:1px solid #3a3a3e;padding-top:26px;font-size:15px}
.base img{width:120px;margin-right:auto}.base a{text-decoration:none;padding:10px 0}.base a:hover{text-decoration:underline;text-underline-offset:4px}

/* The thread draws itself as you scroll: CSS only, off the main thread. Browsers without it show the finished thread. */
@supports (animation-timeline:view()){@media (prefers-reduced-motion:no-preference){
.th{animation:draw linear both;animation-timeline:view(block 0% 20%);animation-range:entry-crossing 0% entry-crossing 100%}
@keyframes draw{from{clip-path:inset(-2px -40px 100%)}to{clip-path:inset(-2px -40px -20px)}}
.weave li{animation:up linear both;animation-timeline:view();animation-range:entry 20% cover 32%}@keyframes up{from{translate:0 22px}}
.line{transform-origin:0;animation:run linear both;animation-timeline:view();animation-range:cover 12% cover 26%}@keyframes run{from{transform:scaleX(0)}}
.dot{animation:pop linear both;animation-timeline:view();animation-range:cover 22% cover 32%}@keyframes pop{from{scale:0}}
}}
@media (prefers-reduced-motion:reduce){html{scroll-behavior:auto}*{animation:none!important;transition:none!important}}

@media (min-width:821px) and (max-height:760px){.hero{padding-block:88px 32px}.brief textarea{height:88px}.lead{margin:20px 0 22px}}
@media (max-width:820px){
:root{--w:128vw}
body{font-size:16px}header{padding-block:14px}header img{width:112px}header nav{gap:18px}.hide{display:none}
.hero{display:block;min-height:0;padding:96px var(--g) 0}.hero>div{width:auto}
h1{font-size:min(21vw,120px)}.lead{margin:20px 0 24px}
.brief textarea{height:132px}.read{grid-template-columns:1fr 1fr}.read div:nth-child(3){border-left:0;padding-left:18px}.read div:nth-child(n+3){border-top:1px solid #d9d9dc}
.go{gap:16px}
.hero>img{position:relative;right:auto;left:calc(-28vw - var(--g));margin-top:12px;max-width:none}
.th.a{left:var(--rail);width:calc(40vw - var(--rail));height:140px}.rail{top:139px}
.list{padding:170px var(--g) 80px calc(var(--g) + 34px)}
.two{grid-template-columns:1fr;gap:20px}.two p,.seat p{font-size:17px}
.c{grid-template-columns:28px 1fr auto;gap:4px 14px;padding:18px 0}.c span:not(.all){display:none}
.moves .rail,.moves .two{height:auto}.moves .rail{bottom:0;height:auto}.moves .two{padding:80px 0 56px 34px}
.moves .head{position:relative}.moves .head .rail{left:calc(var(--t)/2)}
.weave .d{display:none}.weave .m{display:block;width:64px;inset:0 auto 0 calc(var(--t)/2)}
.weave li,.weave .l1,.weave .l2{left:84px;width:calc(100% - 84px);padding:0}
.paid .turn{height:300px}.paid .th.m{display:block;width:64px;left:calc(var(--t)/2)}.paid .th.d{display:none}.paid .fig{font-size:25vw;left:22px}.paid .line{display:block}.dot{left:auto;right:0;transform:translate(20%,50%)}
.seat{display:block;min-height:0}.seat>div{width:auto;margin:0 var(--g);padding:80px 0 0}.seat>img{position:relative;height:auto;width:150%;margin-left:-50%;object-fit:fill;max-width:none}
.cost{grid-template-columns:1fr;gap:32px}.cost>:nth-child(3){margin-top:48px}details p{padding-right:0}
.base img{width:112px;flex-basis:auto;margin-right:60%}
}
`;

const JS = `(()=>{const $=(s,r=document)=>[...r.querySelectorAll(s)],t=$('#need')[0],o=$('.read dd'),ex=t.placeholder,quiet=matchMedia('(prefers-reduced-motion:reduce)').matches;
const W=[[/bhangra/i,'Bhangra dancer'],[/danc|garba|kathak/i,'Dancer'],[/sing(er|ing)|vocalist/i,'Singer'],[/rapp/i,'Rapper'],[/comed|stand.?up/i,'Comedian'],[/chef|cook|recipe|food/i,'Food creator'],[/yoga/i,'Yoga instructor'],[/fitness|gym|workout/i,'Fitness coach'],[/make.?up/i,'Makeup artist'],[/stylist|fashion/i,'Fashion creator'],[/tech|gadget|unbox/i,'Tech reviewer'],[/gam(er|ing)/i,'Gamer'],[/financ|invest|stock/i,'Finance educator'],[/travel/i,'Travel creator'],[/\\b(mom|mother|parent|dad)/i,'Parent creator'],[/doctor|nutrition|dietit/i,'Health expert'],[/\\bmodel/i,'Model'],[/\\bact(or|ress)/i,'Actor'],[/\\bugc\\b/i,'UGC creator']];
const C='Mumbai,Delhi,Gurugram,Noida,Bengaluru,Hyderabad,Chennai,Kolkata,Pune,Ahmedabad,Jaipur,Lucknow,Chandigarh,Indore,Surat,Kochi,Goa,Bhopal,Patna,Nagpur'.split(','),L='Hindi,English,Hinglish,Punjabi,Marathi,Gujarati,Bengali,Tamil,Telugu,Kannada,Malayalam,Odia,Bhojpuri,Urdu,Assamese'.split(',');
const pick=(a,s)=>a.filter(x=>new RegExp('\\\\b'+x+'\\\\b','i').test(s)).slice(0,2).join(', ');
const read=s=>{s=s.replace(/bangalore/ig,'Bengaluru').replace(/gurgaon/ig,'Gurugram');const f=s.match(/(\\d[\\d,.]*)\\s*(k|l|lakh|lac|m)?\\s*(\\+)?\\s*(followers|subs)/i)||s.match(/(\\d[\\d,.]*)\\s*(k|l|lakh|lac|m)\\s*(\\+)/i);return[(W.find(w=>w[0].test(s))||[])[1]||'',pick(C,s),pick(L,s),f?f[1]+(f[2]||'').toUpperCase()+(f[3]||''):'']};
const show=s=>read(s).forEach((v,i)=>{if(o[i].textContent!==v){o[i].textContent=v;o[i].classList.remove('in');if(v){void o[i].offsetWidth;o[i].classList.add('in')}}});
let timer;const stop=()=>{clearTimeout(timer);t.placeholder=ex;show(t.value||ex)};
if(!quiet&&!t.value){let n=0;show('');t.placeholder='';const step=()=>{n++;t.placeholder=ex.slice(0,n);if(/[\\s.+]/.test(ex[n-1])||n===ex.length)show(ex.slice(0,n));if(n<ex.length)timer=setTimeout(step,34)};timer=setTimeout(step,500)}
t.addEventListener('focus',stop);t.addEventListener('input',()=>{clearTimeout(timer);show(t.value||ex)});if(t.value)show(t.value);
const box=$('.c input'),sum=$('.sum output')[0],n=$('.sum span')[0],tot=()=>{const y=box.filter(b=>b.checked);sum.textContent='\\u20b9'+y.reduce((a,b)=>a+ +b.value,0).toLocaleString('en-IN');n.textContent=y.length+(y.length===1?' creator':' creators')+' approved'};box.forEach(b=>b.addEventListener('change',tot));tot()})()`;

export function homeHtml({ site = "https://colatch.ai", pct = 15 } = {}) {
  const rows = CREATORS.map(([a, b, f]) => ({ a, b, ...price(f, pct) }));
  const first = rows.slice(0, 2);
  const desc = "Post a brief in plain words and get a priced shortlist of Indian creators. Brands pay up front; creators are paid once the post is checked live. Free to post, free to join.";
  const ld = JSON.stringify({ "@context": "https://schema.org", "@graph": [
    { "@type": "Organization", "@id": `${site}/#org`, name: "Colatch", url: site, logo: `${site}/img/icon-512.png`, email: "marketing@colatch.com", sameAs: ["https://colatch.com"] },
    { "@type": "WebSite", name: "Colatch Connect", url: site, publisher: { "@id": `${site}/#org` } },
    { "@type": "Service", name: "Colatch Connect", serviceType: "Influencer marketing marketplace", areaServed: "IN", provider: { "@id": `${site}/#org` }, description: desc },
  ] }).replace(/</g, "\\u003c");
  const railSvg = thread("", "0 0 1 100", "M0 0V100");
  return `<!DOCTYPE html>
<html lang="en-IN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Colatch Connect: brand deals with Indian creators, from brief to bank</title>
<meta name="description" content="${desc}">
<link rel="canonical" href="${site}/"><meta name="theme-color" content="#ffffff">
<link rel="icon" href="/img/colatch-emblem.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/img/apple-touch-icon.png">
<meta property="og:type" content="website"><meta property="og:url" content="${site}/"><meta property="og:title" content="From brief to bank. Colatch Connect"><meta property="og:description" content="${desc}"><meta property="og:image" content="${site}/home/og.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:locale" content="en_IN"><meta name="twitter:card" content="summary_large_image">
<link rel="preload" href="/home/diodrum-Medium.woff2" as="font" type="font/woff2" crossorigin>
<style>${CSS}</style>
<script type="application/ld+json">${ld}</script>
</head><body>
<a class="skip" href="#main">Skip to content</a>
<header><a href="/" aria-label="Colatch Connect home"><img src="/img/colatch-lockup-nodesc.svg" width="132" height="42" alt="Colatch"></a>
<nav aria-label="Main"><a class="hide" href="#deal">How a deal runs</a><a class="hide" href="#cost">What it costs</a><a href="/join">For creators</a><a href="/connect">Log in</a></nav></header>
<main id="main">
<section class="hero"><div>
<h1>From brief<br>to bank.</h1>
<p class="lead">Brand deals with Indian creators, looked after from your first sentence to their final payment.</p>
<form class="brief" action="/brief" method="get">
<label for="need">Who do you need?</label>
<textarea id="need" name="need" maxlength="600" placeholder="${EXAMPLE}"></textarea>
<dl class="read"><div><dt>Creator</dt><dd>Bhangra dancer</dd></div><div><dt>City</dt><dd>Delhi</dd></div><div><dt>Language</dt><dd>Punjabi</dd></div><div><dt>Followers</dt><dd class="num">50K+</dd></div></dl>
<div class="go"><button class="b">Start the brief</button><p>Free to post. A shortlist usually takes two working days.</p></div>
</form></div>
${img("brief", "(max-width:820px) 128vw, 66vw", 'alt="A sheet of white cotton paper stitched five times with one black thread, which runs off the page" fetchpriority="high" decoding="async"')}
</section>

<section class="list">${thread("a", "0 0 1000 250", "M1000 0C1010 60 960 120 800 128S420 60 210 92S0 170 0 250")}
<div class="rail">${railSvg}</div>
<div class="two"><h2>The shortlist comes with the price on it.</h2><p>A strategist picks creators who fit and sends you a private link. You see the full cost of each one before you say yes: their fee, our ${pct}%, and GST on our part.</p></div>
<fieldset><legend class="skip">Sample shortlist. Tick the creators you would approve.</legend>
${rows.map((r, i) => `<label class="c"><input type="checkbox" value="${r.all}"${i < 2 ? " checked" : ""}><div><b>${r.a}</b><small>${r.b}</small></div><span class="num"><small>Their fee</small>${inr(r.fee)}</span><span class="num"><small>Colatch</small>${inr(r.c)}</span><span class="num"><small>GST</small>${inr(r.g)}</span><span class="num all">${inr(r.all)}</span></label>`).join("\n")}
<div class="sum"><div><span>2 creators approved</span><br><small>Sample shortlist. Tick or untick to see the total change. A GST-registered creator adds their own GST.</small></div><output class="num">${inr(first.reduce((a, r) => a + r.all, 0))}</output></div>
</fieldset></section>

<section class="moves dark" id="deal"><div class="head"><div class="rail">${railSvg}</div>
<div class="two"><h2>Always clear whose move it is.</h2><p>One deal passes between three sides. Every step is recorded, and the next one waits until the last is done.</p></div></div>
<ol class="weave">
${MOVES.map(([l, s], i) => `<li class="l${l}" style="top:${i * ROW}px"><b>${WHO[l]}</b>${s}</li>`).join("\n")}
<li style="display:contents" aria-hidden="true">${thread("d", `0 0 900 ${MOVES.length * ROW + 80}`, weave([0, 300, 600]))}${thread("m", `0 0 64 ${MOVES.length * ROW + 80}`, weave([0, 32, 64]))}</li>
</ol></section>

<section class="paid"><div class="turn">${thread("m", "0 0 64 300", "M64 0V20C64 80 0 50 0 110V300")}${thread("d", "0 0 600 540", "M600 0V440C600 510 590 540 550 540H0")}<div class="fig num" aria-hidden="true">${inr(18000)}</div><i class="line"></i><i class="dot"></i></div>
<div class="two"><h2>Then the creator is paid, in full view.</h2><p>${inr(18000)} goes out by bank transfer once the live post has been checked. The bank reference appears on the creator's earnings page, so nobody has to chase anybody. If TDS applies, it is shown separately.</p></div></section>

<section class="seat dark"><div><h2>Creators, the seat is yours.</h2><p>You only see briefs that fit what you make. The fee, dates and deliverables are there before you apply, and the brand has paid before you shoot.</p><a class="b w" href="/join">Join free</a></div>
${img("seat", "(max-width:820px) 150vw, 100vw", 'alt="An empty white stool in a pool of light, facing a phone on a tripod" loading="lazy" decoding="async"')}
</section>

<section class="cost" id="cost"><h2>What it costs.</h2>
<dl><div><dt>Posting a brief</dt><dd>${inr(0)}</dd></div><div><dt>Joining as a creator</dt><dd>${inr(0)}</dd></div><div><dt>Booking a creator<small>Share of their fee, plus 18% GST on our share</small></dt><dd>${pct}%</dd></div><div><dt>Booking the same creator again<small>For a creator you have already paid through Colatch</small></dt><dd>12%</dd></div></dl>
<h2>Fair questions.</h2>
<div>${FAQ.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join("")}<details><summary>Where can I read the rest?</summary><p><a href="/faq">All questions and answers</a></p></details></div></section>
</main>
<footer class="dark"><h2>Start with<br>a sentence.</h2><div class="go"><a class="b w" href="/brief">Post a brief</a><a class="b o" href="/join">Join as a creator</a></div>
<div class="base"><img src="/img/colatch-lockup-reversed.svg" width="120" height="38" alt="Colatch" loading="lazy"><a href="/faq">Questions</a><a href="/connect">Log in</a><a href="https://colatch.com">Celebrity bookings</a><a href="mailto:marketing@colatch.com">marketing@colatch.com</a></div></footer>
<script>${JS}</script>
<script type="speculationrules">{"prefetch":[{"where":{"href_matches":["/join","/connect","/brief","/faq"]},"eagerness":"moderate"}]}</script>
</body></html>`;
}
