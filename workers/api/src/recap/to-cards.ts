import type { Card as AppCard, CardColour } from "../types.ts";
import type { Beat, Licence, StoredRecap } from "./types.ts";

export const STORY_ENGINE_VERSION = "story-engine-v2";
const COLOURS: Record<Beat, CardColour> = {
  big_picture: "baize",
  moments: "custard",
  people: "violet",
  turn: "port",
  look_ahead: "custard",
};
const IMAGES = ["man", "wave", "bubble", "thumb", "unwrap", "woman", "owl", "loaf"];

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
  for (const beat of Object.keys(COLOURS)) {
    const index = recap.cards.findIndex((card) => card.beat === beat);
    if (index !== -1 && chosen.size < storyLimit) chosen.add(index);
  }
  for (let index = 0; index < recap.cards.length && chosen.size < storyLimit; index++) chosen.add(index);

  const cards: AppCard[] = recap.cards.flatMap((card, index) => chosen.has(index) ? [{
    id: `story-${index + 1}`,
    kind: "story",
    colour: COLOURS[card.beat],
    image: IMAGES[index % IMAGES.length],
    title: clean(card.title),
    number: clean(card.big),
    label: clean(card.label),
    body: clean(card.body),
    people: unique(card.people).filter((person) => participants.includes(person)),
    alt: clean(card.title),
  }] : []);

  for (let offset = 0; offset < toasts.length; offset += 2) {
    const pair = toasts.slice(offset, offset + 2);
    const hasGroup = pair.some((toast) => isGroup(toast.person));
    const entries = pair.map((toast) => ({
      title: isGroup(toast.person) ? "Cheers, everyone" : `To ${clean(toast.person ?? "")}`,
      body: clean(toast.text),
    }));
    cards.push({
      id: `toast-${offset / 2 + 1}`,
      kind: "toast",
      colour: hasGroup ? "custard" : offset % 4 ? "violet" : "port",
      image: "pint",
      title: entries.map((toast) => toast.title).join(" · "),
      toasts: entries,
      people: hasGroup ? participants : [],
      alt: entries.map((toast) => toast.title).join(". "),
    });
  }

  if (verses.length) {
    const title = clean(recap.poem.title);
    cards.push({ id: "poem", kind: "poem", colour: "port", title, verses, alt: title });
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
