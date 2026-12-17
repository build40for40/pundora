import { isNoGo } from "./gate.js";
import type { ChatMessage, ParsedChat } from "./parse.js";
import type { Stats } from "./stats.js";
import type { Card, CardColour, Dials, PunResponse } from "./types.js";

export interface PunEngine {
  /** One pun for one story's worth of chat. */
  pun(text: string, dials: Dials, seed: number, context?: string): Promise<PunResponse>;
}

export const MAX_PUN_WORDS = 12;
const PUN_COLOURS: CardColour[] = ["custard", "violet", "baize"];
const PUN_IMAGES = ["pint", "loaf", "thumb"];

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
const clock = (h: number) => `${String(h).padStart(2, "0")}:00`;

interface Quote {
  speaker: string;
  text: string;
  date: string;
}

const MAX_STORY_CHARS = 950;
const sentences = (t: string) => t.split(/(?<=[.!?])\s+/).map((x) => x.trim()).filter(Boolean);
const formatLine = (m: ChatMessage) => `${m.speaker ? `${m.speaker}: ` : ""}${m.text.replace(/\n/g, " ")}\n`;

/** Build a ~950-char excerpt centered around the chosen quote so the pun always matches it. */
function excerptAround(win: ChatMessage[], quoteIdx: number): string {
  const quoteLine = formatLine(win[quoteIdx]!).slice(0, MAX_STORY_CHARS);
  const lines: string[] = [quoteLine];
  let len = quoteLine.length;
  let lo = quoteIdx - 1;
  let hi = quoteIdx + 1;

  while (lo >= 0 || hi < win.length) {
    let added = false;
    if (lo >= 0) {
      const line = formatLine(win[lo]!);
      if (len + line.length <= MAX_STORY_CHARS) {
        lines.unshift(line);
        len += line.length;
        lo--;
        added = true;
      } else {
        lo = -1;
      }
    }
    if (hi < win.length) {
      const line = formatLine(win[hi]!);
      if (len + line.length <= MAX_STORY_CHARS) {
        lines.push(line);
        len += line.length;
        hi++;
        added = true;
      } else {
        hi = win.length;
      }
    }
    if (!added) break;
  }
  return lines.join("");
}

/** Split the input into up to three windows and pick a real quote from each. */
export function stories(chat: ParsedChat): { text: string; quote: Quote }[] {
  const doc = chat.kind === "document";
  const msgs = chat.messages.filter((m) => !m.media && m.text.length > 0);
  const n = 3;
  const size = Math.ceil(msgs.length / n);
  const out: { text: string; quote: Quote }[] = [];
  for (let i = 0; i < n; i++) {
    const win = msgs.slice(i * size, (i + 1) * size);
    if (win.length === 0) continue;
    // A closed section never makes a card, not even as the story.
    if (win.some((m) => isNoGo(m.text))) {
      const safe = win.filter((m) => !isNoGo(m.text));
      if (safe.length < (doc ? 1 : 3)) continue;
      win.splice(0, win.length, ...safe);
    }
    // The quote is never model-written: it is a verbatim line (or sentence) from the input.
    const candidates: { quote: Quote; idx: number }[] = win.flatMap((m, idx) =>
      (doc ? sentences(m.text) : [m.text]).map((t) => ({
        quote: { speaker: m.speaker, text: t, date: m.date },
        idx,
      }))
    );
    const sized = candidates.filter((c) => c.quote.text.length >= 15 && c.quote.text.length <= 140);
    const nonUrl = sized.filter((c) => !/https?:\/\//i.test(c.quote.text));
    const pool = nonUrl.length > 0 ? nonUrl : sized;
    const picked = [...pool].sort((a, b) => b.quote.text.length - a.quote.text.length)[0];
    if (!picked) continue;
    const text = excerptAround(win, picked.idx);
    const { quote } = picked;
    out.push({ text, quote });
  }
  return out;
}

function persona(stats: Stats): Card["persona"] | undefined {
  if (stats.people === 0) return undefined; // No speakers, no persona card.
  const by = <K extends keyof Stats["perPerson"][number]>(k: K) =>
    [...stats.perPerson].sort((a, b) => (b[k] as number) - (a[k] as number))[0]!;
  const owl = by("night");
  if (owl.night >= 2) {
    return {
      archetype: "The Night Owl",
      person: owl.name,
      story: `${owl.night} messages between midnight and 5am.`,
      toast: "Get some sleep.",
      figures: [
        { label: "after midnight", value: String(owl.night) },
        { label: "messages", value: String(owl.posts) },
      ],
    };
  }
  const joker = by("laughsReceived");
  if (joker.laughsReceived >= 2) {
    return {
      archetype: "The Joker",
      person: joker.name,
      story: `${joker.laughsReceived} laughs in reply to their messages.`,
      toast: "Keep them coming.",
      figures: [{ label: "laughs", value: String(joker.laughsReceived) }],
    };
  }
  const curator = by("media");
  if (curator.media >= 2) {
    return {
      archetype: "The Curator",
      person: curator.name,
      story: `${curator.media} pictures, GIFs and clips shared.`,
      toast: "Our librarian.",
      figures: [{ label: "shared", value: String(curator.media) }],
    };
  }
  return undefined; // No clear tell, no persona card.
}

export async function buildCards(
  chat: ParsedChat,
  stats: Stats,
  chatName: string,
  dials: Dials,
  engine: PunEngine
): Promise<Card[]> {
  const cards: Card[] = [];
  cards.push({
    id: "cover",
    kind: "cover",
    colour: "baize",
    image: "man",
    title: chatName,
    number: String(stats.total),
    label: stats.kind === "document" ? "words" : "messages",
    alt:
      stats.kind === "document"
        ? `${chatName}: ${stats.total} words in ${stats.topics} sections.`
        : `${chatName}: ${stats.total} messages from ${stats.people} people.`,
  });

  const picks = stories(chat);
  const results = await Promise.all(
    picks.map(async ({ text, quote }, i) => {
      let pun: PunResponse;
      try {
        pun = await engine.pun(text, dials, i);
      } catch (err) {
        const error = err instanceof Error ? err.message : "unknown";
        console.warn(JSON.stringify({ event: "pun_story_dropped", storyIndex: i, reason: "error", error }));
        return null;
      }

      if (words(pun.pun) > MAX_PUN_WORDS) {
        try {
          pun = await engine.pun(
            text,
            dials,
            i,
            `Strictly ${MAX_PUN_WORDS} words or fewer. One crisp punchline, no long setup.`
          );
        } catch (err) {
          const error = err instanceof Error ? err.message : "unknown";
          console.warn(JSON.stringify({ event: "pun_story_dropped", storyIndex: i, reason: "retry_error", error }));
          return null;
        }
      }

      // Card check: drop anything over the brand's 12 words, or that trips the gate.
      const wordCount = words(pun.pun);
      if (wordCount > MAX_PUN_WORDS) {
        console.warn(JSON.stringify({ event: "pun_story_dropped", storyIndex: i, reason: "too_long", wordCount }));
        return null;
      }
      if (isNoGo(pun.pun)) {
        console.warn(JSON.stringify({ event: "pun_story_dropped", storyIndex: i, reason: "no_go", wordCount }));
        return null;
      }
      return { pun, quote };
    })
  );

  for (const res of results) {
    if (!res) continue;
    const { pun, quote } = res;
    const idx = cards.filter((c) => c.kind === "pun").length;
    cards.push({
      id: `pun${idx + 1}`,
      kind: "pun",
      colour: PUN_COLOURS[idx % PUN_COLOURS.length]!,
      image: PUN_IMAGES[idx % PUN_IMAGES.length],
      kicker: `Story ${idx + 1}`,
      setup: quote.text,
      punchline: pun.pun,
      reveal: { a: pun.meanings[0], b: pun.meanings[1] },
      quote: { speaker: quote.speaker, text: quote.text, when: quote.date },
      alt: `${quote.speaker} said "${quote.text}". ${pun.pun}`,
    });
  }

  const punCards = cards.filter((c) => c.kind === "pun").length;
  if (punCards < picks.length) {
    console.warn(JSON.stringify({ event: "pun_cards_summary", storiesAttempted: picks.length, punCards }));
  }

  const p = persona(stats);
  if (p) {
    cards.push({
      id: "persona",
      kind: "persona",
      colour: "port",
      image: p.archetype === "The Night Owl" ? "owl" : undefined,
      persona: p,
      alt: `${p.archetype}: ${p.person}. ${p.story} ${p.toast}`,
    });
  }

  cards.push({
    id: "share",
    kind: "share",
    colour: "paper",
    title: "Wrap your own chat",
    tiles:
      stats.kind === "document"
        ? [
            { label: "words", value: String(stats.total) },
            { label: "topics", value: String(stats.topics) },
            { label: "words in the longest section", value: String(stats.longestSection) },
          ]
        : [
            { label: "messages", value: String(stats.total) },
            { label: "people", value: String(stats.people) },
            { label: "GIFs and pictures", value: String(stats.media) },
            { label: "busiest hour", value: clock(stats.busiestHour) },
          ],
    alt: stats.kind === "document" ? `${stats.total} words, ${stats.topics} topics.` : `${stats.total} messages, ${stats.people} people.`,
  });
  return cards;
}

/** Re-check cards that came back from the app before they are published. */
export function checkCards(input: unknown): Card[] | null {
  if (!Array.isArray(input) || input.length < 1 || input.length > 20) return null;
  const kinds = new Set(["cover", "pun", "persona", "share", "story", "toast", "poem"]);
  const cols = new Set(["baize", "custard", "violet", "port", "paper"]);
  const storyKinds = new Set(["story", "toast", "poem"]);
  const out: Card[] = [];
  for (const c of input) {
    if (!c || typeof c !== "object") return null;
    const card = c as Card;
    if (typeof card.id !== "string" || !kinds.has(card.kind) || !cols.has(card.colour)) return null;
    if (JSON.stringify(card).length > (card.kind === "poem" ? 24000 : 4000)) return null;
    if (card.kind === "story" || card.kind === "toast" || card.kind === "poem") {
      if (typeof card.title !== "string" || typeof card.alt !== "string") return null;
      if (card.kind === "poem") {
        if (!Array.isArray(card.verses) || !card.verses.length || card.verses.some((v) => typeof v !== "string")) return null;
      } else {
        if (card.kind === "story" && typeof card.body !== "string") return null;
        if (card.kind === "toast" && (!Array.isArray(card.toasts) || !card.toasts.length || card.toasts.length > 2 ||
          card.toasts.some((toast) => !toast || typeof toast.title !== "string" || typeof toast.body !== "string"))) return null;
        if (card.people !== undefined && (!Array.isArray(card.people) || card.people.some((p) => typeof p !== "string"))) return null;
        if (card.number !== undefined && typeof card.number !== "string") return null;
        if (card.label !== undefined && typeof card.label !== "string") return null;
      }
    }
    if (card.kind === "pun" && (!card.punchline || words(card.punchline) > MAX_PUN_WORDS)) return null;
    if (isNoGo(JSON.stringify(card))) return null;
    out.push(card);
  }
  const storyDeck = out.some((card) => storyKinds.has(card.kind));
  if (storyDeck ? out.length > 10 || out.some((card) => !storyKinds.has(card.kind)) : out.length < 2) return null;
  return out;
}
