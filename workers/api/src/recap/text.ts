/** Small text helpers shared by the stats, the signals and the checks. */

export const STOPWORDS = new Set(
  (
    "a about above after again against all am an and any are as at be because been before being below between both but by " +
    "can could did do does doing down during each few for from further had has have having he her here hers herself him " +
    "himself his how i if in into is it its itself just me more most my myself no nor not now of off on once only or other " +
    "our ours ourselves out over own same she should so some such than that the their theirs them themselves then there " +
    "these they this those through to too under until up very was we were what when where which while who whom why will " +
    "with would you your yours yourself yourselves im i'm it's its dont don't thats that's yeah yes ok okay oh lol haha " +
    "u ur get got go going just like one also well really think know see yep nah na x xx hi hey ill i'll ive i've youre " +
    "you're cant can't wont won't isnt isn't didnt didn't gonna wanna"
  ).split(" "),
);

export const LAUGH = /(😂|🤣|😆|😹|\bha(ha)+h?\b|\bhe(he)+\b|\blo+l+\b|\blmf?ao+\b|\brofl\b|\bpmsl\b|\bdead\b 💀|💀)/i;
export const WELCOME = /\b(welcome|congrats|congratulations|well done|happy birthday|happy bday|hbd)\b/i;
export const EMOJI = /\p{Extended_Pictographic}(?:️|‍\p{Extended_Pictographic})*/gu;

export function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[’']/g, "'")
    .split(/[^\p{L}\p{N}']+/u)
    .map((w) => w.replace(/^'+|'+$/g, ""))
    .filter(Boolean);
}

export function contentWords(text: string): string[] {
  return tokens(text).filter((w) => w.length >= 4 && !STOPWORDS.has(w) && !/^\d+$/.test(w));
}

export function domainOf(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

export const minutes = (a: string, b: string) => Math.abs(new Date(b).getTime() - new Date(a).getTime()) / 60_000;
/** The first `n` characters, never splitting an emoji (a lone half would make the API reject the whole request). */
export function cut(text: string, n: number): string {
  const chars = Array.from(text);
  return chars.length <= n ? text : chars.slice(0, n).join("");
}

export const dayOf = (ts: string) => ts.slice(0, 10);
export const hourOf = (ts: string) => new Date(ts).getUTCHours();
export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const weekdayOf = (ts: string) => WEEKDAYS[new Date(ts).getUTCDay()];

export function median(values: number[]): number {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

export function topCounts<T extends string>(counts: Map<T, number>, n: number): [T, number][] {
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, n);
}

/** Lower case, straight quotes, single spaces: for verbatim comparisons. */
export function normaliseForMatch(text: string): string {
  return text
    .toLowerCase()
    .replace(/[‘’`]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[…]/g, "...")
    .replace(/\s+/g, " ")
    .trim();
}
