import { MUSIC_AUDIO, MUSIC_SCRIPT, musicButton } from "../wrap-music.ts";
import {
  escapeHtml,
  renderBusiestHourSvg,
  renderTopTalkersSvg,
} from "./charts.js";
import type {
  CardMood,
  PunObject,
  StoryBeat,
  WrappedCard,
  WrappedDeck,
  WrappedMeta,
} from "./types.js";

export type RendererPun = PunObject;
export type RendererMeta = WrappedMeta & { titlePun: PunObject | null };
export type RendererBeat = StoryBeat;
export type RendererMood = CardMood;
export type RendererCard = WrappedCard;
export type RendererDeck = WrappedDeck;

type CardTheme = "baize" | "port" | "custard" | "violet" | "paper";

const ALL_THEMES: readonly CardTheme[] = [
  "baize",
  "paper",
  "custard",
  "port",
  "violet",
];

const BEAT_LABELS: Record<RendererBeat, string> = {
  big_picture: "The big picture",
  moments: "Key moment",
  people: "The people",
  turn: "The turn",
  look_ahead: "Looking ahead",
};

const CHILLI_LABELS: Record<0 | 1 | 2 | 3, string> = {
  0: "Zero chillies",
  1: "Mild 🌶️",
  2: "Medium 🌶️🌶️",
  3: "Spicy 🌶️🌶️🌶️",
};

const MOOD_THEME: Record<RendererMood, CardTheme> = {
  warm: "custard",
  electric: "baize",
  cosmic: "violet",
  midnight: "port",
  festive: "baize",
  playful: "violet",
};

const BEAT_THEME: Record<RendererBeat, CardTheme> = {
  big_picture: "paper",
  moments: "custard",
  people: "violet",
  turn: "port",
  look_ahead: "baize",
};

// The eight scraps of the Wrapsody logo, from brand/logo/wrapsody-on-*.svg
const LOGO_GLYPHS: readonly { transform: string; d: string }[] = [
  {
    transform: "translate(8 10) rotate(-3 58 71)",
    d: "M66.7 103.8 58.2 63.8H57.8L49.3 103.8H26.1L10.7 38.2H32.7L40.2 75.4H40.6L48.1 38.2H68.9L76.8 75.4H77.2L84.3 38.2H105.3L89.9 103.8Z",
  },
  {
    transform: "translate(129 15) rotate(2 58 71)",
    d: "M15.6 96H21.1V46H15.6V27.8H66.5Q80.9 27.8 88.4 33.7Q96 39.6 96 52.8Q96 60.2 93 65.7Q90 71.1 84.4 73.2L84.5 74.3Q95.2 76 95.2 87.4V96H100.4V114.2H65.2V88.1Q65.2 83.8 63.9 81.5Q62.7 79.3 59.9 78.5Q57.2 77.8 52.2 77.8V96H59.6V114.2H15.6ZM58.2 64.2Q61.4 64.2 63.1 62.5Q64.7 60.8 64.7 57.1V53.1Q64.7 49.5 63.1 47.7Q61.4 46 58.2 46H52.2V64.2Z",
  },
  {
    transform: "translate(250 7) rotate(-2 58 71)",
    d: "M32.7 118.7 41.9 23.3H74.3L83.3 118.7H65.3L63.9 103.3H52.4L51.2 118.7ZM53.8 88.1H62.4L58.3 39.6H57.4Z",
  },
  {
    transform: "translate(371 13) rotate(3 58 71)",
    d: "M19.7 75.1 19.8 52.8V30.2Q19.9 30.1 20.8 30.1H22.8Q24 30.1 24.6 30L31.3 29.8Q33.9 29.6 35.3 29.6H43.9L59.8 29.3Q63.1 29.3 67 29.5H67.4Q69.2 29.4 69.7 29.4Q80.5 29.4 88.2 36.3Q92 39.6 94.2 44.8Q96.3 50 96.3 55.6Q96.3 61.1 95.2 65Q94 68.9 92.3 71.7Q85.1 82.6 64.6 84.4L52.9 84.9Q52.3 97.9 52.3 105.1L52.4 106.8V111.2Q52.1 112 51.6 112.2L20.6 112.7Q19.7 110.1 19.7 104.4ZM67.1 51.8Q64.9 46.1 55.6 45.7Q54.3 45.7 51.9 45.7Q51.2 45.7 51.1 61.7L51 65.7L51.1 69Q57.8 68.9 62.9 66.2Q67.9 63.5 67.9 56.3Q67.9 53.3 67.1 51.8Z",
  },
  {
    transform: "translate(492 8) rotate(-3 58 71)",
    d: "M91.6 55V56.3H68.6V55.9Q68.6 52.6 66.2 50.4Q63.7 48.1 58.7 48.1Q53.8 48.1 51.2 49.6Q48.6 51 48.6 53.1Q48.6 56.1 52.2 57.6Q55.7 59 63.6 60.6Q72.8 62.5 78.8 64.5Q84.7 66.6 89.1 71.2Q93.6 75.9 93.7 83.9Q93.7 97.4 84.5 104Q75.4 110.5 60.1 110.5Q42.2 110.5 32.2 104.5Q22.3 98.5 22.3 83.3H45.5Q45.5 89.1 48.5 91Q51.5 93 57.8 93Q62.5 93 65.5 92Q68.6 91 68.6 87.9Q68.6 85.1 65.2 83.7Q61.8 82.3 54.2 80.8Q44.8 78.8 38.7 76.6Q32.6 74.4 28.1 69.4Q23.5 64.5 23.5 55.9Q23.5 43.4 33.2 37.4Q43 31.5 57.8 31.5Q72.5 31.5 81.9 37.4Q91.4 43.4 91.6 55Z",
  },
  {
    transform: "translate(613 14) rotate(2 58 71)",
    d: "M46.5 70.3Q46.5 70.3 46.5 70.6V70.7Q46.3 73 46.3 75.8Q46.3 78.6 46.7 81.8Q47.2 84.9 48.2 88.1Q49.3 91.2 51.5 93.2Q53.9 95.2 56.9 95.2Q59.8 95.2 61.8 94.4Q63.9 93.5 65.3 92.2Q66.6 90.9 67.7 88.7Q70.3 82.8 70.3 70.4Q70.3 57.8 67.4 52.7Q64.5 47.6 58.6 47.6Q55.7 47.6 53.5 49Q51.3 50.5 50.2 52Q49.1 53.5 47.9 58.4Q46.8 63.4 46.8 67.5ZM15.4 70.7 15.5 69.5Q16.1 62.8 17.2 57.5Q18.3 52.3 20.7 47.7Q26.5 37.7 36.9 32.5Q47.3 27.4 59.3 27.4Q71.3 27.4 81.1 32.2Q87 35.1 90.3 39.5Q96.6 47.4 98.6 54Q100.6 60.7 100.6 69.4Q100.6 88.8 92.6 99L90.1 102.3Q85.1 108.2 75.9 111.4Q66.6 114.5 57.6 114.6Q42.1 114.6 32.2 108.1Q15.4 97.2 15.4 70.7Z",
  },
  {
    transform: "translate(734 8) rotate(-2 58 71)",
    d: "M34.5 118.7V23.3H60.8Q71.1 23.3 76.3 29Q81.5 34.7 81.5 45.7V90.4Q81.5 104 76.7 111.3Q72 118.7 60.1 118.7ZM53.7 101.8H57Q62.3 101.8 62.3 96.7V47.5Q62.3 42.8 61 41.4Q59.7 40 55.8 40H53.7Z",
  },
  {
    transform: "translate(855 12) rotate(3 58 71)",
    d: "M65.7 27.8H99.7V46H95.3L73.9 84.4V96H79.4V114.2H37.2V96H42.8V84.4L20.7 46H16.3V27.8H59.2V46H55.3L61.9 63.2H63L69.5 46H65.7Z",
  },
];

// [scrapBg, letterFg] pairs per background so no scrap blends into its card
const LOGO_PALETTES: Record<CardTheme, readonly [string, string][]> = {
  baize: [
    ["#FFFFFF", "#5C0F2C"],
    ["#5C0F2C", "#FFE14D"],
    ["#FFE14D", "#5C0F2C"],
    ["#C3AEFF", "#5C0F2C"],
    ["#FFFFFF", "#5C0F2C"],
    ["#5C0F2C", "#FFFFFF"],
    ["#FFFFFF", "#5C0F2C"],
    ["#FFE14D", "#5C0F2C"],
  ],
  paper: [
    ["#00804D", "#FFFFFF"],
    ["#5C0F2C", "#FFE14D"],
    ["#FFE14D", "#5C0F2C"],
    ["#C3AEFF", "#5C0F2C"],
    ["#E9ECEF", "#5C0F2C"],
    ["#5C0F2C", "#FFFFFF"],
    ["#00804D", "#FFFFFF"],
    ["#FFE14D", "#5C0F2C"],
  ],
  port: [
    ["#FFFFFF", "#5C0F2C"],
    ["#00804D", "#FFE14D"],
    ["#FFE14D", "#5C0F2C"],
    ["#C3AEFF", "#5C0F2C"],
    ["#FFFFFF", "#5C0F2C"],
    ["#00804D", "#FFFFFF"],
    ["#FFFFFF", "#5C0F2C"],
    ["#FFE14D", "#5C0F2C"],
  ],
  custard: [
    ["#FFFFFF", "#5C0F2C"],
    ["#5C0F2C", "#FFE14D"],
    ["#00804D", "#FFFFFF"],
    ["#C3AEFF", "#5C0F2C"],
    ["#FFFFFF", "#5C0F2C"],
    ["#5C0F2C", "#FFFFFF"],
    ["#FFFFFF", "#5C0F2C"],
    ["#C3AEFF", "#5C0F2C"],
  ],
  violet: [
    ["#FFFFFF", "#5C0F2C"],
    ["#5C0F2C", "#FFE14D"],
    ["#FFE14D", "#5C0F2C"],
    ["#00804D", "#FFFFFF"],
    ["#FFFFFF", "#5C0F2C"],
    ["#5C0F2C", "#FFFFFF"],
    ["#FFFFFF", "#5C0F2C"],
    ["#FFE14D", "#5C0F2C"],
  ],
};

function renderLogoSvg(theme: CardTheme): string {
  const palette = LOGO_PALETTES[theme];
  const groups = LOGO_GLYPHS.map((glyph, i) => {
    const [bg, fg] = palette[i] ?? ["#FFFFFF", "#5C0F2C"];
    return `<g transform="${glyph.transform}"><path fill="${bg}" d="M0 0h116v142H0z"/><path fill="${fg}" d="${glyph.d}"/></g>`;
  }).join("");
  return `<svg class="brand-logo" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 979 164" role="img" aria-label="Wrapsody">${groups}</svg>`;
}

function formatInt(n: number): string {
  const safe = Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0;
  return safe.toLocaleString("en-GB");
}

function formatHour(hour: number): string {
  const safe = Number.isInteger(hour) && hour >= 0 && hour <= 23 ? hour : 0;
  return `${String(safe).padStart(2, "0")}:00`;
}

/**
 * Safely formats a verse line: escapes all HTML first, then highlights **word** markers.
 */
export function formatVerseLine(line: string): string {
  const escaped = escapeHtml(line);
  return escaped.replace(/\*\*([^*]+)\*\*/g, '<mark class="pun-word">$1</mark>');
}

function preferredTheme(card: RendererCard): CardTheme {
  switch (card.type) {
    case "intro":
      return "baize";
    case "top_talkers":
      return "paper";
    case "busiest_hour":
      return "custard";
    case "emoji_podium":
      return "port";
    case "story":
      return card.mood ? MOOD_THEME[card.mood] : BEAT_THEME[card.beat];
    case "toasts":
      return "violet";
    case "verse":
      return "port";
  }
}

function assignThemes(cards: RendererCard[]): CardTheme[] {
  const result: CardTheme[] = [];
  let prev: CardTheme | null = null;
  for (let i = 0; i < cards.length; i++) {
    const card = cards[i]!;
    let theme = preferredTheme(card);
    if (theme === prev) {
      // Pick the next distinct theme; charts keep light backgrounds so Port+Baize bars read cleanly
      const pool: readonly CardTheme[] =
        card.type === "top_talkers" || card.type === "busiest_hour"
          ? ["paper", "custard", "violet"]
          : ALL_THEMES;
      const idx = pool.indexOf(theme);
      theme = pool[(idx + 1) % pool.length] ?? "paper";
      if (theme === prev) {
        theme = pool.find((t) => t !== prev) ?? "paper";
      }
    }
    result.push(theme);
    prev = theme;
  }
  return result;
}

function renderPunWhy(pun: RendererPun): string {
  const hasWhy = Boolean(pun.why && pun.why.trim());
  const hasMeanings = Boolean(pun.meanings && pun.meanings.length === 2);
  if (!hasWhy && !hasMeanings) return "";

  const meaningsHtml = hasMeanings
    ? `<div class="pun-meanings"><span>${escapeHtml(pun.meanings![0])}</span><span class="pun-sep" aria-hidden="true">/</span><span>${escapeHtml(pun.meanings![1])}</span></div>`
    : "";
  const whyHtml = hasWhy
    ? `<p class="pun-why-text">${escapeHtml(pun.why!)}</p>`
    : "";

  return [
    `<details class="pun-why" data-interactive="true">`,
    `<summary>Why it works</summary>`,
    `<div class="pun-why-body">${meaningsHtml}${whyHtml}</div>`,
    `</details>`,
  ].join("");
}

function renderIntroCard(
  card: Extract<RendererCard, { type: "intro" }>,
  meta: RendererMeta,
): string {
  const chilliBadge =
    meta.chilli !== undefined
      ? `<span class="meta-pill">${escapeHtml(CHILLI_LABELS[meta.chilli])}</span>`
      : "";

  const windowNote = card.windowNote
    ? `<span class="meta-note">${escapeHtml(card.windowNote)}</span>`
    : "";

  const punHtml = card.titlePun
    ? `<div class="pun-stage"><p class="pun-line">${escapeHtml(card.titlePun.text)}</p>${renderPunWhy(card.titlePun)}</div>`
    : "";

  const stats: { value: string; label: string }[] = [];
  if (card.totalMessages !== undefined) {
    stats.push({ value: formatInt(card.totalMessages), label: "messages" });
  }
  if (card.memberCount !== undefined) {
    stats.push({ value: formatInt(card.memberCount), label: "members" });
  }
  if (card.busiestDay) {
    stats.push({ value: card.busiestDay, label: "busiest day" });
  }

  const statsHtml =
    stats.length > 0
      ? `<div class="intro-stats">${stats
          .map(
            (s) =>
              `<div class="intro-stat"><span class="intro-stat-val">${escapeHtml(s.value)}</span><span class="intro-stat-lbl">${escapeHtml(s.label)}</span></div>`,
          )
          .join("")}</div>`
      : "";

  return [
    `<div class="card-body card-intro">`,
    `<div class="meta-row"><span class="meta-pill">${escapeHtml(card.dateRange)}</span>${chilliBadge}</div>`,
    windowNote,
    `<h1 class="display-headline">${escapeHtml(card.chatTitle)}</h1>`,
    punHtml,
    statsHtml,
    `<p class="card-cue">Tap right to unwrap it</p>`,
    `</div>`,
  ].join("");
}

function renderTopTalkersCard(
  card: Extract<RendererCard, { type: "top_talkers" }>,
): string {
  const sorted = [...card.talkers].sort((a, b) => b.count - a.count);
  const leader = sorted[0];
  const bigNumber = leader ? formatInt(leader.count) : "0";
  const labelText = leader
    ? `${leader.name} led the chat with ${formatInt(leader.count)} messages.`
    : "Who did the talking.";

  return [
    `<div class="card-body card-stat">`,
    `<span class="kicker">Top talkers</span>`,
    `<div class="display-number">${escapeHtml(bigNumber)}</div>`,
    `<p class="stat-label">${escapeHtml(labelText)}</p>`,
    `<div class="chart-wrap">${renderTopTalkersSvg(card.talkers)}</div>`,
    `<p class="card-note">Counts from the chat export. First names only.</p>`,
    `</div>`,
  ].join("");
}

function renderBusiestHourCard(
  card: Extract<RendererCard, { type: "busiest_hour" }>,
): string {
  const peakLabel = formatHour(card.peakHour);
  const countLabel = `${formatInt(card.peakCount)} messages sent in this hour.`;

  return [
    `<div class="card-body card-stat">`,
    `<span class="kicker">Peak chat hour</span>`,
    `<div class="display-number">${escapeHtml(peakLabel)}</div>`,
    `<p class="stat-label">${escapeHtml(countLabel)}</p>`,
    `<div class="chart-wrap chart-wrap-paper">${renderBusiestHourSvg(card.hourlyCounts, card.peakHour)}</div>`,
    `<p class="card-note">24-hour clock. One bar per hour.</p>`,
    `</div>`,
  ].join("");
}

function renderEmojiPodiumCard(
  card: Extract<RendererCard, { type: "emoji_podium" }>,
): string {
  const top = card.topEmoji.slice(0, 3);
  const ordered =
    top.length === 3
      ? [
          { item: top[1]!, rank: 2, slot: "second" },
          { item: top[0]!, rank: 1, slot: "first" },
          { item: top[2]!, rank: 3, slot: "third" },
        ]
      : top.map((item, idx) => ({
          item,
          rank: idx + 1,
          slot: idx === 0 ? "first" : idx === 1 ? "second" : "third",
        }));

  const podiumHtml =
    ordered.length > 0
      ? `<div class="podium">${ordered
          .map(
            ({ item, rank, slot }) =>
              `<div class="podium-col podium-${slot}">` +
              `<div class="podium-emoji" aria-hidden="true">${escapeHtml(item.emoji)}</div>` +
              `<div class="podium-plinth"><span class="podium-rank">#${rank}</span><span class="podium-count">${escapeHtml(formatInt(item.count))}</span></div>` +
              `</div>`,
          )
          .join("")}</div>`
      : `<p class="story-copy">No emoji made the podium this time.</p>`;

  const lead = top[0];
  const subline = lead
    ? `${lead.emoji} took top spot with ${formatInt(lead.count)} uses.`
    : "Your group's favourite reactions.";

  return [
    `<div class="card-body card-podium">`,
    `<span class="kicker">Emoji podium</span>`,
    `<h2 class="display-headline">Most used reactions</h2>`,
    `<p class="stat-label">${escapeHtml(subline)}</p>`,
    podiumHtml,
    `</div>`,
  ].join("");
}

function renderStoryCard(
  card: Extract<RendererCard, { type: "story" }>,
): string {
  const beatLabel = BEAT_LABELS[card.beat];
  const emojiBadge = card.emoji
    ? `<span class="story-emoji" aria-hidden="true">${escapeHtml(card.emoji)}</span>`
    : "";

  const statHtml = card.headlineStat
    ? `<div class="story-stat-block">${escapeHtml(card.headlineStat)}</div>`
    : "";

  const punHtml = card.pun
    ? `<div class="pun-stage"><p class="pun-line">${escapeHtml(card.pun.text)}</p>${renderPunWhy(card.pun)}</div>`
    : "";

  const quotesHtml =
    card.quotes && card.quotes.length > 0
      ? `<div class="quote-list">${card.quotes
          .slice(0, 2)
          .map(
            (q) =>
              `<blockquote class="quote-block">“${escapeHtml(q)}”</blockquote>`,
          )
          .join("")}</div>`
      : "";

  const peopleHtml =
    card.people && card.people.length > 0
      ? `<div class="chip-row">${card.people
          .map((p) => {
            const label = p.archetype
              ? `${p.name} · ${p.archetype}`
              : p.name;
            return `<span class="archetype-chip">${escapeHtml(label)}</span>`;
          })
          .join("")}</div>`
      : "";

  return [
    `<div class="card-body card-story">`,
    `<div class="story-top"><span class="beat-pill">${escapeHtml(beatLabel)}</span>${emojiBadge}</div>`,
    statHtml,
    punHtml,
    `<p class="story-copy">${escapeHtml(card.story)}</p>`,
    quotesHtml,
    peopleHtml,
    `</div>`,
  ].join("");
}

function renderToastsCard(
  card: Extract<RendererCard, { type: "toasts" }>,
): string {
  const individualHtml =
    card.individual.length > 0
      ? `<ul class="toast-list">${card.individual
          .map((item) => {
            const arch = item.archetype
              ? `<span class="toast-arch">${escapeHtml(item.archetype)}</span>`
              : "";
            return (
              `<li class="toast-item">` +
              `<div class="toast-head"><strong class="toast-name">${escapeHtml(item.name)}</strong>${arch}</div>` +
              `<p class="toast-copy">${escapeHtml(item.toast)}</p>` +
              `</li>`
            );
          })
          .join("")}</ul>`
      : "";

  return [
    `<div class="card-body card-toasts">`,
    `<span class="kicker">Toasts</span>`,
    `<h2 class="display-headline">Raise a glass</h2>`,
    `<div class="group-toast-block"><span class="group-toast-label">To the group</span><p class="group-toast-copy">${escapeHtml(card.group)}</p></div>`,
    individualHtml,
    `</div>`,
  ].join("");
}

function renderVerseCard(
  card: Extract<RendererCard, { type: "verse" }>,
): string {
  const heading = card.title?.trim() || "A verse for the road";
  const stanzasHtml = card.stanzas
    .map(
      (stanza) =>
        `<div class="verse-stanza">${stanza.lines
          .map((line) => `<p class="verse-line">${formatVerseLine(line)}</p>`)
          .join("")}</div>`,
    )
    .join("");

  return [
    `<div class="card-body card-verse">`,
    `<span class="kicker">The finale</span>`,
    `<h2 class="display-headline">${escapeHtml(heading)}</h2>`,
    `<div class="verse-body">${stanzasHtml}</div>`,
    `</div>`,
  ].join("");
}

function renderCardContent(card: RendererCard, meta: RendererMeta): string {
  switch (card.type) {
    case "intro":
      return renderIntroCard(card, meta);
    case "top_talkers":
      return renderTopTalkersCard(card);
    case "busiest_hour":
      return renderBusiestHourCard(card);
    case "emoji_podium":
      return renderEmojiPodiumCard(card);
    case "story":
      return renderStoryCard(card);
    case "toasts":
      return renderToastsCard(card);
    case "verse":
      return renderVerseCard(card);
  }
}

const GOOGLE_FONTS_LINK =
  '<link rel="preconnect" href="https://fonts.googleapis.com">' +
  '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>' +
  '<link href="https://fonts.googleapis.com/css2?family=Figtree:wght@500;600;700&family=Shrikhand&display=swap" rel="stylesheet">';

const SHARED_TOKENS_CSS = `
:root {
  --paper: #ffffff;
  --tissue: #e9ecef;
  --port: #5c0f2c;
  --port-faded: #7f4a5c;
  --baize: #00804d;
  --custard: #ffe14d;
  --violet: #c3aeff;
  --font-display: "Shrikhand", "Georgia", serif;
  --font-body: "Figtree", system-ui, -apple-system, sans-serif;
}
*, *::before, *::after { box-sizing: border-box; }
html, body {
  margin: 0;
  padding: 0;
  height: 100%;
  background: var(--tissue);
  color: var(--port);
  font-family: var(--font-body);
  -webkit-font-smoothing: antialiased;
}
`;

const PLAYER_CSS = `
${SHARED_TOKENS_CSS}

body {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100dvh;
  overflow: hidden;
  user-select: none;
  -webkit-user-select: none;
}

.story-shell {
  position: relative;
  width: min(410px, calc(92dvh * 9 / 16));
  height: min(92dvh, calc(410px * 16 / 9));
  aspect-ratio: 9 / 16;
  background: var(--baize);
  overflow: hidden;
  display: flex;
  flex-direction: column;
  border: 3px solid var(--port);
}

@media (max-width: 520px) {
  body {
    background: var(--port);
  }
  .story-shell {
    width: 100vw;
    height: 100dvh;
    max-width: none;
    max-height: none;
    aspect-ratio: auto;
    border: 0;
  }
}

.progress-bar {
  position: absolute;
  top: 12px;
  left: 16px;
  right: 16px;
  z-index: 30;
  display: flex;
  gap: 5px;
  pointer-events: none;
}

.progress-seg {
  flex: 1;
  height: 4px;
  background: currentColor;
  opacity: 0.35;
  transition: opacity 200ms ease-out;
}

.progress-seg.seen,
.progress-seg.active {
  opacity: 1;
}

.story-shell[data-theme="baize"],
.story-shell[data-theme="port"] {
  color: var(--paper);
}

.story-shell[data-theme="paper"],
.story-shell[data-theme="custard"],
.story-shell[data-theme="violet"] {
  color: var(--port);
}

.top-chrome {
  position: absolute;
  top: 26px;
  left: 20px;
  right: 20px;
  z-index: 30;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  pointer-events: none;
}

.brand-logo {
  width: 104px;
  height: auto;
  display: block;
}

.chrome-right {
  display: flex;
  align-items: center;
  gap: 8px;
  pointer-events: auto;
}

.pause-badge {
  display: none;
  padding: 5px 10px;
  border-radius: 999px;
  background: var(--port);
  color: var(--paper);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.02em;
}

.story-shell.is-paused .pause-badge {
  display: inline-block;
}

.card-counter {
  font-size: 13px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.cards-track {
  position: relative;
  flex: 1;
  width: 100%;
  height: 100%;
}

.story-card {
  position: absolute;
  inset: 0;
  display: none;
  flex-direction: column;
  padding: 72px 24px 82px;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
}

.story-card.is-active {
  display: flex;
  animation: card-land 220ms ease-out both;
}

/* Themes: strictly obeying brand/brand.json contrast rules */
.story-card[data-theme="baize"] {
  background: var(--baize);
  color: var(--paper);
  --accent: var(--custard);
  --surface: var(--paper);
  --surface-ink: var(--port);
  --pill-bg: var(--paper);
  --pill-ink: var(--port);
  --quote-border: var(--custard);
}

.story-card[data-theme="port"] {
  background: var(--port);
  color: var(--paper);
  --accent: var(--custard);
  --surface: var(--violet);
  --surface-ink: var(--port);
  --pill-bg: var(--violet);
  --pill-ink: var(--port);
  --quote-border: var(--custard);
}

.story-card[data-theme="custard"] {
  background: var(--custard);
  color: var(--port);
  --accent: var(--port);
  --surface: var(--paper);
  --surface-ink: var(--port);
  --pill-bg: var(--port);
  --pill-ink: var(--paper);
  --quote-border: var(--port);
}

.story-card[data-theme="violet"] {
  background: var(--violet);
  color: var(--port);
  --accent: var(--port);
  --surface: var(--paper);
  --surface-ink: var(--port);
  --pill-bg: var(--port);
  --pill-ink: var(--paper);
  --quote-border: var(--port);
}

.story-card[data-theme="paper"] {
  background: var(--paper);
  color: var(--port);
  --accent: var(--baize);
  --surface: var(--tissue);
  --surface-ink: var(--port);
  --pill-bg: var(--port);
  --pill-ink: var(--paper);
  --quote-border: var(--baize);
}

.card-body {
  display: flex;
  flex-direction: column;
  gap: 14px;
  margin: auto 0;
  text-align: left;
}

.kicker {
  font-size: 13px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.08em;
}

.story-card[data-theme="port"] .kicker {
  color: var(--violet);
}

.display-number {
  font-family: var(--font-display);
  font-weight: 400;
  font-size: clamp(56px, 16vw, 88px);
  line-height: 0.92;
  letter-spacing: -0.03em;
  color: var(--accent);
}

.display-headline {
  margin: 0;
  font-family: var(--font-display);
  font-weight: 400;
  font-size: clamp(30px, 8vw, 40px);
  line-height: 1.06;
  letter-spacing: -0.01em;
}

.stat-label {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  line-height: 1.25;
}

.meta-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.meta-pill,
.beat-pill {
  display: inline-block;
  padding: 5px 12px;
  background: var(--pill-bg);
  color: var(--pill-ink);
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.02em;
}

.meta-note {
  font-size: 14px;
  font-weight: 600;
}

.pun-stage {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 16px;
  background: var(--surface);
  color: var(--surface-ink);
}

.story-card.is-active .pun-stage {
  animation: pun-drop 260ms ease-out 360ms both;
}

.pun-line {
  margin: 0;
  font-family: var(--font-display);
  font-weight: 400;
  font-size: clamp(24px, 6.2vw, 28px);
  line-height: 1.1;
  letter-spacing: -0.01em;
  color: var(--port);
}

.pun-why {
  font-size: 13px;
  color: var(--port);
}

.pun-why summary {
  cursor: pointer;
  font-weight: 700;
  color: var(--port-faded);
  list-style: none;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.pun-why summary::-webkit-details-marker {
  display: none;
}

.pun-why summary::before {
  content: "+";
  font-weight: 700;
}

.pun-why[open] summary::before {
  content: "−";
}

.pun-why-body {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 2px solid var(--tissue);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.pun-meanings {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  font-weight: 700;
  font-size: 13px;
}

.pun-sep {
  color: var(--port-faded);
}

.pun-why-text {
  margin: 0;
  font-size: 13px;
  line-height: 1.4;
}

.intro-stats {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(92px, 1fr));
  gap: 8px;
}

.intro-stat {
  background: var(--port);
  color: var(--paper);
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.intro-stat-val {
  font-family: var(--font-display);
  font-size: 24px;
  line-height: 1.05;
  color: var(--custard);
}

.intro-stat-lbl {
  font-size: 12px;
  font-weight: 600;
  color: var(--violet);
}

.card-cue,
.card-note {
  margin: 0;
  font-size: 13px;
  font-weight: 500;
  line-height: 1.35;
}

.story-card[data-theme="paper"] .card-note {
  color: var(--port-faded);
}

.chart-wrap {
  width: 100%;
}

.chart-wrap-paper {
  background: var(--paper);
  padding: 12px 10px 8px;
}

.chart-svg {
  display: block;
  width: 100%;
  height: auto;
}

/* Emoji Podium */
.podium {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  align-items: end;
  gap: 10px;
  margin-top: 12px;
}

.podium-col {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

.podium-emoji {
  font-size: 46px;
  line-height: 1;
}

.story-card.is-active .podium-emoji {
  animation: pop-in 260ms cubic-bezier(0.22, 1.25, 0.36, 1) 120ms both;
}

.podium-plinth {
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 12px 6px;
  color: var(--port);
}

.podium-first .podium-plinth {
  min-height: 126px;
  background: var(--custard);
}

.podium-second .podium-plinth {
  min-height: 94px;
  background: var(--violet);
}

.podium-third .podium-plinth {
  min-height: 72px;
  background: var(--paper);
}

.podium-rank {
  font-size: 13px;
  font-weight: 700;
}

.podium-count {
  font-family: var(--font-display);
  font-size: 24px;
  line-height: 1;
}

/* Story card */
.story-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.story-emoji {
  font-size: 42px;
  line-height: 1;
}

.story-card.is-active .story-emoji {
  animation: pop-in 260ms cubic-bezier(0.22, 1.25, 0.36, 1) 100ms both;
}

.story-stat-block {
  font-size: 15px;
  font-weight: 700;
  padding: 8px 12px;
  border-left: 4px solid var(--quote-border);
}

.story-copy {
  margin: 0;
  font-size: 16px;
  font-weight: 500;
  line-height: 1.45;
}

.quote-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.quote-block {
  margin: 0;
  padding: 10px 14px;
  border-left: 4px solid var(--quote-border);
  background: var(--surface);
  color: var(--surface-ink);
  font-size: 15px;
  font-weight: 600;
  line-height: 1.4;
}

.chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.archetype-chip {
  padding: 5px 12px;
  border-radius: 999px;
  background: var(--pill-bg);
  color: var(--pill-ink);
  font-size: 13px;
  font-weight: 600;
}

/* Toasts card */
.group-toast-block {
  padding: 14px 16px;
  background: var(--port);
  color: var(--paper);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.story-card[data-theme="port"] .group-toast-block {
  background: var(--custard);
  color: var(--port);
}

.group-toast-label {
  font-size: 12px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--custard);
}

.story-card[data-theme="port"] .group-toast-label {
  color: var(--port);
}

.group-toast-copy {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  line-height: 1.35;
}

.toast-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.toast-item {
  padding: 12px 14px;
  background: var(--surface);
  color: var(--surface-ink);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.toast-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.toast-name {
  font-size: 15px;
  font-weight: 700;
}

.toast-arch {
  font-size: 12px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--custard);
  color: var(--port);
}

.toast-copy {
  margin: 0;
  font-size: 14px;
  font-weight: 500;
  line-height: 1.4;
}

/* Verse card */
.verse-body {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.verse-stanza {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding-left: 14px;
  border-left: 4px solid var(--quote-border);
}

.verse-line {
  margin: 0;
  font-size: 16px;
  font-weight: 500;
  line-height: 1.5;
}

.pun-word {
  background: var(--custard);
  color: var(--port);
  padding: 1px 5px;
  font-weight: 700;
}

.story-card[data-theme="custard"] .pun-word {
  background: var(--port);
  color: var(--paper);
}

/* Bottom controls */
.bottom-bar {
  position: absolute;
  left: 16px;
  right: 16px;
  bottom: 16px;
  z-index: 30;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  pointer-events: none;
}

.nav-controls,
.share-controls {
  display: flex;
  align-items: center;
  gap: 8px;
  pointer-events: auto;
}

.pill-btn {
  appearance: none;
  border: 2px solid currentColor;
  background: transparent;
  color: inherit;
  border-radius: 999px;
  min-height: 48px;
  padding: 0 18px;
  font-family: var(--font-body);
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  transition: transform 120ms ease-out;
}

.pill-btn:active {
  transform: scale(0.97);
}

.pill-btn:focus-visible {
  outline: 3px solid currentColor;
  outline-offset: 3px;
}

.pill-btn:disabled {
  opacity: 0.4;
  cursor: default;
}

.pill-btn-primary {
  border-color: transparent;
  background: var(--port);
  color: var(--paper);
}

.story-shell[data-theme="port"] .pill-btn-primary {
  background: var(--custard);
  color: var(--port);
}

.pill-btn-icon {
  width: 48px;
  padding: 0;
}

.share-toast {
  position: absolute;
  left: 50%;
  bottom: 76px;
  transform: translateX(-50%);
  z-index: 40;
  padding: 8px 16px;
  border-radius: 999px;
  background: var(--port);
  color: var(--paper);
  font-size: 13px;
  font-weight: 700;
  opacity: 0;
  pointer-events: none;
  transition: opacity 180ms ease-out;
}

.share-toast.is-visible {
  opacity: 1;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

@keyframes card-land {
  from { opacity: 0; transform: translateY(10px); }
  to { opacity: 1; transform: translateY(0); }
}

@keyframes pop-in {
  from { opacity: 0; transform: scale(0.82); }
  to { opacity: 1; transform: scale(1); }
}

@keyframes pun-drop {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: translateY(0); }
}

@media (prefers-reduced-motion: reduce) {
  .story-card.is-active,
  .story-card.is-active .pun-stage,
  .story-card.is-active .podium-emoji,
  .story-card.is-active .story-emoji {
    animation: none;
  }
  .progress-seg,
  .pill-btn,
  .share-toast {
    transition: none;
  }
}
`;

function buildPlayerScript(
  cardThemes: CardTheme[],
  shareTitle: string,
  shareText: string,
  shareUrl: string,
): string {
  const safeData = JSON.stringify({
    themes: cardThemes,
    shareTitle,
    shareText,
    shareUrl,
  }).replace(/</g, "\\u003c");

  return `
(function() {
  const DATA = ${safeData};
  const shell = document.getElementById("story-shell");
  const cards = Array.from(document.querySelectorAll(".story-card"));
  const segs = Array.from(document.querySelectorAll(".progress-seg"));
  const counter = document.getElementById("card-counter");
  const prevBtn = document.getElementById("btn-prev");
  const nextBtn = document.getElementById("btn-next");
  const shareBtn = document.getElementById("btn-share");
  const shareToast = document.getElementById("share-toast");
  const live = document.getElementById("story-live");
  const logoHost = document.getElementById("logo-host");
  const logoTemplates = document.getElementById("logo-templates");

  if (!shell || cards.length === 0) return;

  let index = 0;
  let holdTimer = null;
  let isHeld = false;
  let pointerStartX = 0;
  let pointerStartY = 0;
  let toastTimer = null;

  function renderLogo(theme) {
    if (!logoHost || !logoTemplates) return;
    const tpl = logoTemplates.querySelector('[data-logo-theme="' + theme + '"]');
    if (tpl) logoHost.innerHTML = tpl.innerHTML;
  }

  function show(nextIndex) {
    const clamped = Math.max(0, Math.min(cards.length - 1, nextIndex));
    index = clamped;
    const theme = DATA.themes[index] || "baize";
    shell.setAttribute("data-theme", theme);
    renderLogo(theme);

    cards.forEach(function(card, i) {
      const active = i === index;
      card.classList.toggle("is-active", active);
      card.setAttribute("aria-hidden", active ? "false" : "true");
      if (active) card.scrollTop = 0;
    });

    segs.forEach(function(seg, i) {
      seg.classList.toggle("seen", i < index);
      seg.classList.toggle("active", i === index);
    });

    if (counter) counter.textContent = (index + 1) + " / " + cards.length;
    if (prevBtn) prevBtn.disabled = index === 0;
    if (nextBtn) nextBtn.disabled = index === cards.length - 1;
    if (live) live.textContent = "Card " + (index + 1) + " of " + cards.length;
  }

  function next() { if (index < cards.length - 1) show(index + 1); }
  function prev() { if (index > 0) show(index - 1); }

  function isInteractiveTarget(target) {
    return Boolean(target && target.closest("button, a, details, summary, [data-interactive]"));
  }

  function clearHold() {
    if (holdTimer) {
      clearTimeout(holdTimer);
      holdTimer = null;
    }
    shell.classList.remove("is-paused");
  }

  shell.addEventListener("pointerdown", function(e) {
    if (isInteractiveTarget(e.target)) return;
    pointerStartX = e.clientX;
    pointerStartY = e.clientY;
    isHeld = false;
    clearHold();
    holdTimer = setTimeout(function() {
      isHeld = true;
      shell.classList.add("is-paused");
    }, 220);
  });

  shell.addEventListener("pointerup", function(e) {
    const wasHeld = isHeld;
    clearHold();
    if (wasHeld || isInteractiveTarget(e.target)) return;

    const dx = e.clientX - pointerStartX;
    const dy = e.clientY - pointerStartY;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) next(); else prev();
      return;
    }
    if (Math.abs(dy) > 30) return;

    const rect = shell.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;
    if (relX < 0.3) prev(); else next();
  });

  shell.addEventListener("pointercancel", clearHold);

  document.addEventListener("keydown", function(e) {
    if (e.target && e.target.closest("summary, details") && e.key === " ") return;
    if (e.key === "ArrowRight" || e.key === " ") {
      e.preventDefault();
      next();
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      prev();
    } else if (e.key === "Home") {
      e.preventDefault();
      show(0);
    } else if (e.key === "End") {
      e.preventDefault();
      show(cards.length - 1);
    }
  });

  if (prevBtn) prevBtn.addEventListener("click", function(e) { e.stopPropagation(); prev(); });
  if (nextBtn) nextBtn.addEventListener("click", function(e) { e.stopPropagation(); next(); });

  function showToast(msg) {
    if (!shareToast) return;
    shareToast.textContent = msg;
    shareToast.classList.add("is-visible");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function() {
      shareToast.classList.remove("is-visible");
    }, 2200);
  }

  if (shareBtn) {
    shareBtn.addEventListener("click", function(e) {
      e.stopPropagation();
      const url = DATA.shareUrl || window.location.href;
      if (navigator.share) {
        navigator.share({ title: DATA.shareTitle, text: DATA.shareText, url: url }).catch(function() {});
        return;
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(
          function() { showToast("Link copied"); },
          function() { showToast("Copy the URL to share"); }
        );
      } else {
        showToast("Copy the URL to share");
      }
    });
  }

  show(0);
})();
`;
}

/**
 * Renders a complete, self-contained HTML5 9:16 Spotify Wrapped-style story player.
 */
/** Where the landing page's share picture lives: the share link's own site, or wrapsody.lol. */
function shareOrigin(shareUrl: string): string {
  try {
    return new URL(shareUrl).origin;
  } catch {
    return "https://wrapsody.lol";
  }
}

export function renderWrappedHtml(
  deck: RendererDeck,
  shareUrl?: string,
): string {
  const cards: RendererCard[] =
    deck.cards.length > 0
      ? deck.cards
      : [
          {
            type: "intro",
            chatTitle: deck.meta.chatTitle,
            dateRange: deck.meta.dateRange,
            windowNote: deck.meta.windowNote,
            titlePun: deck.meta.titlePun,
          },
        ];

  const themes = assignThemes(cards);
  const firstTheme = themes[0] ?? "baize";
  const pageTitle = `${deck.meta.chatTitle}: Wrapsody`;
  const shareText =
    deck.meta.titlePun?.text ||
    `${deck.meta.chatTitle} (${deck.meta.dateRange}) on Wrapsody.`;
  const resolvedShareUrl = shareUrl ?? "";
  const shareImage = `${shareOrigin(resolvedShareUrl)}/img/share.jpg`;

  const progressHtml = cards
    .map(
      (_, i) =>
        `<div class="progress-seg${i === 0 ? " active" : ""}" data-seg="${i}"></div>`,
    )
    .join("");

  const cardsHtml = cards
    .map((card, i) => {
      const theme = themes[i] ?? "baize";
      return (
        `<section class="story-card${i === 0 ? " is-active" : ""}" data-index="${i}" data-card-type="${card.type}" data-theme="${theme}" aria-hidden="${i === 0 ? "false" : "true"}">` +
        renderCardContent(card, deck.meta) +
        `</section>`
      );
    })
    .join("");

  const logoTemplatesHtml = ALL_THEMES.map(
    (theme) =>
      `<template data-logo-theme="${theme}">${renderLogoSvg(theme)}</template>`,
  ).join("");

  const script = buildPlayerScript(
    themes,
    pageTitle,
    shareText,
    resolvedShareUrl,
  );

  return [
    `<!DOCTYPE html>`,
    `<html lang="en-GB">`,
    `<head>`,
    `<meta charset="utf-8">`,
    `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`,
    `<title>${escapeHtml(pageTitle)}</title>`,
    `<meta name="description" content="${escapeHtml(shareText)}">`,
    `<meta property="og:title" content="${escapeHtml(pageTitle)}">`,
    `<meta property="og:description" content="${escapeHtml(shareText)}">`,
    resolvedShareUrl
      ? `<meta property="og:url" content="${escapeHtml(resolvedShareUrl)}">`
      : "",
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="Wrapsody">`,
    `<meta property="og:image" content="${escapeHtml(shareImage)}">`,
    `<meta property="og:image:type" content="image/jpeg">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    `<meta property="og:image:alt" content="The Wrapsody logo beside a man laughing helplessly">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:image" content="${escapeHtml(shareImage)}">`,
    `<meta name="theme-color" content="#00804d">`,
    GOOGLE_FONTS_LINK,
    `<style>${PLAYER_CSS}</style>`,
    `</head>`,
    `<body>`,
    `<main id="story-shell" class="story-shell" data-theme="${firstTheme}" data-deck-id="${escapeHtml(deck.id)}" role="region" aria-label="${escapeHtml(`${deck.meta.chatTitle} Wrapsody story`)}">`,
    `<div class="progress-bar" aria-hidden="true">${progressHtml}</div>`,
    `<header class="top-chrome">`,
    `<div id="logo-host">${renderLogoSvg(firstTheme)}</div>`,
    `<div class="chrome-right">`,
    `<span class="pause-badge" aria-live="polite">Paused</span>`,
    `<span id="card-counter" class="card-counter">1 / ${cards.length}</span>`,
    `</div>`,
    `</header>`,
    `<div class="cards-track">${cardsHtml}</div>`,
    `<div id="share-toast" class="share-toast" role="status" aria-live="polite"></div>`,
    `<div id="story-live" class="sr-only" aria-live="polite"></div>`,
    `<footer class="bottom-bar">`,
    `<div class="nav-controls">`,
    `<button id="btn-prev" type="button" class="pill-btn pill-btn-icon" aria-label="Previous card" disabled>&#8592;</button>`,
    `<button id="btn-next" type="button" class="pill-btn pill-btn-icon" aria-label="Next card"${cards.length <= 1 ? " disabled" : ""}>&#8594;</button>`,
    `</div>`,
    `<div class="share-controls">`,
    musicButton("pill-btn"),
    `<button id="btn-share" type="button" class="pill-btn pill-btn-primary">Share story</button>`,
    `</div>`,
    `</footer>`,
    `<div id="logo-templates" hidden>${logoTemplatesHtml}</div>`,
    `</main>`,
    MUSIC_AUDIO,
    `<script>${script}${MUSIC_SCRIPT}</script>`,
    `</body>`,
    `</html>`,
  ].join("");
}

/**
 * Renders a branded 404 page for missing or expired Wrapsody recaps.
 */
export function renderNotFoundHtml(): string {
  const css = `
${SHARED_TOKENS_CSS}
body {
  min-height: 100dvh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: var(--paper);
  color: var(--port);
}
.not-found {
  width: 100%;
  max-width: 420px;
  display: flex;
  flex-direction: column;
  gap: 20px;
  text-align: left;
}
.brand-logo {
  width: 140px;
  height: auto;
  display: block;
}
.panel {
  background: var(--custard);
  color: var(--port);
  padding: 24px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.code {
  font-size: 13px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.08em;
}
h1 {
  margin: 0;
  font-family: var(--font-display);
  font-weight: 400;
  font-size: 36px;
  line-height: 1.06;
}
p {
  margin: 0;
  font-size: 16px;
  font-weight: 500;
  line-height: 1.45;
}
.cta {
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 52px;
  padding: 0 24px;
  border-radius: 999px;
  background: var(--port);
  color: var(--paper);
  text-decoration: none;
  font-size: 17px;
  font-weight: 600;
}
.cta:focus-visible {
  outline: 3px solid var(--port);
  outline-offset: 3px;
}
`;

  return [
    `<!DOCTYPE html>`,
    `<html lang="en-GB">`,
    `<head>`,
    `<meta charset="utf-8">`,
    `<meta name="viewport" content="width=device-width, initial-scale=1">`,
    `<title>Story not found: Wrapsody</title>`,
    GOOGLE_FONTS_LINK,
    `<style>${css}</style>`,
    `</head>`,
    `<body>`,
    `<main class="not-found">`,
    renderLogoSvg("paper"),
    `<section class="panel">`,
    `<span class="code">404 · Story missing</span>`,
    `<h1>That one came undone.</h1>`,
    `<p>This recap has either expired or never existed. Share a group chat into Wrapsody to wrap a new one.</p>`,
    `</section>`,
    `<a class="cta" href="/">Wrap your own chat</a>`,
    `</main>`,
    `</body>`,
    `</html>`,
  ].join("");
}
