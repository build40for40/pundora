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

/** A wrap is about eleven cards: cover, a few puns, one number, the toasts, then the share card. */
export const MAX_PUNS = 4;
export const MAX_NUMBERS = 1;
export const MAX_PERSON_TOASTS = 3;

const COLOURS: CardColour[] = ["baize", "custard", "violet", "port"];
const IMAGES = ["man", "pint", "owl", "loaf", "thumb", "woman", "wave", "unwrap"];
// Stands in for someone holding up a glass until the brand has that picture.
const CHEERS_IMAGE = "pint";

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
const clean = (s: string) => s.replace(/\*\*/g, "").replace(/\s+/g, " ").trim();
const archetypeName = (a: string) => a.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
const isNumber = (s: string) => /\d/.test(s) && s.length <= 12;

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

  // The pun has to land on its own, so a pun card is the pun and nothing else: no setup, no quote.
  let n = 0;
  let puns = 0;
  let numbers = 0;
  for (const c of recap.cards) {
    if (c === first) continue;
    const pun = clean(c.pun);
    const colour = COLOURS[(n + 1) % COLOURS.length]!;
    const image = IMAGES[(n + 1) % IMAGES.length];
    if (pun && words(pun) <= 12) {
      if (puns >= MAX_PUNS) continue;
      puns++;
      out.push({
        id: `s${++n}`,
        kind: "pun",
        colour,
        image,
        kicker: c.people[0] ? clean(c.people[0]) : undefined,
        punchline: pun,
        alt: `${pun} ${clean(c.title)}`,
      });
    } else if (!pun && numbers < MAX_NUMBERS && isNumber(clean(c.big))) {
      numbers++;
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

  // The ending is a toast to the year: a few people, then the whole room, all with a glass in hand.
  const seen = new Set<string>();
  const group = recap.toasts.find((t) => !t.person || !t.archetype || t.person.toLowerCase() === "everyone");
  let p = 0;
  for (const t of recap.toasts) {
    if (p === MAX_PERSON_TOASTS) break;
    if (t === group || !t.person || !t.archetype || seen.has(t.person)) continue;
    seen.add(t.person);
    p++;
    out.push({
      id: `toast${p}`,
      kind: "persona",
      colour: p % 2 ? "port" : "violet",
      image: CHEERS_IMAGE,
      persona: { archetype: archetypeName(t.archetype), person: t.person, story: clean(t.text), toast: "", figures: [] },
      alt: `${archetypeName(t.archetype)}: ${t.person}. ${clean(t.text)}`,
    });
  }
  if (group) {
    out.push({
      id: "toast-room",
      kind: "persona",
      colour: "custard",
      image: CHEERS_IMAGE,
      persona: { archetype: "Cheers", person: "Everyone", story: clean(group.text), toast: "", figures: [] },
      alt: `Cheers, everyone. ${clean(group.text)}`,
    });
  }

  const tiles = recap.cards
    .filter((c) => isNumber(clean(c.big)))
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
