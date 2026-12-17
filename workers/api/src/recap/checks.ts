import { statNumbers } from "./stats.ts";
import { normaliseForMatch } from "./text.ts";
import type { Cut, Recap, Stats, Toast } from "./types.ts";

/** Words that put a line on the never-include list, whatever the model thought. A backstop, not the main gate. */
export const SENSITIVE =
  /\b(funeral|passed away|passing of|died|dying|death|bereave\w*|condolences|grie(f|ving)|r\.?i\.?p\b|cancer|chemo\w*|tumou?r|diagnos\w*|hospital|hospice|surgery|operation on|miscarriage|illness|terminal|sick note|depress\w*|anxiety|therapy|rehab|redundan\w*|laid off|bankrupt\w*|debt|overdraft|bailiff|eviction|divorce|pregnan\w*|weight loss|injur\w*|broke (?:my|his|her|their) (?:leg|arm|wrist|ankle))\b/i;

const MONTHS = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
const DATE_NUM = new RegExp(`\\b\\d{1,2}(?:st|nd|rd|th)?\\s+(?:${MONTHS})\\b|\\b(?:${MONTHS})\\s+\\d{1,2}(?:st|nd|rd|th)?\\b`, "gi");
const TIME = /\b(\d{1,2})(?:[:.]\d{2})?\s?(am|pm)\b|\b(\d{1,2}):\d{2}\b/gi;
const QUOTED = /[“"]([^”"]{3,200})[”"]|‘([^’]{8,200})’/g;

/** Numbers in text that look like stats but aren't in the computed stats. Small counting numbers and years pass. */
export function unknownNumbers(text: string, allowed: Set<number>): number[] {
  const bad: number[] = [];
  const stripped = text.replace(QUOTED, " ").replace(DATE_NUM, " ");
  for (const m of stripped.matchAll(TIME)) {
    const hour = Number(m[1] ?? m[3]);
    const h24 = m[2]?.toLowerCase() === "pm" && hour < 12 ? hour + 12 : m[2]?.toLowerCase() === "am" && hour === 12 ? 0 : hour;
    if (!allowed.has(h24) && !allowed.has(hour)) bad.push(hour);
  }
  for (const m of stripped.replace(TIME, " ").matchAll(/\d[\d,]*(?:\.\d+)?/g)) {
    const n = Number(m[0].replace(/,/g, ""));
    if (n <= 10 || (n >= 1990 && n <= 2100 && Number.isInteger(n))) continue;
    if (!allowed.has(n)) bad.push(n);
  }
  return bad;
}

/** Quoted spans of three words or more that nobody said. */
export function inventedQuotes(text: string, said: string[]): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(QUOTED)) {
    const q = (m[1] ?? m[2]).trim();
    if (q.split(/\s+/).length < 3) continue;
    const n = normaliseForMatch(q).replace(/[.,!?…]+$/, "");
    if (!said.some((s) => s.includes(n))) out.push(q);
  }
  return out;
}

export function namesIn(text: string, names: string[]): string[] {
  return names.filter((n) => n && new RegExp(`(^|[^\\p{L}])${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^\\p{L}])`, "iu").test(text));
}

export type CheckContext = {
  stats: Stats;
  /** Every message text the stories rest on, already normalised. */
  said: string[];
  removed: string[];
};

/** The Worker's own gate, run next to the safety model. Returns cuts and structural warnings. */
export function codeChecks(recap: Recap, ctx: CheckContext): { cuts: Cut[]; warnings: string[] } {
  const allowed = statNumbers(ctx.stats);
  const cuts: Cut[] = [];
  const cut = (where: Cut["where"], index: number, reason: string) => cuts.push({ where, index, reason, by: "code" });
  const shortPeriod = !ctx.stats.period.full_year;
  const yearWords = /\byour (?:whole )?year\b|\byear in review\b|\bwhole year\b/i;

  recap.cards.forEach((c, i) => {
    const facts = `${c.big}\n${c.title}\n${c.body}`;
    const all = `${facts}\n${c.pun}\n${c.people.join(" ")}`;
    const numbers = unknownNumbers(facts, allowed);
    if (numbers.length) cut("card", i, `numbers not in the stats: ${numbers.join(", ")}`);
    const quotes = inventedQuotes(`${c.title}\n${c.body}`, ctx.said);
    if (quotes.length) cut("card", i, `quote nobody said: ${quotes[0]}`);
    const named = namesIn(all, ctx.removed);
    if (named.length) cut("card", i, `names a removed member: ${named.join(", ")}`);
    if (SENSITIVE.test(all)) cut("card", i, `sensitive subject: ${all.match(SENSITIVE)?.[0]}`);
    if (shortPeriod && yearWords.test(all)) cut("card", i, "calls a short period a year");
  });
  recap.toasts.forEach((t, i) => {
    const all = `${t.person ?? ""} ${t.text}`;
    const named = namesIn(all, ctx.removed);
    if (named.length) cut("toast", i, `names a removed member: ${named.join(", ")}`);
    if (SENSITIVE.test(all)) cut("toast", i, `sensitive subject: ${all.match(SENSITIVE)?.[0]}`);
    if (inventedQuotes(t.text, ctx.said).length) cut("toast", i, "quote nobody said");
    if (shortPeriod && yearWords.test(all)) cut("toast", i, "calls a short period a year");
  });
  recap.poem.verses.forEach((v, i) => {
    const named = namesIn(v, ctx.removed);
    if (named.length) cut("verse", i, `names a removed member: ${named.join(", ")}`);
    if (SENSITIVE.test(v)) cut("verse", i, `sensitive subject: ${v.match(SENSITIVE)?.[0]}`);
    if (shortPeriod && yearWords.test(v)) cut("verse", i, "calls a short period a year");
  });

  return { cuts, warnings: toastWarnings(recap.toasts) };
}

/** Exactly five individual toasts from five different archetypes, then one for the room. */
export function toastWarnings(toasts: Toast[]): string[] {
  const warnings: string[] = [];
  const individual = toasts.filter((t) => t.person);
  const group = toasts.filter((t) => !t.person);
  if (individual.length !== 5) warnings.push(`expected 5 individual toasts, got ${individual.length}`);
  const archetypes = new Set(individual.map((t) => (t.archetype ?? "").toLowerCase()).filter(Boolean));
  if (archetypes.size !== individual.length) warnings.push("individual toasts don't have one archetype each");
  if (new Set(individual.map((t) => t.person)).size !== individual.length) warnings.push("a person got two toasts");
  if (group.length !== 1 || toasts[toasts.length - 1]?.person) warnings.push("the group toast should be one, and last");
  return warnings;
}

export function applyCuts<T extends Recap>(recap: T, cuts: Cut[]): T {
  const drop = (where: Cut["where"]) => new Set(cuts.filter((c) => c.where === where).map((c) => c.index));
  const cards = drop("card");
  const toasts = drop("toast");
  const verses = drop("verse");
  return {
    ...recap,
    cards: recap.cards.filter((_, i) => !cards.has(i)),
    toasts: recap.toasts.filter((_, i) => !toasts.has(i)),
    poem: { ...recap.poem, verses: recap.poem.verses.filter((_, i) => !verses.has(i)) },
  };
}
