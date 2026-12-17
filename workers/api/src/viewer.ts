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
const ASSET = "/pundora/api/v1/viewer";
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
const SITE = "https://build40for40.com/wrapsody";
const IMAGES = new Set(["man", "woman", "unwrap", "pint", "loaf", "owl", "thumb", "wave", "bubble", "ginger"]);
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

function cardHtml(c: Card, i: number, total: number): string {
  const image = RENAMED[c.image ?? ""] ?? c.image;
  const img = image && IMAGES.has(image) ? `<img src="${ASSET}/img/${image}.webp" alt="">` : "";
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
    const callout = c.number ? `<div class="callout"><p class="num${c.number.length > 8 ? " wide" : ""}">${esc(c.number)}</p><p class="label">${esc(c.label)}</p></div>` : "";
    return `<section class="card story-deck" style="background:var(--${c.colour});color:${INK[c.colour]}" aria-label="${esc(c.alt)}" data-i="${i}"><div class="in"><img class="logo" src="${ASSET}/img/${LOGO[c.colour]}" alt="Wrapsody"><span class="n">${i + 1}/${total}</span>${img || callout ? `<div class="feature">${callout}<div class="art">${img}</div></div>` : ""}<div class="copy" role="region" aria-label="${esc(c.title)}" tabindex="0">${body}</div></div></section>`;
  } else if (c.kind === "share") {
    const tiles = (c.tiles ?? []).map((t) => `<li><b>${esc(t.value)}</b> ${esc(t.label)}</li>`).join("");
    body = `<h2 class="head" style="font-size:${px(fit(c.title ?? "", 40, 24, 100, DISPLAY, 1.06))}">${esc(c.title)}</h2><ul class="tiles">${tiles}</ul><p class="end"><a class="pill" href="${SITE}/">Wrap your own chat</a></p><p class="end"><a class="plain" href="${SITE}/">build40for40.com/wrapsody</a></p>`;
  }
  return `<section class="card" style="background:var(--${c.colour});color:${INK[c.colour]}" aria-label="${esc(c.alt)}" data-i="${i}"><div class="in"><img class="logo" src="${ASSET}/img/${LOGO[c.colour]}" alt="Wrapsody"><span class="n">${i + 1}/${total}</span><div class="pic">${img}</div><div class="txt">${body}</div></div></section>`;
}

const PAGE_CSS = `
*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--port);font:var(--text-body);overflow-x:hidden}
main{padding:var(--space-5)}
.rail{display:flex;gap:var(--space-3);overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;padding-bottom:var(--space-4)}
.rail::-webkit-scrollbar{display:none}
.card{position:relative;flex:0 0 78%;max-width:320px;aspect-ratio:9/16;scroll-snap-align:start;overflow:hidden;border-radius:var(--radius-block);container-type:inline-size}
.in{--u:calc(100cqw / 360);position:absolute;inset:0;padding:calc(24 * var(--u));display:flex;flex-direction:column}
.logo{position:absolute;top:calc(24 * var(--u));left:calc(24 * var(--u));width:calc(96 * var(--u))}
.pic{flex:1 1 0;min-height:0;margin-top:calc(40 * var(--u));display:flex;justify-content:flex-end;align-items:flex-start}
.pic img{max-width:100%;max-height:100%;object-fit:contain;object-position:right top}
.txt{flex:none;margin-top:calc(12 * var(--u));display:flex;flex-direction:column;gap:calc(8 * var(--u))}
.num{font-family:var(--font-display);font-weight:400;line-height:.9;margin:0;white-space:nowrap}.head{font-family:var(--font-display);font-weight:400;line-height:1.06;margin:0}.pun{font-family:var(--font-display);font-weight:400;line-height:1.06;margin:0}
.toast{font-family:var(--font-body);font-weight:600;line-height:1.3;margin:0}
.label{font:600 calc(19 * var(--u))/1.2 var(--font-body);margin:0}.one{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.n{position:absolute;top:calc(24 * var(--u));right:calc(24 * var(--u));font:500 calc(13 * var(--u))/1.35 var(--font-body)}
.tiles{list-style:none;margin:0;padding:0;display:grid;gap:calc(8 * var(--u))}.tiles li{background:var(--tissue);color:var(--port);padding:calc(12 * var(--u));font:600 calc(19 * var(--u))/1.2 var(--font-body)}
.end{margin:0;text-align:center}.pill,.btn{display:flex;align-items:center;justify-content:center;min-height:52px;border-radius:var(--radius-pill);font:var(--text-button);text-decoration:none;background:var(--port);color:var(--paper);border:2px solid var(--port);width:100%;cursor:pointer}
.btn.sec{background:var(--paper);color:var(--port)}.btn:disabled{background:var(--tissue);color:var(--port-faded);border-color:var(--tissue)}
.plain{color:inherit;font:500 calc(13 * var(--u))/1.35 var(--font-body)}
.bar{display:flex;flex-direction:column;gap:var(--space-3);margin-top:var(--space-4)}
footer{background:var(--port);padding:var(--space-5)}
.story-deck .in{padding-top:calc(66 * var(--u))}
.story-deck .feature{height:calc(144 * var(--u));flex:none;display:flex;align-items:center;gap:calc(10 * var(--u))}
.story-deck .callout{flex:1.4;min-width:0}.story-deck .num{font-size:calc(52 * var(--u));white-space:normal;overflow-wrap:anywhere}.story-deck .num.wide{font-size:calc(35 * var(--u))}
.story-deck .art{height:100%;flex:1;min-width:0;text-align:right}.story-deck .art img{height:100%;max-width:100%;object-fit:contain}
.story-deck .copy{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;padding:calc(12 * var(--u)) calc(4 * var(--u)) calc(2 * var(--u))}
.story-deck .head{font-size:calc(30 * var(--u));overflow-wrap:anywhere}
.story-deck .prose{white-space:pre-line;font-size:calc(19 * var(--u));line-height:1.35;margin:calc(10 * var(--u)) 0}
.story-deck .names{font:600 calc(15 * var(--u))/1.3 var(--font-body);margin:calc(12 * var(--u)) 0 0}
.story-deck .toast-entry+.toast-entry,.story-deck .verse+.verse{margin-top:calc(22 * var(--u))}
.gone{background:var(--custard);padding:var(--space-5);min-height:60vh;display:flex;flex-direction:column;justify-content:flex-end}
@media (prefers-reduced-motion:no-preference){.card{animation:pop .25s ease-out both}}@keyframes pop{from{transform:scale(.96);opacity:0}}
`;

const HEAD = (title: string) =>
  `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${esc(title)}</title><style>${FONTS}${TOKENS}${PAGE_CSS}</style></head>`;

export function viewerPage(chatName: string, cards: Card[]): string {
  const rail = cards.map((c, i) => cardHtml(c, i, cards.length)).join("");
  return `${HEAD(`${chatName} on Wrapsody`)}<body><main><div class="rail" id="rail">${rail}</div>
${MUSIC_AUDIO}
<div class="bar">${musicButton("btn sec")}<button class="btn" id="next">Keep unwrapping</button><button class="btn sec" id="back" disabled>Go back</button></div></main>
<footer><img src="${ASSET}/img/wrapsody-on-maroon.svg" alt="Wrapsody" width="96"></footer>
<script>
const rail=document.getElementById('rail'),cs=[...rail.children],next=document.getElementById('next'),back=document.getElementById('back');
${MUSIC_SCRIPT}
let i=0;const go=n=>{i=Math.max(0,Math.min(cs.length-1,n));rail.scrollTo({left:cs[i].offsetLeft-rail.offsetLeft,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'})};
const sync=()=>{back.disabled=i===0;next.textContent=i===cs.length-1?'Start again':'Keep unwrapping'};
next.onclick=()=>{go(i===cs.length-1?0:i+1);i=i;sync()};back.onclick=()=>{go(i-1)};
rail.addEventListener('scroll',()=>{const w=cs[0].offsetWidth+12;i=Math.round(rail.scrollLeft/w);sync()});sync();
</script></body></html>`;
}

export function gonePage(): string {
  return `${HEAD("Gone")}<body><div class="gone"><h1 class="pun" style="font:var(--text-pun)">That one is gone.</h1></div></body></html>`;
}
