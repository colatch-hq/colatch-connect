// colatch.ai homepage. Plain HTML on purpose: no React, no framework script, two 6 KB fonts, WebP photos.
// Served by app/route.js. Every claim here is how Connect works today (lib/net/deal.ts, dealflow.ts, app/(net)/faq).
const T = { ink: "#0b0b0c", gold: "#c8962e" };
const inr = (n) => "₹" + n.toLocaleString("en-IN");
const img = (n, sizes, attrs) => `<img src="/home/${n}-1344.webp" srcset="/home/${n}-640.webp 640w,/home/${n}-960.webp 960w,/home/${n}-1344.webp 1344w" sizes="${sizes}" width="1344" height="895" ${attrs}>`;

const EXAMPLE = "4 Bhangra dancers in Delhi for a festive kurta launch. Punjabi speaking, 50K+ followers.";

// One sample deal runs through the whole page, so every amount below comes from the same sum.
export const price = (fee, pct) => { const c = Math.round((fee * pct) / 100), g = Math.round(c * 0.18); return { fee, c, g, all: fee + c + g }; };
const CREATORS = [["Bhangra dancer", "Delhi, Punjabi, 82K followers", 18000], ["Bhangra duo", "Delhi, Hindi and Punjabi, 1.4L followers", 24000], ["Folk dancer", "Delhi, Punjabi, 56K followers", 15000]];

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
:root{color-scheme:light;--g:max(20px,calc((100vw - 1360px)/2));--t:clamp(5px,.52vw,9px);--w:min(66vw,138svh,1300px);--rail:calc(var(--g) + var(--t)/2);--h:calc(var(--g) + clamp(44px,5vw,76px))}
*{box-sizing:border-box;margin:0;min-width:0}
html{scroll-behavior:smooth;-webkit-text-size-adjust:100%}
body{font:400 18px/1.5 D,system-ui,sans-serif;color:${T.ink};background:#fff;overflow-x:clip;-webkit-font-smoothing:antialiased}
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
h1 span{display:block}h1>span{overflow:clip;overflow-clip-margin:.12em}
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
.c{display:grid;grid-template-columns:32px minmax(0,1fr) auto;gap:6px 26px;align-items:center;padding:clamp(20px,2.2vw,34px) 0;border-top:1px solid ${T.ink};cursor:pointer}
.c input{appearance:none;width:28px;height:28px;border:1.5px solid ${T.ink};margin:0;cursor:pointer;display:grid;place-items:center}
.c input:checked{background:${T.ink}}.c input:checked::after{content:"";width:14px;height:7px;border:solid #fff;border-width:0 0 2px 2px;transform:translateY(-2px) rotate(-45deg)}
.c b{display:block;font-weight:500;font-size:clamp(25px,3vw,46px);line-height:1.05;letter-spacing:-.035em}.c small,.sum small{font-size:16px;line-height:1.4;color:#4c4c51}.c small{display:block;margin-top:6px}
.c .all{text-align:right;font-weight:500;font-size:clamp(25px,3vw,46px);line-height:1.05;letter-spacing:-.04em}.c .all small{font-weight:400;letter-spacing:0;white-space:normal}
.c b,.c .all{transition:opacity .25s}.c:not(:has(:checked)) :is(b,.all){color:#66666b}
.sum{display:flex;justify-content:space-between;align-items:baseline;gap:24px;border-top:4px solid ${T.ink};padding-top:20px}.sum span{font-weight:500}
.sum output{flex:none;font-weight:500;font-size:clamp(40px,6.6vw,104px);letter-spacing:-.055em;line-height:1}
.dark{background:#000;color:#fff}

/* Paper the thread really goes through: over the edge, into one hole, out of the other. */
.pay{position:relative;padding:0 var(--g)}
.th.in{left:var(--rail);top:0;width:calc(var(--h) - var(--rail));height:130px}
.paper{position:relative;z-index:1;background:#f6f6f5;padding:clamp(76px,7vw,104px) clamp(24px,3vw,44px) clamp(80px,7vw,104px);box-shadow:0 1px 0 #cfcfd1,1px 0 0 #dcdcde,-1px 0 0 #ececee,0 -1px 0 #ececee}
.paper::before{content:"";position:absolute;z-index:-1;left:100%;bottom:0;width:clamp(50px,6.5vw,104px);height:30%;background:linear-gradient(90deg,#b9b9bb,#f3f3f3);clip-path:polygon(0 30%,100% 8%,100% 62%,0 100%)}
.stub{position:absolute;left:calc(var(--h) - var(--g) - var(--t)/2);width:var(--t);height:46px;background:repeating-linear-gradient(155deg,${T.ink} 0 3px,#3d3d42 3px 4px);filter:drop-shadow(3px 4px 2px #0003)}
.stub::after{content:"";position:absolute;left:50%;width:calc(var(--t)*2);height:calc(var(--t)*2);border-radius:50%;background:#1a1a1c;box-shadow:inset 1px 2px 2px #000,0 0 0 2px #e2e2e3;translate:-50% 0;z-index:-1}
.stub.t{top:0}.stub.t::after{bottom:calc(var(--t)*-1)}.stub.u{bottom:0}.stub.u::after{top:calc(var(--t)*-1)}
.paper dl{display:grid;gap:0}.paper dl div{display:flex;justify-content:space-between;gap:20px;border-top:1px solid #bdbdc0;padding:12px 0}.paper dt{color:#4c4c51}.paper dd{font-weight:500;text-align:right}
.paper .big{font-weight:500;font-size:clamp(58px,8.2vw,132px);line-height:.95;letter-spacing:-.06em;margin:6px 0 26px -.04em}
.split{position:relative;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:48px clamp(60px,9vw,150px);align-items:center;padding-top:129px}
.split>div:last-child p{font-size:20px;max-width:27em;margin-top:26px}
.th.out{left:0;top:-1px;width:var(--h);height:100%}.off{position:relative;height:clamp(150px,15vw,240px);margin:0 calc(var(--g)*-1)}

.seat{position:relative;overflow:hidden;height:max(66.6vw,640px);max-height:1180px;display:flex;align-items:flex-start}
.seat>img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:60% 100%}
.seat>div{position:relative;margin-left:var(--g);padding-top:clamp(80px,9vw,150px);width:min(620px,48vw)}
.seat p{font-size:20px;color:#dcdcdf;margin-top:26px;max-width:24em}

.draft{position:relative;min-height:calc(var(--w)*.667 + 60px);padding:clamp(90px,9vw,150px) var(--g) 60px;display:flex;align-items:center}
.draft>img{position:absolute;right:0;bottom:0;width:var(--w)}
.draft>div{position:relative;z-index:1;width:min(560px,44vw)}
.draft p{font-size:20px;margin:24px 0 30px}
.review{border:1px solid ${T.ink};background:#fff;padding:22px 24px 24px}
.review output{display:block;min-height:5.2em;font-size:19px;line-height:1.4}.review output b{display:block;font-weight:500;font-size:26px;letter-spacing:-.025em;margin-bottom:6px}
.review .go{margin-top:14px;gap:12px;flex-wrap:wrap}.b.l{background:#fff;color:${T.ink}}.b.l:hover{background:${T.ink};color:#fff}.review small{font-size:15px;color:#4c4c51}
.b:disabled{opacity:.35;pointer-events:none}

.th.b2{top:0;left:var(--h);width:calc(100vw - var(--h) - .4945*var(--w));height:clamp(140px,15vw,230px)}
.got{position:relative;overflow-x:clip;padding:clamp(139px,14.95vw,229px) var(--g) 0}.got .split{padding-top:0;align-items:end}
.ref{position:relative;border:0!important;padding:16px 0 24px!important}.ref dd{font-size:clamp(17px,1.6vw,23px)}
.ref i{position:absolute;left:calc(var(--h) - var(--g) - clamp(24px,3vw,44px));right:0;bottom:0;height:var(--t);background:repeating-linear-gradient(65deg,${T.ink} 0 3px,#3d3d42 3px 4px);filter:drop-shadow(2px 4px 2px #0003)}
.ref i::before{content:"";position:absolute;left:calc(var(--t)*-1);top:50%;translate:0 -50%;width:calc(var(--t)*2);height:calc(var(--t)*2);border-radius:50%;background:#1a1a1c;z-index:-1;box-shadow:inset 1px 2px 2px #000,0 0 0 2px #e2e2e3}
.ref i::after{content:"";position:absolute;right:calc(var(--t)*-1.4);top:50%;translate:0 -50%;width:calc(var(--t)*2.8);height:calc(var(--t)*2.8);border-radius:50%;background:${T.gold}}
.got .paper{padding-bottom:clamp(34px,4vw,56px)}
.knot{width:100vw;margin:clamp(70px,8vw,130px) calc(var(--g)*-1) clamp(50px,6vw,90px)}

.who{padding:clamp(90px,10vw,170px) var(--g);display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:56px 64px}
.who p{color:#dcdcdf;font-size:20px;margin:26px 0 34px;max-width:24em}
.ask{list-style:none;padding:0}.ask li{border-top:1px solid #4a4a4e;padding:clamp(12px,1.3vw,20px) 0;display:grid;grid-template-columns:170px minmax(0,1fr);align-items:baseline;gap:16px;font-weight:500;font-size:clamp(24px,3.3vw,52px);line-height:1.08;letter-spacing:-.035em}.ask small,.who figcaption{font-weight:400;font-size:16px;letter-spacing:0;color:#b4b4b9}.who figure{margin:0}.who figcaption{padding-top:14px;border-top:1px solid #4a4a4e}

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
.ref i{transform-origin:0;animation:run linear both;animation-timeline:view();animation-range:entry 60% cover 40%}@keyframes run{from{clip-path:inset(-30px 100% -30px -20px)}to{clip-path:inset(-30px -30px -30px -20px)}}
.knot{animation:pull linear both;animation-timeline:view();animation-range:entry 0% cover 45%}@keyframes pull{from{clip-path:inset(0 100% 0 0)}to{clip-path:inset(0)}}
.seat>img{animation:near linear both;animation-timeline:view()}@keyframes near{from{scale:1.09}to{scale:1}}
}}
@media (prefers-reduced-motion:no-preference){h1 span>span{animation:rise .9s cubic-bezier(.16,.8,.2,1) both}h1 span:last-child>span{animation-delay:.08s}@keyframes rise{from{translate:0 38%}}}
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
.c{grid-template-columns:28px minmax(0,1fr);gap:4px 16px}.c .all{grid-column:2;text-align:left;margin-top:8px}.sum{flex-direction:column;gap:10px}.sum output{font-size:17vw}
.split,.who{grid-template-columns:1fr;gap:44px}.split>div:last-child p,.seat p,.draft p,.who p{font-size:18px}.paper::before{display:none}
.seat{height:auto;max-height:none;display:block}.seat>div{width:auto;margin:0 var(--g)}.seat>img{position:static;height:auto;width:150%;max-width:none;margin-left:-50%}
.draft{display:block;padding:90px var(--g) 0;min-height:0}.draft>div{width:auto}.draft>img{position:relative;right:auto;left:calc(-28vw - var(--g));margin-top:30px;max-width:none}
.th.b2{width:calc(36.6vw - var(--h));height:120px}.got{padding-top:119px}
.ask li{grid-template-columns:112px minmax(0,1fr)}.knot{width:170vw;max-width:none;margin-left:calc(-55vw - var(--g))}.pay .stub.u,.off{display:none}.pay{padding-bottom:80px}.pay .paper{padding-bottom:26px}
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
const rv=$('.review output')[0],[no,yes]=$('.review button');let dn=1;const say=(h,p)=>{rv.innerHTML='<b>'+h+'</b>'+p};no.onclick=()=>{no.disabled=true;say('Sent back, with one note','\u201cShow the dupatta in the first three seconds.\u201d The creator sends draft 2.');yes.textContent='Approve draft 2';dn=2};yes.onclick=()=>{no.disabled=yes.disabled=true;say('Draft '+dn+' approved','The creator can post it now, and shares the live link.');yes.blur()};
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
<h1><span><span>From brief</span></span><span><span>to bank.</span></span></h1>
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
${rows.map((r, i) => `<label class="c"><input type="checkbox" value="${r.all}"${i < 2 ? " checked" : ""}><span><b>${r.a}</b><small>${r.b}</small></span><span class="all num">${inr(r.all)}<small>${inr(r.fee)} fee, ${inr(r.c)} Colatch, ${inr(r.g)} GST</small></span></label>`).join("\n")}
<div class="sum"><div><span>2 creators approved</span><br><small>Sample shortlist. Tick or untick to see the total change. A GST-registered creator adds their own GST.</small></div><output class="num">${inr(first.reduce((a, r) => a + r.all, 0))}</output></div>
</fieldset></section>

<section class="pay" id="deal">${thread("in", "0 0 100 130", "M0 0C0 80 100 50 100 130")}
<div class="split"><div class="paper"><i class="stub t"></i><p>Received from the brand (sample)</p><p class="big num">${inr(rows[0].all)}</p><dl><div><dt>For</dt><dd>${rows[0].a}, ${rows[0].b.split(",")[0]}</dd></div><div><dt>Price</dt><dd>Locked</dd></div><div><dt>Bank reference</dt><dd>On record</dd></div></dl><i class="stub u"></i></div>
<div><h2>You pay first. Then work starts.</h2><p>Our finance team records your transfer with its bank reference. From that moment the price is locked, and the creator knows the money is really there.</p></div></div>
<div class="off">${thread("out", "0 0 100 100", "M100 0C100 62 62 66 0 70")}</div></section>

<section class="seat dark">${img("seat", "(max-width:820px) 150vw, 100vw", 'alt="An empty white stool in a pool of light, facing a phone on a tripod, with a white thread tied to one leg" loading="lazy" decoding="async"')}<div><h2>Now the creator can shoot.</h2><p>No chasing, no working on a promise. They have accepted the terms, and the brand has already paid.</p></div></section>

<section class="draft"><div><h2>You see it first.</h2><p>Every draft comes to you first. Approve it, or say what should change. Go on, try it.</p>
<div class="review"><output><b>Draft 1 is with you</b>One reel for the festive kurta launch.</output><div class="go"><button class="b l" type="button">Ask for a change</button><button class="b" type="button">Approve</button></div></div></div>
${img("draft", "(max-width:820px) 128vw, 66vw", 'alt="Two blank photographic prints stitched together with black thread, which runs off the page" loading="lazy" decoding="async"')}</section>

<section class="got">${thread("b2", "0 0 1000 230", "M1000 0C1012 60 950 118 780 120S380 52 180 84S0 160 0 230")}
<div class="split"><div class="paper"><i class="stub t"></i><p>Paid to the creator (sample)</p><p class="big num">${inr(rows[0].fee)}</p><dl><div><dt>Live post</dt><dd>Checked against the brief</dd></div><div><dt>Sent by</dt><dd>Bank transfer</dd></div><div class="ref"><dt>Bank reference</dt><dd class="num">SAMPLE 0018000<i></i></dd></div></dl></div>
<div><h2>Then they are paid, with proof.</h2><p>Once the post is live and our team has checked it, the payout goes to the creator's bank. The reference appears on their earnings page, so nobody has to chase anybody. Any TDS is shown separately.</p></div></div>
<img class="knot" src="/home/knot-1344.webp" srcset="/home/knot-800.webp 800w,/home/knot-1344.webp 1344w" sizes="(max-width:820px) 170vw, 100vw" width="1344" height="150" alt="" loading="lazy" decoding="async"></section>

<section class="who dark"><div><h2>Creators, read this first.</h2><p>You only see briefs that fit what you make, with everything on the table before you apply.</p><a class="b w" href="/join">Join free</a></div>
<figure><ul class="ask"><li><small>The work</small>1 reel, 2 stories</li><li><small>Where</small>Delhi</li><li><small>Your fee</small><span class="num">${inr(rows[0].fee)}</span></li><li><small>Goes live</small>10 January</li><li><small>Paid by the brand</small>Before you shoot</li></ul><figcaption>A sample brief.</figcaption></figure></section>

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
