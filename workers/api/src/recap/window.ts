import type { Period } from "./types.ts";

const DAY = 86_400_000;
const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const SEASONS = ["winter", "winter", "spring", "spring", "spring", "summer", "summer", "summer", "autumn", "autumn", "autumn", "winter"];

export const words = (n: number) => WORDS[n] ?? String(n);

/** The last 12 months of the chat, or all of it if it's shorter. */
export function windowStart(first: Date, last: Date): Date {
  const yearBack = new Date(last.getTime() - 365 * DAY);
  return first > yearBack ? first : yearBack;
}

/** The period the recap covers, and how to name it. Only a full year is "your year". */
export function periodFor(start: Date, end: Date): Period {
  const days = Math.max(1, Math.round((end.getTime() - start.getTime()) / DAY) + 1);
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const base = { start: iso(start), end: iso(end), days };
  if (days >= 335) return { ...base, full_year: true, label: "your year" };
  const weeks = Math.max(1, Math.round(days / 7));
  if (days <= 84) return { ...base, full_year: false, label: weeks === 1 ? "the last week" : `the last ${words(weeks)} weeks` };
  const s = SEASONS[start.getUTCMonth()];
  if (days <= 100 && s === SEASONS[end.getUTCMonth()]) return { ...base, full_year: false, label: `your ${s}` };
  const months = Math.max(2, Math.round(days / 30.4));
  return { ...base, full_year: false, label: `the last ${words(months)} months` };
}
