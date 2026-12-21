import { ILLUSTRATION_COLOURS } from "./recap/illustrations.ts";
import { MUSIC_AUDIO, MUSIC_SCRIPT, musicButton } from "./wrap-music.ts";
import type { Card, CardColour } from "./types.js";

const esc = (s: string | undefined) =>
  (s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

// Token names and values mirror brand/tokens.css (generated from brand/brand.json).
const TOKENS = `:root{--paper:#ffffff;--tissue:#e9ecef;--port:#5c0f2c;--port-faded:#7f4a5c;--baize:#00804d;--custard:#ffe14d;--violet:#c3aeff;
--font-display:"Shrikhand","Georgia",serif;--font-body:"Figtree",system-ui,sans-serif;
--text-number:400 6.5rem/0.9 var(--font-display);--text-headline:400 2.5rem/1.06 var(--font-display);--text-pun:400 1.75rem/1.06 var(--font-display);
--text-label:600 1.1875rem/1.2 var(--font-body);--text-button:600 1.0625rem/1 var(--font-body);--text-body:500 1rem/1.45 var(--font-body);--text-note:500 .8125rem/1.35 var(--font-body);
--space-1:4px;--space-2:8px;--space-3:12px;--space-4:16px;--space-5:24px;--space-6:32px;--space-7:48px;--space-8:64px;--radius-block:0;--radius-pill:999px}`;

// The Worker serves these itself (workers/api/public, from scripts/sync-viewer-assets.sh).
const ASSET = "/api/v1/viewer";
const FONTS = `@font-face{font-family:"Figtree";src:url(${ASSET}/fonts/Figtree.ttf) format("truetype");font-weight:300 900;font-display:swap}
@font-face{font-family:"Shrikhand";src:url(${ASSET}/fonts/Shrikhand-Regular.ttf) format("truetype");font-weight:400;font-display:swap}`;

// Text colour per card colour, only the pairs the brand allows.
const INK: Record<CardColour, string> = {
  baize: "var(--paper)",
  custard: "var(--port)",
  violet: "var(--port)",
  port: "var(--paper)",
  paper: "var(--port)",
};
const LOGO: Record<CardColour, string> = {
  baize: "wrapsody-on-green.svg",
  custard: "wrapsody-on-yellow.svg",
  violet: "wrapsody-on-lilac.svg",
  port: "wrapsody-on-maroon.svg",
  paper: "wrapsody-on-white.svg",
};
const SITE = "https://wrapsody.lol";
const IMAGES = new Set([...Object.keys(ILLUSTRATION_COLOURS), "ginger"]);
// Stories shared before the new name can ask for pictures that have gone.
const RENAMED: Record<string, string> = { hands: "unwrap", gift: "bubble" };

// Cards are drawn on a 360 x 640 canvas and scaled with the card's width (var(--u) is one canvas pixel),
// so the picture zone and the text zone never overlap and text is sized to fit, not cut off.
const INNER = 312;
export function fit(text: string, max: number, min: number, height: number, k: number, lh: number): number {
  const len = Math.max(text.length, 1);
  for (let s = max; s > min; s -= 2) {
    const lines = Math.ceil((len * k * s * 1.12) / INNER);
    if (lines * s * lh <= height) return s;
  }
  return min;
}
const px = (n: number) => `calc(${n} * var(--u))`;
const DISPLAY = 0.62; // average character width of Shrikhand, in ems
const BODY = 0.5; // and of Figtree

/** Share and copy buttons for the link of the page being viewed. The script fills in the address and wires them up. */
const shareBlock = () =>
  `<p class="shareurl link" aria-live="polite"></p><div class="row2"><button class="pill" type="button" data-share>Share</button><button class="pill sec" type="button" data-copy>Copy link</button></div>`;

/** The sign-up form: one address, kept for news of the next Wrapsody. The script posts it. */
const signupBlock = () =>
  `<form class="signup" novalidate><label class="label" for="su-email">Want the next one? Get news of the next Wrapsody.</label><div class="row2"><input id="su-email" class="field" type="email" inputmode="email" autocomplete="email" placeholder="you@example.com" required><button class="pill" type="submit">Sign up</button></div><p class="said" role="status" aria-live="polite"></p></form>`;

function cardHtml(c: Card, i: number, total: number): string {
  const image = RENAMED[c.image ?? ""] ?? c.image;
  const img = image && IMAGES.has(image) ? `<img src="${ASSET}/img/${image}.webp" alt="">` : "";
  const stay = c.kind === "poem" ? " data-stay" : "";
  let body = "";
  if (c.kind === "cover") {
    const num = c.number ?? "";
    const numPx = Math.min(104, Math.floor(INNER / (Math.max(num.length, 1) * 0.66)));
    const titlePx = fit(c.title ?? "", 40, 22, 150, DISPLAY, 1.06);
    body = `<p class="num" style="font-size:${px(numPx)}">${esc(num)}</p><p class="label">${esc(c.label)}</p><h2 class="head" style="font-size:${px(titlePx)}">${esc(c.title)}</h2>`;
  } else if (c.kind === "pun") {
    const size = fit(c.punchline ?? "", 44, 22, 250, DISPLAY, 1.06);
    body = `${c.kicker ? `<p class="label one">${esc(c.kicker)}</p>` : ""}<p class="pun" style="font-size:${px(size)}">${esc(c.punchline)}</p>`;
  } else if (c.kind === "persona" && c.persona) {
    const p = c.persona;
    const text = [p.story, p.toast].filter(Boolean).join(" ");
    const size = fit(text, 24, 15, 230, BODY, 1.3);
    body = `<p class="head" style="color:var(--custard);font-size:${px(fit(p.archetype, 40, 24, 50, DISPLAY, 1.06))}">${esc(p.archetype)}</p><p class="label">${esc(p.person)}</p><p class="toast" style="font-size:${px(size)}">${esc(text)}</p>`;
  } else if (c.kind === "story" || c.kind === "toast" || c.kind === "poem") {
    const names = c.people?.length ? `<p class="names">${esc(new Intl.ListFormat("en-GB").format(c.people))}</p>` : "";
    const title = `<h2 class="head">${esc(c.title)}</h2>`;
    if (c.kind === "story") {
      body = `${title}<p class="prose">${esc(c.body)}</p>${names}`;
    } else if (c.kind === "toast") {
      body = `${(c.toasts ?? []).map((t) => `<div class="toast-entry"><h2 class="head">${esc(t.title)}</h2><p class="prose">${esc(t.body)}</p></div>`).join("")}${names}`;
    } else {
      body = `${title}${(c.verses ?? []).map((verse) => `<p class="prose verse">${esc(verse)}</p>`).join("")}`;
    }
    const callout = c.number ? `<div class="callout"><p class="num${c.number.length > 8 ? " xwide" : c.number.length > 5 ? " wide" : ""}">${esc(c.number)}</p><p class="label">${esc(c.label)}</p></div>` : "";
    return `<section class="card story-deck" style="background:var(--${c.colour});color:${INK[c.colour]}" role="group" aria-roledescription="slide" aria-label="${i + 1} of ${total}: ${esc(c.alt)}" data-i="${i}" data-bg="${c.colour}" data-ink="${INK[c.colour]}"${stay}><div class="in"><img class="logo" src="${ASSET}/img/${LOGO[c.colour]}" alt="Wrapsody">${img || callout ? `<div class="feature">${callout}<div class="art">${img}</div></div>` : ""}<div class="copy" role="region" aria-label="${esc(c.title)}" tabindex="0">${body}</div></div></section>`;
  } else if (c.kind === "share") {
    const tiles = (c.tiles ?? []).map((t) => `<li><b>${esc(t.value)}</b> ${esc(t.label)}</li>`).join("");
    body = `<h2 class="head" style="font-size:${px(fit(c.title ?? "", 40, 24, 100, DISPLAY, 1.06))}">${esc(c.title)}</h2><ul class="tiles">${tiles}</ul>${shareBlock()}${signupBlock()}<p class="end"><a class="pill sec" href="${SITE}/">Wrap your own chat</a></p><p class="end"><a class="plain" href="${SITE}/">wrapsody.lol</a></p>`;
  }
  return `<section class="card" style="background:var(--${c.colour});color:${INK[c.colour]}" role="group" aria-roledescription="slide" aria-label="${i + 1} of ${total}: ${esc(c.alt)}" data-i="${i}" data-bg="${c.colour}" data-ink="${INK[c.colour]}"${stay}><div class="in"><img class="logo" src="${ASSET}/img/${LOGO[c.colour]}" alt="Wrapsody"><div class="pic">${img}</div><div class="txt">${body}</div></div></section>`;
}

const PAGE_CSS = `
*{box-sizing:border-box}html,body{height:100%}body{margin:0;background:var(--port);color:var(--port);font:var(--text-body);overflow:hidden;overscroll-behavior:none;-webkit-tap-highlight-color:transparent}
/* The stage fills the screen and takes the colour of the slide, so a tall phone or a wide laptop has no empty bands. */
.stage{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;transition:background-color .3s}
.deck{position:relative;width:min(100vw,calc(100dvh * 9 / 16));height:min(100dvh,calc(100vw * 16 / 9));overflow:hidden;touch-action:pan-y}
.card{position:absolute;inset:0;opacity:0;visibility:hidden;transition:opacity .25s,visibility .25s;container-type:inline-size}
.card.on{opacity:1;visibility:visible}
.seg{position:absolute;z-index:5;top:max(8px,env(safe-area-inset-top));left:12px;right:12px;display:flex;gap:4px;pointer-events:none}
.seg i{flex:1;height:3px;border-radius:2px;position:relative;overflow:hidden}.seg i::before{content:"";position:absolute;inset:0;background:currentColor;opacity:.3}
.seg b{position:absolute;inset:0;background:currentColor;transform:scaleX(0);transform-origin:left}.seg i.done b{transform:scaleX(1)}
.seg i.now b{transform:scaleX(1)}.seg.auto i.now b{transform:scaleX(0);animation:fill var(--d,7s) linear forwards}.seg.held i.now b{animation-play-state:paused}
@keyframes fill{to{transform:scaleX(1)}}
.ctl{position:absolute;z-index:5;top:max(18px,calc(env(safe-area-inset-top) + 10px));right:12px;display:flex;gap:4px}
.ctl .chip{min-height:32px;padding:0 9px;border-radius:var(--radius-pill);border:2px solid currentColor;background:transparent;color:inherit;font:600 11.5px/1 var(--font-body);cursor:pointer}
.hint{position:absolute;z-index:5;left:0;right:0;bottom:max(6px,env(safe-area-inset-bottom));text-align:center;font:600 12px/1.2 var(--font-body);pointer-events:none;transition:opacity .4s}
.hint.off{opacity:0}
.stage{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}.ctl,.seg,.hint{transition:opacity .2s}.deck.hold .ctl,.deck.hold .hint{opacity:0;pointer-events:none}
.sr{position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}.sr:focus{width:auto;height:auto;clip:auto;margin:0;z-index:6;top:40px;left:12px;padding:8px 12px;background:var(--paper);color:var(--port)}
.in{--u:calc(100cqw / 360);position:absolute;inset:0;padding:calc(24 * var(--u));display:flex;flex-direction:column}
.logo{position:absolute;top:calc(24 * var(--u));left:calc(24 * var(--u));width:calc(96 * var(--u))}
.pic{flex:1 1 0;min-height:0;margin-top:calc(40 * var(--u));display:flex;justify-content:flex-end;align-items:flex-start}
.pic img{max-width:100%;max-height:100%;object-fit:contain;object-position:right top}
.txt{flex:none;margin-top:calc(12 * var(--u));display:flex;flex-direction:column;gap:calc(8 * var(--u))}
.num{font-family:var(--font-display);font-weight:400;line-height:.9;margin:0;white-space:nowrap}.head{font-family:var(--font-display);font-weight:400;line-height:1.06;margin:0}.pun{font-family:var(--font-display);font-weight:400;line-height:1.06;margin:0}
.toast{font-family:var(--font-body);font-weight:600;line-height:1.3;margin:0}
.label{font:600 calc(19 * var(--u))/1.2 var(--font-body);margin:0}.one{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tiles{list-style:none;margin:0;padding:0;display:grid;gap:calc(8 * var(--u))}.tiles li{background:var(--tissue);color:var(--port);padding:calc(12 * var(--u));font:600 calc(19 * var(--u))/1.2 var(--font-body)}
.end{margin:0;text-align:center}.signup{display:grid;gap:calc(6 * var(--u));margin:0}.signup .field{flex:2;min-width:0;min-height:48px;border-radius:var(--radius-pill);border:2px solid currentColor;background:var(--paper);color:var(--port);padding:0 16px;font:500 16px/1 var(--font-body)}.signup .said{margin:0;min-height:1.2em;font:600 calc(14 * var(--u))/1.3 var(--font-body)}.signup .label{font-size:calc(15 * var(--u));margin:0}.row2{display:flex;gap:calc(8 * var(--u))}.row2 .pill{flex:1;min-height:48px;width:auto}.pill.sec{background:var(--paper);color:var(--port)}.link{margin:0;font:600 calc(15 * var(--u))/1.3 var(--font-body);overflow-wrap:anywhere;opacity:.9}.intro .head{overflow-wrap:anywhere}.intro .txt{padding-bottom:calc(20 * var(--u))}.pill,.btn{display:flex;align-items:center;justify-content:center;min-height:52px;border-radius:var(--radius-pill);font:var(--text-button);text-decoration:none;background:var(--port);color:var(--paper);border:2px solid var(--port);width:100%;cursor:pointer}
.btn.sec{background:var(--paper);color:var(--port)}.btn:disabled{background:var(--tissue);color:var(--port-faded);border-color:var(--tissue)}
.plain{color:inherit;font:500 calc(13 * var(--u))/1.35 var(--font-body)}
.story-deck .in{padding-top:calc(66 * var(--u))}
.story-deck .feature{height:calc(144 * var(--u));flex:none;display:flex;align-items:center;gap:calc(10 * var(--u))}
.story-deck .callout{flex:1.4;min-width:0}.story-deck .num{font-size:calc(52 * var(--u));white-space:normal;overflow-wrap:anywhere}.story-deck .num.wide{font-size:calc(35 * var(--u))}.story-deck .num.xwide{font-size:calc(26 * var(--u))}
.story-deck .art{height:100%;flex:1;min-width:0;text-align:right}.story-deck .art img{height:100%;max-width:100%;object-fit:contain}
.story-deck .copy{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;padding:calc(12 * var(--u)) calc(4 * var(--u)) calc(2 * var(--u))}
.story-deck .head{font-size:calc(30 * var(--u));overflow-wrap:anywhere}
.story-deck .prose{white-space:pre-line;font-size:calc(19 * var(--u));line-height:1.35;margin:calc(10 * var(--u)) 0}
.story-deck .names{font:600 calc(15 * var(--u))/1.3 var(--font-body);margin:calc(12 * var(--u)) 0 0}
.story-deck .toast-entry+.toast-entry,.story-deck .verse+.verse{margin-top:calc(22 * var(--u))}
.gone{background:var(--custard);padding:var(--space-5);min-height:60vh;display:flex;flex-direction:column;justify-content:flex-end}
@media (prefers-reduced-motion:reduce){.card,.stage,.hint{transition:none}}
`;

/** What a chat app shows when the link is shared: a title, a line and the landing page's picture. */
const SHARE_IMAGE = "https://wrapsody.lol/img/share.jpg";
const preview = (title: string) =>
  [
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="Wrapsody">`,
    `<meta property="og:title" content="${esc(title)}">`,
    `<meta property="og:description" content="You said it. We wrapped it.">`,
    `<meta name="description" content="You said it. We wrapped it.">`,
    `<meta property="og:image" content="${SHARE_IMAGE}">`,
    `<meta property="og:image:type" content="image/jpeg">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    `<meta property="og:image:alt" content="The Wrapsody logo beside a man laughing helplessly">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:image" content="${SHARE_IMAGE}">`,
  ].join("");

const HEAD = (title: string, shared = false) =>
  `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="theme-color" content="#5c0f2c"><meta name="robots" content="noindex,nofollow"><title>${esc(title)}</title>${shared ? preview(title) : ""}<style>${FONTS}${TOKENS}${PAGE_CSS}</style></head>`;

/** The opening slide: what this is and whose chat it is, so nobody lands cold on a number. */
function introHtml(chatName: string, year: number, total: number): string {
  const size = fit(chatName, 56, 28, 230, DISPLAY, 1.06);
  return `<section class="card intro" style="background:var(--custard);color:var(--port)" role="group" aria-roledescription="slide" aria-label="1 of ${total}: ${esc(chatName)}, wrapped" data-i="0" data-bg="custard" data-ink="var(--port)"><div class="in"><img class="logo" src="${ASSET}/img/${LOGO.custard}" alt="Wrapsody"><div class="pic"><img src="${ASSET}/img/unwrap.webp" alt=""></div><div class="txt"><p class="label">Wrapsody ${year}</p><h1 class="head" style="font-size:${px(size)}">${esc(chatName)}</h1><p class="label">Your group chat, wrapped.</p></div></div></section>`;
}

/** The closing slide, for wraps that don't end on a share card: send it on, or wrap another chat. */
function outroHtml(i: number, total: number): string {
  return `<section class="card outro" style="background:var(--baize);color:var(--paper)" role="group" aria-roledescription="slide" aria-label="${i + 1} of ${total}: Send it to the group" data-i="${i}" data-bg="baize" data-ink="var(--paper)"><div class="in"><img class="logo" src="${ASSET}/img/${LOGO.baize}" alt="Wrapsody"><div class="pic"><img src="${ASSET}/img/bubble.webp" alt=""></div><div class="txt"><h2 class="head" style="font-size:${px(40)}">Send it to the group.</h2>${shareBlock()}${signupBlock()}<p class="end"><a class="pill sec" href="${SITE}/">Wrap another chat</a></p><p class="end"><a class="plain" href="${SITE}/">wrapsody.lol</a></p></div></div></section>`;
}

export function viewerPage(chatName: string, cards: Card[], year = new Date().getFullYear()): string {
  const hasShare = cards.some((c) => c.kind === "share");
  const total = cards.length + 1 + (hasShare ? 0 : 1);
  const slides = [introHtml(chatName, year, total), ...cards.map((c, i) => cardHtml(c, i + 1, total)), ...(hasShare ? [] : [outroHtml(total - 1, total)])].join("");
  const segs = Array.from({ length: total }, () => "<i><b></b></i>").join("");
  return `${HEAD(`${chatName} on Wrapsody`, true)}<body><div class="stage" id="stage"><div class="deck" id="deck" role="region" aria-roledescription="slideshow" aria-label="${esc(chatName)}, wrapped">${slides}
<div class="seg" id="seg" aria-hidden="true">${segs}</div>
<div class="ctl"><button class="chip" id="play" type="button" aria-pressed="false">Pause</button>${musicButton("chip")}<button class="chip" id="full" type="button" hidden>Full screen</button></div>
<p class="hint" id="hint" aria-hidden="true">Tap to keep going</p>
<button class="sr" id="back" type="button">Go back</button><button class="sr" id="next" type="button">Keep unwrapping</button>
</div></div>
${MUSIC_AUDIO}
<script>
const seg=document.getElementById('seg'),playBtn=document.getElementById('play'),stage=document.getElementById('stage'),deck=document.getElementById('deck'),cs=[...deck.querySelectorAll('.card')],segs=[...seg.children],hint=document.getElementById('hint'),full=document.getElementById('full');
${MUSIC_SCRIPT}
const BG={baize:'#00804d',custard:'#ffe14d',violet:'#c3aeff',port:'#5c0f2c',paper:'#ffffff'};
// Slides move on by themselves, longer for the ones with more to read. The poem and the last slide stay until you tap. Pause stops the clock and Play starts it again.
const dur=c=>Math.min(12000,Math.max(5000,3500+c.textContent.length*45));
const can=()=>i<cs.length-1&&!('stay' in cs[i].dataset);
// Press and hold anywhere to pause, as on Instagram: let go and it carries on. The controls tuck away while you hold.
let holding=false,didHold=false,holdT=0,noTapUntil=0;
const halt=()=>seg.classList.toggle('held',!playing||document.hidden||holding);
let playing=!matchMedia('(prefers-reduced-motion:reduce)').matches,i=0;
const label=()=>{playBtn.textContent=playing?'Pause':'Play';playBtn.setAttribute('aria-pressed',String(!playing));halt()};
playBtn.onclick=()=>{playing=!playing;label();if(playing&&!seg.classList.contains('auto')&&can()){seg.style.setProperty('--d',dur(cs[i])+'ms');void seg.offsetWidth;seg.classList.add('auto')}};
seg.addEventListener('animationend',()=>{if(playing&&can())show(i+1)});
document.addEventListener('visibilitychange',halt);
const show=n=>{i=Math.max(0,Math.min(cs.length-1,n));cs.forEach((c,k)=>c.classList.toggle('on',k===i));segs.forEach((s,k)=>{s.className=k<i?'done':k===i?'now':''});seg.classList.remove('auto');void seg.offsetWidth;seg.style.setProperty('--d',dur(cs[i])+'ms');if(playing&&can())seg.classList.add('auto');const c=cs[i];stage.style.background=BG[c.dataset.bg];stage.style.color=c.dataset.ink;if(i>0)hint.classList.add('off');history.replaceState(null,'','#'+(i+1))};
const step=d=>{if(d>0&&i===cs.length-1)show(0);else show(i+d)};
document.getElementById('next').onclick=()=>step(1);document.getElementById('back').onclick=()=>step(-1);
// Tap the right of the screen to go on and the left edge to go back. Links and buttons keep their own taps.
stage.addEventListener('click',e=>{if(e.target.closest('a,button')||Date.now()<noTapUntil)return;const r=deck.getBoundingClientRect();step(e.clientX-r.left<r.width*.3?-1:1)});
const hold=on=>{holding=on;deck.classList.toggle('hold',on);halt();if(on)didHold=true};
stage.addEventListener('pointerdown',e=>{if(e.target.closest('a,button'))return;didHold=false;clearTimeout(holdT);holdT=setTimeout(()=>hold(true),250)});
const letGo=()=>{clearTimeout(holdT);if(holding){hold(false);noTapUntil=Date.now()+350}};
for(const t of['pointerup','pointercancel','pointerleave'])stage.addEventListener(t,letGo);
stage.addEventListener('contextmenu',e=>{if(holding||didHold)e.preventDefault()});
let x0=null,y0=null;
stage.addEventListener('touchstart',e=>{x0=e.touches[0].clientX;y0=e.touches[0].clientY},{passive:true});
stage.addEventListener('touchend',e=>{if(x0===null)return;if(didHold){x0=null;didHold=false;return}const dx=e.changedTouches[0].clientX-x0,dy=e.changedTouches[0].clientY-y0;x0=null;if(Math.abs(dx)>48&&Math.abs(dx)>Math.abs(dy)*1.5){step(dx<0?1:-1);e.preventDefault()}});
document.addEventListener('keydown',e=>{if(e.target.closest&&e.target.closest('button,a'))return;if(e.key==='ArrowRight'||e.key===' '||e.key==='Enter'){e.preventDefault();step(1)}else if(e.key==='ArrowLeft'){e.preventDefault();step(-1)}});
// Full screen where the browser allows it. iPhone Safari does not, so there the page simply fills the screen it has.
const fs=()=>document.fullscreenElement||document.webkitFullscreenElement;
if(document.fullscreenEnabled||document.webkitFullscreenEnabled){full.hidden=false;
full.onclick=()=>{if(fs())(document.exitFullscreen||document.webkitExitFullscreen).call(document);else(stage.requestFullscreen||stage.webkitRequestFullscreen).call(stage)};
const flabel=()=>{full.textContent=fs()?'Exit full screen':'Full screen'};document.addEventListener('fullscreenchange',flabel);document.addEventListener('webkitfullscreenchange',flabel)}
// Share the page's own address (without the slide number): the share sheet where the phone has one, else WhatsApp.
const here=()=>location.origin+location.pathname;
document.querySelectorAll('.shareurl').forEach(e=>{e.textContent=here().replace('https://','').replace('http://','')});
document.querySelectorAll('[data-share]').forEach(b=>{b.onclick=async()=>{if(navigator.share){try{await navigator.share({title:document.title,url:here()})}catch(e){}}else{window.open('https://wa.me/?text='+encodeURIComponent(document.title+' '+here()),'_blank','noopener')}}});
document.querySelectorAll('[data-copy]').forEach(b=>{b.onclick=async()=>{try{await navigator.clipboard.writeText(here());b.textContent='Copied'}catch(e){window.prompt('Copy this link',here())}}});
document.querySelectorAll('.signup').forEach(f=>{f.addEventListener('submit',async e=>{e.preventDefault();const input=f.querySelector('input'),note=f.querySelector('.said'),btn=f.querySelector('button');const email=input.value.trim();if(!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$/.test(email)){note.textContent='That email does not look right.';input.focus();return}btn.disabled=true;note.textContent='';try{const r=await fetch('/api/v1/signup',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email})});if(!r.ok)throw 0;input.value='';input.disabled=true;btn.textContent='Done';note.textContent='You are on the list. Thank you.'}catch(err){btn.disabled=false;note.textContent='Could not sign you up just now. Try again in a bit.'}})});
label();const start=parseInt(location.hash.slice(1),10);show(start>0?start-1:0);
</script></body></html>`;
}

export function gonePage(): string {
  return `${HEAD("Gone")}<body><div class="gone"><h1 class="pun" style="font:var(--text-pun)">That one is gone.</h1></div></body></html>`;
}
