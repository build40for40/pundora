import type { Period } from "./types.ts";

const DAY = 86_400_000;
const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const SEASONS = ["winter", "winter", "spring", "spring", "spring", "summer", "summer", "summer", "autumn", "autumn", "autumn", "winter"];

export const words = (n: number) => WORDS[n] ?? String(n);

/** Up to this day of January, a chat still wraps the year before: a few days of the new one isn't a year. */
export const EARLY_JANUARY_DAYS = 14;

/**
 * The year to wrap: from 1 January of the year of the chat's last message, or from its first message if it
 * started later. In early January it's the year before, if anyone wrote in it. end is exclusive.
 * Times are the chat's own wall clock, read as UTC, so 1 January is midnight where the chat was.
 */
export function yearWindow(first: Date, last: Date, hadLastYear: (from: Date, to: Date) => boolean): { start: Date; end: Date } {
  let year = last.getUTCFullYear();
  const early = last.getUTCMonth() === 0 && last.getUTCDate() <= EARLY_JANUARY_DAYS;
  if (early && hadLastYear(new Date(Date.UTC(year - 1, 0, 1)), new Date(Date.UTC(year, 0, 1)))) year -= 1;
  const newYear = new Date(Date.UTC(year, 0, 1));
  return { start: first > newYear ? first : newYear, end: new Date(Date.UTC(year + 1, 0, 1)) };
}

/**
 * The period the recap covers, and how to name it. fromNewYear: the chat is older than the year, so the
 * window starts on 1 January. Only a year running to (near enough) its end is "your 2026".
 */
export function periodFor(start: Date, end: Date, fromNewYear = false): Period {
  const days = Math.max(1, Math.round((end.getTime() - start.getTime()) / DAY) + 1);
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const base = { start: iso(start), end: iso(end), days };
  const year = end.getUTCFullYear();
  if (fromNewYear) {
    const span = Math.round((end.getTime() - Date.UTC(year, 0, 1)) / DAY) + 1;
    if (span >= 335) return { ...base, full_year: true, label: `your ${year}` };
    return { ...base, full_year: false, label: `${year} so far` };
  }
  if (days >= 335) return { ...base, full_year: true, label: `your ${year}` };
  const weeks = Math.max(1, Math.round(days / 7));
  if (days <= 84) return { ...base, full_year: false, label: weeks === 1 ? "the last week" : `the last ${words(weeks)} weeks` };
  const s = SEASONS[start.getUTCMonth()];
  if (days <= 100 && s === SEASONS[end.getUTCMonth()]) return { ...base, full_year: false, label: `your ${s}` };
  const months = Math.max(2, Math.round(days / 30.4));
  return { ...base, full_year: false, label: `the last ${words(months)} months` };
}
