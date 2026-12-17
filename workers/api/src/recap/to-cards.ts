import type { Card as AppCard, CardColour } from "../types.ts";
import type { Licence, StoredRecap } from "./types.ts";

/**
 * Turns the story engine's recap into the cards the app and the viewer already know
 * (the same shape POST /generate answers with), so one app flow can use either.
 *
 *   stats-style cards (a number and a label)  -> "cover" cards, which show a big number
 *   cards with a pun (12 words or fewer)      -> "pun" cards
 *   toasts that name a person and archetype   -> "persona" cards (up to three)
 *   the first four numbers                    -> the closing "share" card
 *
 * The poem is not carried over yet: the app has no card for it.
 */
export const STORY_ENGINE_VERSION = "story-engine-v1";
export const MAX_APP_CARDS = 20;

const COLOURS: CardColour[] = ["baize", "custard", "violet", "port"];
const IMAGES = ["man", "pint", "owl", "loaf", "thumb", "woman", "wave", "unwrap"];

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
const clean = (s: string) => s.replace(/\*\*/g, "").replace(/\s+/g, " ").trim();
const archetypeName = (a: string) => a.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());

export function recapToCards(recap: StoredRecap): AppCard[] {
  const out: AppCard[] = [];
  const first = recap.cards.find((c) => c.big);
  out.push({
    id: "cover",
    kind: "cover",
    colour: "baize",
    image: "man",
    title: clean(recap.title),
    number: first ? clean(first.big) : undefined,
    label: first ? clean(first.label) : undefined,
    alt: `${clean(recap.title)}. ${first ? clean(first.title) : ""}`.trim(),
  });

  let n = 0;
  for (const c of recap.cards) {
    if (out.length >= MAX_APP_CARDS - 5) break;
    if (c === first) continue;
    const colour = COLOURS[(n + 1) % COLOURS.length]!;
    const image = IMAGES[(n + 1) % IMAGES.length];
    const pun = clean(c.pun);
    const who = c.people[0] ?? "";
    if (pun && words(pun) <= 12) {
      out.push({
        id: `s${++n}`,
        kind: "pun",
        colour,
        image,
        kicker: clean(c.label),
        setup: clean(c.title),
        punchline: pun,
        quote: { speaker: who, text: clean(c.body), when: "" },
        alt: `${clean(c.title)} ${pun}`,
      });
    } else if (c.big) {
      out.push({
        id: `s${++n}`,
        kind: "cover",
        colour,
        image,
        title: clean(c.title),
        number: clean(c.big),
        label: clean(c.label),
        alt: `${clean(c.title)} ${clean(c.body)}`,
      });
    }
  }

  let p = 0;
  for (const t of recap.toasts) {
    if (p === 3) break;
    if (!t.person || !t.archetype) continue;
    p++;
    out.push({
      id: `persona${p}`,
      kind: "persona",
      colour: "port",
      image: t.archetype === "night_owl" ? "owl" : undefined,
      persona: { archetype: archetypeName(t.archetype), person: t.person, story: clean(t.text), toast: "", figures: [] },
      alt: `${archetypeName(t.archetype)}: ${t.person}. ${clean(t.text)}`,
    });
  }

  const tiles = recap.cards
    .filter((c) => c.big && c.big.length <= 12)
    .slice(0, 4)
    .map((c) => ({ label: clean(c.label), value: clean(c.big) }));
  out.push({
    id: "share",
    kind: "share",
    colour: "paper",
    title: "Pull your own cracker",
    tiles,
    alt: tiles.map((t) => `${t.value} ${t.label}`).join(", ") || "Pull your own cracker",
  });
  return out;
}

/** What POST /generate answers with, built from a finished recap. */
export function recapToGenerated(recap: StoredRecap, engine: string, dials?: Licence) {
  const cards = recapToCards(recap);
  const people = [...new Set(recap.cards.flatMap((c) => c.people))];
  return {
    chatName: clean(recap.group_name || recap.title).slice(0, 80) || "Your chat",
    dials: dials ?? null,
    promptVersion: STORY_ENGINE_VERSION,
    engine,
    people,
    cards,
  };
}
