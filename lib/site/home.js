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

// Hero scenes: [key, giant word, word width in em, cut-out, w, h, name, what, YouTube id, wide film]
const SCENES = [
  ["food", "Food", 2.19, "festive", 960, 1088, "Festive food reel", "for JioMart", "5shddTm85mA"],
  ["money", "Money", 2.97, "axis", 714, 934, "Ankit Bhatia", "for Axis Bank", "XVh0sz0d2D8"],
  ["style", "Style", 2.22, "fashion", 708, 1034, "Festive styling reel", "for JioMart", "MafS7xleWIU"],
  ["tech", "Tech", 2.09, "tech", 960, 1195, "Gadget reel", "for JioMart", "afEk4Pls620"],
];
// Tilted wall: [file, small width, w, h, label, YouTube id, wide film]
const WALL = [
  [["jiomart-festive", 480, 720, 1284, "JioMart festive food reel", "5shddTm85mA"], ["realme", 480, 714, 1274, "Realme creator reel", "pbs-DOaLNN0"], ["sbi", 480, 714, 1274, "SBI with Being Suku", "ODXzi85HXl0"]],
  [["jimny-snow", 480, 714, 1274, "Jimny creator reel", "_xULsos-7cY"], ["axis", 480, 714, 1274, "Axis Bank with Ankit Bhatia", "XVh0sz0d2D8"], ["jiomart-tech", 480, 720, 1284, "JioMart gadget reel", "afEk4Pls620"]],
  [["wow", 480, 710, 833, "Wow Meals with Binda Rawal", "ZubcihgOEcE", 1], ["jiomart-fashion", 480, 720, 1284, "JioMart styling reel", "MafS7xleWIU"], ["majesty", 0, 1400, 787, "Majesty Mattress with Stefy Patel", "ZWW8MDxGRsA", 1]],
];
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
:root{--bg:#2E1B36;--fg:#fff;--sub:#CDBFD5;--wd:linear-gradient(135deg,#B8801F 0%,#E8B84B 30%,#F6DC8A 55%,#FBEFC7 70%,#D9A93A 100%);--pl:#543661;--cb:#fff;--cf:#2E1B36;--ln:rgba(255,255,255,.28)}
:root[data-s=money]{--bg:#543661;--wd:linear-gradient(#EFE9F1,#EFE9F1);--pl:#2E1B36;--sub:#D8CCDD}
:root[data-s=style]{--bg:#E8B84B;--fg:#2E1B36;--sub:#3A2344;--wd:linear-gradient(#2E1B36,#2E1B36);--pl:#F6DC8A;--cb:#2E1B36;--cf:#fff;--ln:rgba(46,27,54,.35)}
:root[data-s=tech]{--bg:#EFE9F1;--fg:#2E1B36;--sub:#543661;--wd:linear-gradient(#543661,#543661);--pl:#B4A0BD;--cb:#2E1B36;--cf:#fff;--ln:rgba(46,27,54,.25)}
body>header.dk,.hero{background:var(--bg);color:var(--fg);transition:background-color .7s,color .5s}
body>header.dk .top{border-color:var(--ln)}body>header.dk .top nav a+a{border-color:var(--ln)}body>header.dk .m{color:var(--sub)}
body>header.dk .hd>.b.ol{color:var(--fg);border-color:var(--ln)}body>header.dk .hd>.b.ol:hover{border-color:var(--fg)}
.lg .l2{display:none}:root[data-s=style] .lg .l1,:root[data-s=tech] .lg .l1{display:none}:root[data-s=style] .lg .l2,:root[data-s=tech] .lg .l2{display:block}
.hero{position:relative;overflow:clip;height:clamp(600px,calc(100svh - 129px),1040px)}
.gw{position:absolute;left:0;right:0;top:-1svh;display:grid;justify-items:center;pointer-events:none}
.gw span{grid-area:1/1;font-weight:700;font-size:min(calc(94vw/var(--k)),60svh);line-height:.93;letter-spacing:-.05em;padding-inline:.04em;white-space:nowrap;background:var(--wd);-webkit-background-clip:text;background-clip:text;color:transparent;padding-bottom:.12em;clip-path:inset(0 0 100%);translate:0 14%;transition:clip-path .5s cubic-bezier(.7,0,.3,1),translate .5s cubic-bezier(.7,0,.3,1)}
.gw .on{clip-path:inset(0 0 -5%);translate:0 0;transition:clip-path .9s .22s cubic-bezier(.16,1,.3,1),translate .9s .22s cubic-bezier(.16,1,.3,1)}
.fg0{position:absolute;inset:0;display:grid;grid-template-rows:100%;justify-items:center;align-items:end;pointer-events:none;translate:var(--mx,0) 0}
.fg0 div{grid-area:1/1;position:relative;height:min(84%,calc(46vw*var(--a)));aspect-ratio:var(--w)/var(--h);visibility:hidden;translate:0 12%;opacity:0;transition:opacity .3s,translate .5s,visibility 0s .5s}
.fg0 .on{visibility:visible;opacity:1;translate:0 0;transition:opacity .35s .3s,translate 1s .25s cubic-bezier(.16,1,.3,1)}
.fg0 div::before{content:"";position:absolute;inset:52% 0 0;background:var(--pl);transition:background-color .7s}
.fg0 img{position:relative;width:100%;height:100%;background:none}
.tl0{position:absolute;left:var(--g);bottom:clamp(28px,4.5vh,52px);width:min(27vw,400px)}
.tl0 h1{font-size:clamp(32px,3.05vw,50px);line-height:1.05;color:var(--fg);transition:color .5s}.tl0 p{margin:16px 0 24px;color:var(--sub);line-height:1.5;transition:color .5s}
.hero .b{background:var(--cb);border-color:var(--cb);color:var(--cf)}.hero .b.ol{background:none;color:var(--fg);border-color:var(--ln)}.hero .b.ol:hover{border-color:var(--fg)}.tl0 .b{padding:0 22px}
.rt{position:absolute;right:var(--g);bottom:clamp(28px,4.5vh,52px);width:min(23vw,300px)}
.sc button{all:unset;box-sizing:border-box;cursor:pointer;display:flex;justify-content:space-between;align-items:center;width:100%;min-height:50px;border-top:1px solid var(--ln);font-size:17px;position:relative}.sc li:last-child button{border-bottom:1px solid var(--ln)}
.sc button b{font-weight:400}.sc [aria-pressed=true] b{font-weight:700}.sc button span{font-size:15px;color:var(--sub);opacity:0;transition:opacity .3s}.sc [aria-pressed=true] span{opacity:1}.sc button:focus-visible{outline:2px solid var(--fg);outline-offset:3px}
.sc [aria-pressed=true]::before{content:"";position:absolute;left:0;top:-1px;height:2px;width:100%;background:var(--fg);transform-origin:0 0}
.run .sc [aria-pressed=true]::before{animation:pg 5s linear both}@keyframes pg{from{transform:scaleX(0)}}
.wf{all:unset;cursor:pointer;display:flex;align-items:center;gap:14px;margin-top:20px;font-weight:500;min-height:56px}.wf:focus-visible,.pz:focus-visible{outline:2px solid var(--fg);outline-offset:4px}
.pl{flex:none;width:56px;height:56px;border-radius:50%;background:var(--fg);display:grid;place-items:center;transition:scale .25s}.pl svg{width:20px;fill:var(--bg);margin-left:3px}.wf:hover .pl{scale:1.08}
.pz{all:unset;cursor:pointer;margin-left:auto;font-size:15px;min-height:44px;display:grid;place-items:center;padding:0 4px;text-decoration:underline;text-underline-offset:4px;color:var(--sub)}.wr{display:flex;align-items:end}.wr .pz{margin-bottom:6px}
.lg2{display:flex;flex-wrap:wrap;align-items:center;gap:24px clamp(28px,4vw,56px);padding-block:44px}
.lg2 p{flex:0 1 190px;font-size:15px;line-height:1.4}.lg2 ul{flex:1;display:flex;flex-wrap:wrap;gap:20px 40px;align-items:center;justify-content:space-between}
.lg2 li{height:34px;background:var(--p6);-webkit-mask:var(--l) center/contain no-repeat;mask:var(--l) center/contain no-repeat;position:relative}
.xl{font-weight:700;font-size:clamp(56px,11.4vw,190px);line-height:.91;letter-spacing:-.06em;margin-left:-.05em;text-wrap:balance}
.big{font-size:clamp(38px,5.4vw,84px);line-height:1;letter-spacing:-.055em}
.wk{position:relative;overflow:clip;height:max(900px,86vw);background:var(--p9)}
.wk .tt{position:relative;z-index:2;padding-top:clamp(56px,7vw,110px);pointer-events:none}.wk .xl{line-height:.98}.wk .tt p{max-width:22em;margin-top:28px;font-size:19px;line-height:1.5;color:var(--on2)}.wk .tt a{pointer-events:auto;color:#fff}
.tw{position:absolute;right:-15vw;top:-7vw;width:86vw;display:grid;grid-template-columns:repeat(3,1fr);gap:1.5vw;transform:perspective(2200px) rotateX(32deg) rotateY(-14deg) rotateZ(17deg);transform-origin:60% 40%}
.tw>div{display:grid;gap:1.5vw;align-content:start}.tw>div:nth-child(2){margin-top:-16vw}.tw>div:nth-child(3){margin-top:-4vw}
.tw button{all:unset;cursor:pointer;display:block;position:relative;aspect-ratio:9/14.5;overflow:hidden;background:var(--p7);box-shadow:-2vw 2.4vw 4vw rgba(20,10,26,.55);transition:translate .5s cubic-bezier(.16,1,.3,1)}.tw button:hover,.tw button:focus-visible{translate:.7vw -.9vw}.tw button:focus-visible{outline:4px solid #fff}
.tw img{width:100%;height:100%;object-position:50% 30%}.tw .pl{position:absolute;left:1.4vw;bottom:1.4vw;background:#fff}.tw .pl svg{fill:var(--p9)}
@supports(animation-timeline:view()){@media(prefers-reduced-motion:no-preference){.tw>div{animation:u1 linear both;animation-timeline:view(block);view-timeline-inset:0}.tw>div:nth-child(2){animation-name:u2}@keyframes u1{from{transform:translateY(9vw)}to{transform:translateY(-13vw)}}@keyframes u2{from{transform:translateY(-10vw)}to{transform:translateY(12vw)}}}}
.led{background:var(--p9);padding-bottom:clamp(56px,7vw,110px)}.led li{display:flex;justify-content:space-between;align-items:baseline;gap:20px;border-top:1px solid #543661;padding:clamp(10px,1.1vw,18px) 0;font-weight:700;font-size:clamp(34px,6.6vw,108px);letter-spacing:-.055em;line-height:1.05}.led li:last-child{border-bottom:1px solid #543661}.led li span{font-size:clamp(17px,1.6vw,24px);letter-spacing:-.01em;font-weight:400}
.cmp label{display:block;font-size:19px;color:var(--ink2);margin-bottom:20px}
.cmp textarea{display:block;width:100%;border:0;border-bottom:2px solid var(--p7);border-radius:0;padding:0 0 20px;font:700 clamp(32px,5.9vw,92px)/1.03 U,sans-serif;letter-spacing:-.055em;color:var(--p7);background:none;resize:none;height:3.7em;outline:0;caret-color:var(--p6)}
.cmp textarea::placeholder{color:#8A6E96;opacity:1}.cmp textarea:focus{border-color:var(--p9);box-shadow:0 2px 0 var(--p9)}
.cmp .ro{display:flex;flex-wrap:wrap;gap:14px 24px;justify-content:space-between;align-items:center;margin-top:24px}.cmp .id{display:flex;flex-wrap:wrap;gap:8px 10px;align-items:center}
.cmp .id button{font:inherit;font-size:16px;min-height:44px;padding:0 16px;border:1px solid var(--p2);border-radius:4px;background:none;color:var(--p6);cursor:pointer}.cmp .id button:hover{border-color:var(--p6)}
.stk article{position:sticky;top:0;min-height:100svh;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:40px clamp(32px,6vw,110px);align-items:center;overflow:clip;padding:72px var(--g)}
.stk .a1{background:#EFE9F1}.stk .a2{background:var(--p6);color:#fff}.stk .a3{background:var(--p9);color:#fff}
.stk h3{font-weight:700;font-size:clamp(46px,8.6vw,200px);line-height:.88;letter-spacing:-.06em;margin-left:-.04em;color:inherit}.stk .a1 h3{color:var(--p7)}.stk p{font-size:19px;line-height:1.55;max-width:27em;margin-top:28px}.stk .a2 p,.stk .a3 p{color:var(--p2)}
.ph{justify-self:center;width:min(100%,440px);height:min(90svh,860px);margin-bottom:-16svh;background:#1F1524;border-radius:52px;padding:11px;rotate:-7deg;box-shadow:-34px 44px 80px rgba(31,21,36,.38),inset 0 0 0 2px #6A4A78;align-self:end}
.a2 .ph{rotate:6deg}.a3 .ph{rotate:-5deg;box-shadow:-34px 44px 80px rgba(0,0,0,.5),inset 0 0 0 2px #8A6E96}
.cast{display:grid;grid-template-columns:repeat(3,1fr);gap:clamp(10px,1.2vw,28px);align-self:end;margin-bottom:-72px;height:min(80svh,64vw)}.cast div{position:relative;display:flex;align-items:end;justify-content:center}.cast div::before{content:"";position:absolute;inset:34% 0 0;background:#E8B84B}.cast div:nth-child(2){margin-top:-9svh}.cast div:nth-child(2)::before{background:#EFE9F1}.cast div:nth-child(3)::before{background:#2E1B36}
.cast div{overflow:clip;overflow-clip-margin:0px}.cast img{position:relative;height:88%;width:auto;max-width:none;background:none}.a2{grid-template-columns:minmax(0,5fr) minmax(0,7fr)!important}.cast span{position:absolute;left:0;right:0;bottom:0;z-index:1;padding:90px 20px 22px;color:#fff;font-weight:700;font-size:26px;letter-spacing:-.02em;background:linear-gradient(to bottom,transparent,rgba(46,27,54,.88))}
.sn{height:100%;border-radius:42px;background:#fff;color:var(--ink);overflow:hidden;padding:26px 22px;font-size:16px;line-height:1.45}.sn .bar{display:flex;justify-content:space-between;align-items:center;padding-bottom:18px;font-weight:700}.sn .bar img{width:92px;background:none}
.sn .lb{font-size:14px;color:var(--ink2);margin-bottom:6px}.sn .tx0{border:1px solid var(--p2);padding:14px;font-size:18px;line-height:1.4;min-height:172px;border-radius:4px}.sn .mt{height:6px;background:var(--p1);margin:8px 0 22px}.sn .mt i{display:block;height:100%;width:86%;background:var(--p6)}
.sn dl{border-top:1px solid var(--p1)}.sn dl div{display:flex;justify-content:space-between;gap:12px;padding:12px 0;border-bottom:1px solid var(--p1)}.sn dt{color:var(--ink2)}.sn dd{font-weight:500;text-align:right}.sn .go{background:var(--p6);color:#fff;text-align:center;font-weight:500;padding:15px;margin-top:20px;border-radius:4px}
.sn .cd{background:var(--p0);padding:18px;margin-bottom:12px}.sn .cd b{display:block;font-size:20px;line-height:1.25;letter-spacing:-.02em;color:var(--p7);margin:4px 0 8px}
.sn .ev{padding-left:26px;border-left:2px solid var(--p2);margin-left:7px}.sn .ev li{position:relative;padding-bottom:22px}.sn .ev li::before{content:"";position:absolute;left:-35px;top:3px;width:16px;height:16px;border-radius:50%;background:var(--p6);box-shadow:0 0 0 4px #fff}.sn .ev b{display:block;font-weight:700;color:var(--p7)}.sn .ev span{font-size:15px;color:var(--ink2)}
.pr{background:#fff}.pr output{display:block;font-weight:700;font-size:min(23vw,420px);line-height:.82;letter-spacing:-.075em;color:var(--p6);margin:clamp(20px,3vw,48px) 0 clamp(28px,3vw,48px) -.05em;font-variant-numeric:tabular-nums;font-family:U,R,sans-serif;white-space:nowrap}.pr output::first-letter{letter-spacing:-.03em}
.pr .t2{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:20px 60px;align-items:end}.pr .t2 p{max-width:32em}
.pr label{display:flex;justify-content:space-between;font-size:19px;margin-bottom:6px}.pr input{width:100%;height:44px;accent-color:var(--p6);cursor:pointer;margin:0}
.pr dl{display:grid;grid-template-columns:repeat(3,1fr);margin-top:36px;border-top:1px solid var(--p7)}.pr dl div{padding:18px 16px 0 0}.pr dt{color:var(--ink2);font-size:16px}.pr dd{font-size:clamp(20px,2.4vw,34px);font-weight:500;letter-spacing:-.03em;color:var(--p7)}.pr .q{margin-top:32px;max-width:44em}
.cr{background:#E8B84B;color:var(--p9);position:relative;overflow:clip;min-height:100svh;display:grid;align-items:end}.cr .w{position:relative;z-index:2;width:100%;padding-block:clamp(64px,8vw,130px) clamp(48px,6vw,90px)}.cr h2{color:var(--p9);position:relative}.cr ul{margin:36px 0 32px;max-width:27em;font-size:19px}.cr li{padding:13px 0;border-top:1px solid rgba(46,27,54,.4)}.cr li:last-child{border-bottom:1px solid rgba(46,27,54,.4)}
.cr .b{background:var(--p9);border-color:var(--p9)}.cr .b:hover{background:var(--p7)}.cr .b.ol{background:none;color:var(--p9);border-color:var(--p9)}
.cr .fx{position:absolute;right:0;bottom:-30%;height:min(120%,78vw);width:auto;z-index:1;background:none}
.star{position:absolute;right:-6vw;bottom:-14vw;width:min(72vw,1080px);pointer-events:none}.star path{fill:#2E1B36}
@supports(animation-timeline:view()){@media(prefers-reduced-motion:no-preference){.star{animation:sp linear both;animation-timeline:view()}@keyframes sp{from{rotate:-60deg;scale:.6}to{rotate:30deg;scale:1.1}}}}
.fq{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:32px clamp(32px,6vw,96px)}.fq .big{font-weight:700}
.fq details{border-top:1px solid var(--p2)}.fq details:last-of-type{border-bottom:1px solid var(--p2)}.fq summary{cursor:pointer;list-style:none;display:flex;justify-content:space-between;gap:20px;padding:22px 0;font-size:22px;line-height:1.35;color:var(--p7)}.fq summary::-webkit-details-marker{display:none}
.fq summary::after{content:"+";font-weight:300;font-size:30px;line-height:1}.fq [open] summary::after{content:"–"}.fq details p{padding:0 40px 24px 0;max-width:38em}
.tk{display:grid;grid-template-columns:repeat(2,minmax(0,1fr)) minmax(0,2fr);background:var(--p6);color:#fff}.tk figure{position:relative}.tk figure img{width:100%;height:100%;aspect-ratio:4/5}.tk figcaption{position:absolute;inset:auto 0 0;padding:70px 20px 18px;color:#fff;background:linear-gradient(to bottom,transparent,rgba(46,27,54,.9))}
.tk>div{align-self:center;padding:40px var(--g) 40px clamp(28px,5vw,88px)}.tk>div h2{color:#fff;font-weight:700;font-size:clamp(38px,5vw,80px);line-height:.95;letter-spacing:-.055em}.tk>div p{margin:22px 0 30px;max-width:30em;color:var(--p2)}.tk .b{background:#fff;color:var(--p9);border-color:#fff}.tk .b.ol{background:none;color:#fff;border-color:#B4A0BD}
.sg{background:var(--p9);color:#fff;overflow:clip;padding-top:clamp(56px,7vw,110px)}.sg p{width:fit-content;font-weight:700;font-size:min(12.6vw,240px);line-height:.84;letter-spacing:-.065em;padding-inline:var(--g);margin-left:-.05em}
dialog{border:0;padding:0;margin:auto;background:var(--p9);color:#fff;width:min(94vw,calc((100dvh - 120px)*var(--r,.5625)));max-width:none;max-height:none;overflow:hidden}dialog::backdrop{background:rgba(31,21,36,.9)}
dialog iframe{display:block;width:100%;aspect-ratio:var(--r,.5625);border:0;background:#000}dialog div{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:6px 8px 6px 16px;font-size:15px}dialog button{font:500 16px U,sans-serif;min-height:44px;padding:0 14px;background:none;border:0;color:#fff;cursor:pointer}
@media(max-width:900px){.hero{height:auto;padding-bottom:40px;display:flex;flex-direction:column}.gw{position:relative;height:0;z-index:0}.gw span{font-size:calc(97vw/var(--k))}.fg0{position:relative;inset:auto;grid-template-rows:auto;margin-top:12vw;height:auto}.fg0 div{height:auto;width:min(80vw,46svh)}
.tl0,.rt{position:relative;left:auto;right:auto;bottom:auto;width:auto;padding-inline:var(--g)}.tl0{order:3;padding-top:28px}.tl0 h1{font-size:clamp(36px,9.6vw,64px)}.rt{order:4;padding-top:32px}
.lg2 p{flex-basis:100%}.wk{height:auto;padding-bottom:0;display:flow-root}.tw{position:relative;right:auto;top:auto;width:132vw;margin:10vw 0 -14vw -14vw;gap:2.4vw}.tw>div{gap:2.4vw}.tw .pl{width:44px;height:44px}
.stk article{grid-template-columns:minmax(0,1fr);align-content:start;padding-block:64px 0;min-height:auto}.ph{width:min(86%,360px);height:560px;margin-bottom:-90px}.a2{grid-template-columns:minmax(0,1fr)!important}.cast{height:96vw;margin-bottom:0;margin-inline:-6px}.cast span{bottom:0;font-size:16px;padding:40px 10px 12px}.cast div:nth-child(2){margin-top:0}.pr .t2,.fq{grid-template-columns:minmax(0,1fr)}
.cr .w{padding-bottom:104vw}.cr .fx{height:auto;width:94vw;right:0;bottom:-24vw}.star{right:-30vw;bottom:-30vw;width:150vw}.tk{grid-template-columns:1fr 1fr}.tk>div{grid-column:1/-1;padding:52px var(--g) 64px}}
@media(max-width:560px){.lg2 li{height:26px;scale:.86;transform-origin:left}.lg2 ul{gap:18px 24px;justify-content:flex-start}.cmp textarea{height:5.4em}.cmp .b{width:100%}.pr dl{grid-template-columns:1fr}.pr dl div{display:flex;justify-content:space-between;align-items:baseline;padding:14px 0;border-bottom:1px solid var(--p2)}.ph{border-radius:44px}.sn{border-radius:34px;padding:22px 18px}}
@media(min-width:901px) and (max-height:800px){.gw span{font-size:min(calc(94vw/var(--k)),49svh)}.tl0 p{display:none}.tl0 h1{margin-bottom:18px}}
@media(min-width:1180px){.hero{height:clamp(600px,calc(100svh - 84px),1600px)}}
@media(prefers-reduced-motion:reduce){.gw span,.fg0 div,.hero{transition:none!important}}
`;

const JS = `(()=>{const $=(q,r=document)=>r.querySelector(q),A=(q,r=document)=>[...r.querySelectorAll(q)],H=$(".hero"),K=A(".sc button"),G=A(".gw span"),F=A(".fg0 div"),W=$(".wf"),z=$(".pz"),d=$("dialog"),R=document.documentElement,still=matchMedia("(prefers-reduced-motion:reduce)").matches;let i=0,t,n=0,off=still,vis=false;
const go=k=>{i=k;[G,F].forEach(l=>l.forEach((e,j)=>e.classList.toggle("on",j===k)));K.forEach((b,j)=>b.setAttribute("aria-pressed",j===k));R.dataset.s=K[k].dataset.k;$("meta[name=theme-color]").content=getComputedStyle(R).getPropertyValue("--bg");W.dataset.v=K[k].dataset.v},
halt=()=>{clearTimeout(t);H.classList.remove("run")},next=()=>{halt();if(off||!vis||d.open)return;void H.offsetWidth;H.classList.add("run");t=setTimeout(()=>{if(++n>11)return stop();go((i+1)%K.length);next()},5000)},stop=()=>{off=true;halt();z.textContent="Play"};
K.forEach((b,k)=>b.onclick=()=>{stop();go(k)});z.onclick=()=>{if(off){off=false;n=0;z.textContent="Pause";next()}else stop()};if(still)z.textContent="Play";
new IntersectionObserver(e=>{vis=e[0].isIntersecting;next()},{threshold:.25}).observe(H);
if(!still&&matchMedia("(hover:hover)").matches)H.addEventListener("pointermove",e=>H.style.setProperty("--mx",((e.clientX/innerWidth-.5)*-26).toFixed(1)+"px"),{passive:true});
const play=b=>{halt();const r=b.dataset.w?1.7778:.5625;d.style.setProperty("--r",r);const f=$("iframe",d);f.src="https://www.youtube-nocookie.com/embed/"+b.dataset.v+"?autoplay=1&rel=0&playsinline=1";$("a",d).href="https://www.youtube.com/watch?v="+b.dataset.v;d.showModal();$("button",d).focus()};
W.onclick=()=>play(W);A(".tw button").forEach(b=>b.onclick=()=>play(b));$("button",d).onclick=()=>d.close();d.onclick=e=>{if(e.target===d)d.close()};d.addEventListener("close",()=>{$("iframe",d).removeAttribute("src");next()});
const x=$("#need");A(".id button").forEach(b=>b.onclick=()=>{x.value=b.dataset.t;x.focus()});
const f=$("#fee"),P=+f.dataset.p,m=v=>"\\u20b9"+v.toLocaleString("en-IN"),c=()=>{const v=+f.value,a=Math.round(v*P/100),g=Math.round(a*.18);$("#o").textContent=m(v+a+g);$("#c1").textContent=$("#c0").textContent=m(v);$("#c2").textContent=m(a);$("#c3").textContent=m(g);f.setAttribute("aria-valuetext",m(v))};f.oninput=c;c()})()`;

export const homeHtml = ({ pct = 15 } = {}) => {
  const p = price(20000, pct), faq = FAQ(pct);
  const cut = (n, w, h, alt, a, cls = "") => `<img${cls} src="/site/cut-${n}-l.webp" srcset="/site/cut-${n}-s.webp 480w,/site/cut-${n}-l.webp ${w}w" sizes="(max-width:900px) 88vw, 44vw" width="${w}" height="${h}" alt="${alt}" ${a}>`;
  const bar = '<div class="bar"><img src="/img/colatch-lockup-nodesc.svg" alt="" width="92" height="29" loading="lazy"><span></span></div>';
  const body = `
<section class="hero"><div class="gw" aria-hidden="true">${SCENES.map(([k, w, em], i) => `<span style="--k:${em}"${i ? "" : ' class="on"'}>${w}</span>`).join("")}</div>
<div class="fg0">${SCENES.map(([k, , , n, w, h, who, what], i) => `<div style="--w:${w};--h:${h};--a:${(h / w).toFixed(3)}"${i ? "" : ' class="on"'}>${cut(n, w, h, `${who} ${what}`, i ? 'loading="lazy"' : 'fetchpriority="high"')}</div>`).join("")}</div>
<div class="tl0"><h1>Book the right creators for your brand.</h1><p>Tell us who you need. Our team sends you a shortlist, usually in 2 working days.</p><div class="row"><a class="b" href="/brief">Post a brief</a><a class="b ol" href="/join">I'm a creator</a></div></div>
<div class="rt"><ul class="sc" aria-label="Kinds of creators">${SCENES.map(([k, w, , , , , who, what, v], i) => `<li><button type="button" data-k="${k}" data-v="${v}" aria-pressed="${!i}"><b>${w}</b><span>${what}</span></button></li>`).join("")}</ul>
<div class="wr"><button type="button" class="wf" data-v="${SCENES[0][8]}"><span class="pl">${PLAY}</span>Watch the film</button><button type="button" class="pz">Pause</button></div></div></section>

<section class="w"><div class="lg2"><p class="m">Some of the brands our agency has worked with</p><ul>${logo("sbi", "svg", "SBI", 84)}${logo("axis-bank", "webp", "Axis Bank", 124)}${logo("tanishq", "svg", "Tanishq", 108)}${logo("dream11", "svg", "Dream11", 104)}${logo("times-of-india", "svg", "The Times of India", 150)}${logo("honda", "png", "Honda", 130)}</ul></div></section>

<section class="dk" id="work"><div class="wk"><div class="w tt"><h2 class="xl">Real<br>people.<br>Real<br>reels.</h2><p>Creator campaigns our agency has run. Tap any one to watch it.</p><p><a href="https://colatch.com/work">See all our work</a></p></div>
<div class="tw">${WALL.map((c) => `<div>${c.map(([n, s, w, h, t, v, wide]) => `<button type="button" data-v="${v}"${wide ? ' data-w="1"' : ""} aria-label="Play ${t}"><img ${s ? `src="/site/${n}-${w}.webp" srcset="/site/${n}-${s}.webp ${s}w,/site/${n}-${w}.webp ${w}w" sizes="(max-width:900px) 44vw, 29vw"` : `src="/site/${n}.webp"`} width="${w}" height="${h}" alt="" loading="lazy"><span class="pl">${PLAY}</span></button>`).join("")}</div>`).join("")}</div></div>
<div class="led"><ul class="w"><li>Reliance Mart<span class="m num">65 creator reels</span></li><li>Rominus<span class="m num">54 creator reels</span></li><li>Realme<span class="m num">28 creator reels</span></li><li>JioMart<span class="m num">8 creator videos</span></li></ul></div></section>

<section class="w s"><form class="cmp" action="/brief"><label for="need">Who do you need? Write it like a WhatsApp message.</label><textarea id="need" name="need" maxlength="600" placeholder="4 Bhangra dancers in Delhi for a festive kurta launch"></textarea>
<div class="ro"><div class="id"><span class="m">Try one:</span>${IDEAS.map(([a, b]) => `<button type="button" data-t="${b}">${a}</button>`).join("")}</div><button class="b">Continue with this brief</button></div></form></section>

<section class="stk" id="how"><h2 class="v">How a booking works</h2>
<article class="a1"><div><h3>Post your brief</h3><p>Say who you need, which city, what they should post and when. It's free, and the form tells you if something is missing.</p></div>
<div class="ph" aria-hidden="true"><div class="sn">${bar}<p class="lb" style="margin:0 0 6px;font-size:14px">Describe the campaign</p><div class="tx0">We are launching a festive kurta range and need 4 Bhangra dancers in Delhi or Chandigarh, 50K+ followers, Punjabi audience.</div><p class="lb" style="margin:14px 0 0;font-size:14px">Brief strength 86</p><div class="mt"><i></i></div><dl><div><dt>City</dt><dd>Delhi, Chandigarh</dd></div><div><dt>Followers</dt><dd>50K+</dd></div><div><dt>Language</dt><dd>Punjabi</dd></div></dl><div class="go">Find my creators</div></div></div></article>
<article class="a2"><div><h3>Pick your people</h3><p>Our team reads every brief and sends you creators who fit, each with a price. Creators see the campaign. Your budget, name and phone number stay with us.</p></div>
<div class="cast" aria-hidden="true">${[["festive", 960, 1088, "Food"], ["fashion", 708, 1034, "Style"], ["axis", 714, 934, "Money"]].map(([n, w, h, t]) => `<div>${cut(n, w, h, "", 'loading="lazy"')}<span>${t}</span></div>`).join("")}</div></article>
<article class="a3"><div><h3>Approve the work</h3><p>You pay Colatch by bank transfer before work starts. We pay the creator after the post is live and checked. Everything sits on one deal page.</p></div>
<div class="ph" aria-hidden="true"><div class="sn">${bar}<ul class="ev"><li><b>Payment received</b><span>Bank reference on record</span></li><li><b>Draft sent</b><span>Approve it, or ask for changes</span></li><li><b>Draft approved</b><span>The creator can post</span></li><li><b>Post is live</b><span>Our team checks the link</span></li><li><b>Creator paid</b><span>Bank reference on record</span></li></ul></div></div></article></section>

<section class="pr" id="pricing"><div class="w s"><div class="t2"><h2 class="big" style="font-weight:700">What it costs</h2><p>You pay the creator's fee, plus ${pct}% to Colatch for finding them and running the deal. Posting a brief is free.</p></div>
<output id="o" for="fee">${inr(p.all)}</output><label for="fee"><span>Drag to set what the creator charges</span><b class="num" id="c0" style="font-weight:500">${inr(p.fee)}</b></label><input id="fee" type="range" min="5000" max="80000" step="1000" value="20000" data-p="${pct}">
<dl><div><dt>Creator's fee</dt><dd class="num" id="c1">${inr(p.fee)}</dd></div><div><dt>Colatch fee, ${pct}%</dt><dd class="num" id="c2">${inr(p.c)}</dd></div><div><dt>GST, 18% on our fee only</dt><dd class="num" id="c3">${inr(p.g)}</dd></div></dl><p class="m sm q">Book the same creator again and our fee is 12%. A shortlist in 6 working hours adds 5% of creator fees.</p></div></section>

<section class="cr">${STAR}${cut("tech", 960, 1195, "A creator in a coral shirt from a JioMart reel", 'loading="lazy"', ' class="fx"')}<div class="w"><h2 class="xl">Creators,<br>get paid.</h2><ul><li>You set your own rates.</li><li>You see briefs that match your work, city and language.</li><li>The brand pays before you start shooting.</li><li>Colatch never charges creators.</li></ul><div class="row"><a class="b" href="/join">Join free</a><a class="b ol" href="/creator/login">Creator login</a></div></div></section>

<section class="w s"><div class="fq"><div><h2 class="big">Common questions</h2><p style="margin-top:20px"><a href="/faq">Read all questions</a></p></div><div>${faq.map(([q, a]) => `<details><summary>${q}</summary><p class="m">${a}</p></details>`).join("")}</div></div></section>

<section class="tk"><figure>${pic("dharmishtha", 640, 640, "Portrait of Dharmishtha Mehta")}<figcaption><b>Dharmishtha Mehta</b>Founder</figcaption></figure><figure>${pic("kshitij", 640, 640, "Portrait of Kshitij Mehta")}<figcaption><b>Kshitij Mehta</b>Co-Founder</figcaption></figure>
<div><h2>Not sure what to ask for? Call us.</h2><p>Tell us about the product and the budget, and we will suggest the kind of creators that make sense. Monday to Saturday, 10&nbsp;am to 7&nbsp;pm.</p><div class="row"><a class="b" href="tel:${CO.tel}">${CO.phone}</a><a class="b ol" href="/contact">Contact the team</a></div></div></section>
<section class="sg"><p>Make your brand matter.</p></section>
<dialog aria-label="Campaign film"><iframe title="Campaign film" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe><div><a href="https://www.youtube.com/@Colatchentertainment" target="_blank" rel="noopener">Watch on YouTube</a><button type="button">Close</button></div></dialog>`;
  return page({
    path: "/", title: "Colatch Connect: book Indian creators for your brand", desc: "Post a brief and get a shortlist of Indian creators, usually in 2 working days. Colatch handles the deal, the drafts and the creator's payment.",
    css: CSS, body, preload: '<link rel="preload" as="image" type="image/webp" fetchpriority="high" href="/site/cut-festive-l.webp" imagesrcset="/site/cut-festive-s.webp 480w,/site/cut-festive-l.webp 960w" imagesizes="(max-width:900px) 88vw, 44vw"><link rel="preload" href="/site/ubuntu-700.woff2" as="font" type="font/woff2" crossorigin>', script: `<script>${JS}</script>`,
    ld: { "@context": "https://schema.org", "@graph": [
      { "@type": "Organization", "@id": "https://colatch.com/#organization", name: "Colatch", legalName: "Colatch Media Pvt Ltd", url: "https://colatch.com", logo: `${SITE}/img/icon-512.png`, telephone: CO.tel, email: CO.mail, sameAs: ["https://www.instagram.com/colatchofficial/", "https://www.linkedin.com/company/colatch"] },
      { "@type": "WebSite", name: "Colatch Connect", url: SITE + "/", publisher: { "@id": "https://colatch.com/#organization" } },
      { "@type": "FAQPage", mainEntity: faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) }] },
  });
};
