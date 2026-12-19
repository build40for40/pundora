import type { Period } from "./types.ts";

const DAY = 86_400_000;
const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const SEASONS = ["winter", "winter", "spring", "spring", "spring", "summer", "summer", "summer", "autumn", "autumn", "autumn", "winter"];

export const words = (n: number) => WORDS[n] ?? String(n);

/**
 * Year to date: from 1 January of the year of the chat's last message, or from its first message if it started later.
 * Times are the chat's own wall clock, read as UTC, so 1 January is midnight where the chat was.
 */
export function windowStart(first: Date, last: Date): Date {
  const newYear = new Date(Date.UTC(last.getUTCFullYear(), 0, 1));
  return first > newYear ? first : newYear;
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
