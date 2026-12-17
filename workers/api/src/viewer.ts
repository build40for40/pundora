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

function cardHtml(c: Card, i: number, total: number): string {
  const image = RENAMED[c.image ?? ""] ?? c.image;
  const img = image && IMAGES.has(image) ? `<img class="cut" src="${ASSET}/img/${image}.webp" alt="">` : "";
  let body = "";
  if (c.kind === "cover") {
    body = `<p class="num">${esc(c.number)}</p><p class="label">${esc(c.label)}</p><h2 class="head">${esc(c.title)}</h2>`;
  } else if (c.kind === "pun") {
    body = `<p class="label">${esc(c.kicker)}</p><p class="note">${c.quote?.speaker ? `${esc(c.quote.speaker)}: ` : ""}${esc(c.quote?.text)}</p><p class="pun">${esc(c.punchline)}</p>`;
  } else if (c.kind === "persona" && c.persona) {
    const p = c.persona;
    body = `<p class="head" style="color:var(--custard)">${esc(p.archetype)}</p><p class="label">${esc(p.person)}</p><p class="pun">${esc(p.story)}</p><p class="label" style="color:var(--violet)">${esc(p.toast)}</p>`;
  } else if (c.kind === "share") {
    const tiles = (c.tiles ?? []).map((t) => `<li><b>${esc(t.value)}</b> ${esc(t.label)}</li>`).join("");
    body = `<h2 class="head">${esc(c.title)}</h2><ul class="tiles">${tiles}</ul><p class="end"><a class="pill" href="${SITE}/">Wrap your own chat</a></p><p class="end"><a class="plain" href="${SITE}/">build40for40.com/wrapsody</a></p>`;
  }
  return `<section class="card" style="background:var(--${c.colour});color:${INK[c.colour]}" aria-label="${esc(c.alt)}" data-i="${i}"><img class="logo" src="${ASSET}/img/${LOGO[c.colour]}" alt="Wrapsody" width="96">${img}${body}<span class="n">${i + 1}/${total}</span></section>`;
}

const PAGE_CSS = `
*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--port);font:var(--text-body);overflow-x:hidden}
main{padding:var(--space-5)}
.rail{display:flex;gap:var(--space-3);overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;padding-bottom:var(--space-4)}
.rail::-webkit-scrollbar{display:none}
.card{position:relative;flex:0 0 78%;max-width:320px;aspect-ratio:9/16;scroll-snap-align:start;padding:var(--space-5);display:flex;flex-direction:column;justify-content:flex-end;gap:var(--space-2);overflow:hidden;border-radius:var(--radius-block)}
.logo{position:absolute;top:var(--space-4);left:var(--space-4)}
.cut{position:absolute;top:56px;right:0;width:70%;max-height:40%;object-fit:contain;object-position:right top}
.num{font:var(--text-number);margin:0}.head{font:var(--text-headline);margin:0}.pun{font:var(--text-pun);margin:0}
.label{font:var(--text-label);margin:0}.note{font:var(--text-note);margin:0}.n{position:absolute;top:var(--space-4);right:var(--space-4);font:var(--text-note)}
.tiles{list-style:none;margin:0;padding:0;display:grid;gap:var(--space-2)}.tiles li{background:var(--tissue);color:var(--port);padding:var(--space-3);font:var(--text-label)}
.end{margin:0;text-align:center}.pill,.btn{display:flex;align-items:center;justify-content:center;min-height:52px;border-radius:var(--radius-pill);font:var(--text-button);text-decoration:none;background:var(--port);color:var(--paper);border:2px solid var(--port);width:100%;cursor:pointer}
.btn.sec{background:var(--paper);color:var(--port)}.btn:disabled{background:var(--tissue);color:var(--port-faded);border-color:var(--tissue)}
.plain{color:inherit;font:var(--text-note)}
.bar{display:flex;flex-direction:column;gap:var(--space-3);margin-top:var(--space-4)}
footer{background:var(--port);padding:var(--space-5)}
.gone{background:var(--custard);padding:var(--space-5);min-height:60vh;display:flex;flex-direction:column;justify-content:flex-end}
@media (prefers-reduced-motion:no-preference){.card{animation:pop .25s ease-out both}}@keyframes pop{from{transform:scale(.96);opacity:0}}
`;

const HEAD = (title: string) =>
  `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${esc(title)}</title><style>${FONTS}${TOKENS}${PAGE_CSS}</style></head>`;

export function viewerPage(chatName: string, cards: Card[]): string {
  const rail = cards.map((c, i) => cardHtml(c, i, cards.length)).join("");
  return `${HEAD(`${chatName} on Wrapsody`)}<body><main><div class="rail" id="rail">${rail}</div>
<div class="bar"><button class="btn" id="next">Keep unwrapping</button><button class="btn sec" id="back" disabled>Go back</button></div></main>
<footer><img src="${ASSET}/img/wrapsody-on-maroon.svg" alt="Wrapsody" width="96"></footer>
<script>
const rail=document.getElementById('rail'),cs=[...rail.children],next=document.getElementById('next'),back=document.getElementById('back');
let i=0;const go=n=>{i=Math.max(0,Math.min(cs.length-1,n));rail.scrollTo({left:cs[i].offsetLeft-rail.offsetLeft,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'})};
const sync=()=>{back.disabled=i===0;next.textContent=i===cs.length-1?'Start again':'Keep unwrapping'};
next.onclick=()=>{go(i===cs.length-1?0:i+1);i=i;sync()};back.onclick=()=>{go(i-1)};
rail.addEventListener('scroll',()=>{const w=cs[0].offsetWidth+12;i=Math.round(rail.scrollLeft/w);sync()});sync();
</script></body></html>`;
}

export function gonePage(): string {
  return `${HEAD("Gone")}<body><div class="gone"><h1 class="pun" style="font:var(--text-pun)">That one is gone.</h1></div></body></html>`;
}
