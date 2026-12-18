import type { CardColour } from "../types.ts";
import type { Beat, Card } from "./types.ts";

export const ILLUSTRATION_COLOURS = {
  "rotary-phone": ["custard", "paper", "violet"],
  "desk-calendar": ["baize", "port", "paper"],
  "film-camera": ["custard", "paper", "violet"],
  compass: ["paper", "violet", "custard"],
  "key-ring": ["baize", "port", "paper"],
  trophy: ["baize", "paper", "port"],
  "clinking-mugs": ["violet", "paper", "custard"],
  "folded-umbrella": ["custard", "violet", "paper"],
  "magnifying-glass": ["custard", "violet", "paper"],
  tortoise: ["baize", "custard", "paper"],
  man: ["baize", "violet", "port"],
  woman: ["custard", "baize", "paper"],
  bubble: ["violet", "custard", "paper"],
  wave: ["baize", "custard"],
  owl: ["port", "baize", "violet"],
  thumb: ["custard", "violet", "paper"],
  loaf: ["baize", "violet", "paper"],
  unwrap: ["violet", "paper", "baize"],
  pint: ["custard", "port", "baize"],
} satisfies Record<string, CardColour[]>;

type Illustration = keyof typeof ILLUSTRATION_COLOURS;

const SUBJECTS: [Illustration, RegExp][] = [
  ["trophy", /\b(?:awards?|troph(?:y|ies)|medals?|won|winners?)\b/i],
  ["key-ring", /\b(?:keys|house offer|moved (?:house|in)|new home|milestone)\b/i],
  ["film-camera", /\b(?:photos?|photographs?|photo dump|selfies?|snapshots?)\b/i],
  ["rotary-phone", /\b(?:voice[- ]?notes?|voice[- ]?noting|phone calls?|video calls?|voicemails?|vns?)\b/i],
  ["compass", /\b(?:trips?|holidays?|travel|travelling|flights?|road trip)\b/i],
  ["folded-umbrella", /\b(?:rain(?:ed|ing)?|showers?|weather|plan b|washout|rained off)\b/i],
  ["desk-calendar", /\b(?:calendars?|diar(?:y|ies)|reschedul\w*|polls?|next date|booked)\b/i],
  ["tortoise", /\b(?:quiet(?:est)?|lurker|slow repl\w*|silence|comeback)\b/i],
  ["magnifying-glass", /\b(?:inside joke|running joke|catchphrase|mystery|clue|detective)\b/i],
];
const BY_BEAT: Record<Beat, Illustration[]> = {
  big_picture: ["man", "bubble", "rotary-phone"],
  moments: ["woman", "film-camera", "unwrap"],
  people: ["thumb", "wave", "tortoise"],
  turn: ["loaf", "key-ring", "magnifying-glass"],
  look_ahead: ["desk-calendar", "compass", "folded-umbrella"],
};

export function storyIllustration(
  card: Card, used: Set<Illustration>, lastColour?: CardColour,
): { image: Illustration; colour: CardColour } {
  const copy = `${card.title} ${card.label} ${card.body}`;
  const subject = SUBJECTS.find(([, pattern]) => pattern.test(copy))?.[0];
  const candidates = subject ? [subject, ...BY_BEAT[card.beat]] : BY_BEAT[card.beat];
  const image = candidates.find((candidate) => !used.has(candidate)) ?? candidates[0]!;
  const colours = ILLUSTRATION_COLOURS[image];
  const colour = colours.find((candidate) => candidate !== lastColour) ?? colours[0]!;
  used.add(image);
  return { image, colour };
}
