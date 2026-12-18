import type { Card as AppCard } from "../types.ts";
import { ILLUSTRATION_COLOURS, storyIllustration } from "./illustrations.ts";
import type { Beat, Licence, StoredRecap } from "./types.ts";

export const STORY_ENGINE_VERSION = "story-engine-v2";
const BEATS: Beat[] = ["big_picture", "moments", "people", "turn", "look_ahead"];

const clean = (s: string) => s.replace(/\*\*/g, "").trim();
const unique = (values: string[]) => [...new Set(values.map(clean).filter(Boolean))];
const isGroup = (person?: string) => !person?.trim() || /^everyone$/i.test(person.trim());

function recapPeople(recap: StoredRecap): string[] {
  // Older jobs lack a participant list. Use their approved story and toast names.
  return unique(recap.participants ?? [
    ...recap.cards.flatMap((card) => card.people),
    ...recap.toasts.flatMap((toast) => toast.person && !isGroup(toast.person) ? [toast.person] : []),
  ]);
}

export function recapToCards(recap: StoredRecap): AppCard[] {
  const participants = recapPeople(recap);
  const verses = recap.poem.verses.map(clean).filter(Boolean);
  const groupToasts = recap.toasts.filter((toast) => isGroup(toast.person));
  const personalToasts = recap.toasts.filter((toast) => !isGroup(toast.person));
  const reservePoem = verses.length ? 1 : 0;
  const maxToastCards = 10 - reservePoem - Math.min(5, recap.cards.length);
  const maxToasts = maxToastCards * 2;
  const groups = groupToasts.slice(0, maxToasts);
  const toasts = [...personalToasts.slice(0, maxToasts - groups.length), ...groups];

  const storyLimit = 10 - reservePoem - Math.ceil(toasts.length / 2);
  const chosen = new Set<number>();
  // Preserve the arc by taking one story per beat before filling spare slots.
  for (const beat of BEATS) {
    const index = recap.cards.findIndex((card) => card.beat === beat);
    if (index !== -1 && chosen.size < storyLimit) chosen.add(index);
  }
  for (let index = 0; index < recap.cards.length && chosen.size < storyLimit; index++) chosen.add(index);

  const cards: AppCard[] = [];
  const used = new Set<ReturnType<typeof storyIllustration>["image"]>();
  for (const [index, card] of recap.cards.entries()) {
    if (!chosen.has(index)) continue;
    const { image, colour } = storyIllustration(card, used, cards.at(-1)?.colour);
    cards.push({
      id: `story-${index + 1}`,
      kind: "story",
      colour,
      image,
      title: clean(card.title),
      number: clean(card.big),
      label: clean(card.label),
      body: clean(card.body),
      people: unique(card.people).filter((person) => participants.includes(person)),
      alt: clean(card.title),
    });
  }

  for (let offset = 0; offset < toasts.length; offset += 2) {
    const pair = toasts.slice(offset, offset + 2);
    const hasGroup = pair.some((toast) => isGroup(toast.person));
    const entries = pair.map((toast) => ({
      title: isGroup(toast.person) ? "Cheers, everyone" : `To ${clean(toast.person ?? "")}`,
      body: clean(toast.text),
    }));
    const image = hasGroup ? "pint" : "clinking-mugs";
    const colours = ILLUSTRATION_COLOURS[image];
    const colour = colours.find((candidate) => candidate !== cards.at(-1)?.colour) ?? colours[0]!;
    cards.push({
      id: `toast-${offset / 2 + 1}`,
      kind: "toast",
      colour,
      image,
      title: entries.map((toast) => toast.title).join(" · "),
      toasts: entries,
      people: hasGroup ? participants : [],
      alt: entries.map((toast) => toast.title).join(". "),
    });
  }

  if (verses.length) {
    const title = clean(recap.poem.title);
    cards.push({ id: "poem", kind: "poem", colour: cards.at(-1)?.colour === "port" ? "violet" : "port", title, verses, alt: title });
  }
  return cards;
}

export function recapToGenerated(recap: StoredRecap, engine: string, dials?: Licence) {
  return {
    chatName: clean(recap.group_name || recap.title).slice(0, 80) || "Your chat",
    dials: dials ?? null,
    promptVersion: STORY_ENGINE_VERSION,
    engine,
    people: recapPeople(recap),
    cards: recapToCards(recap),
  };
}
