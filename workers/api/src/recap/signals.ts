import { laughterCounts, replyTargets } from "./stats.ts";
import { LAUGH, STOPWORDS, WELCOME, WEEKDAYS, contentWords, dayOf, hourOf, median, minutes, tokens } from "./text.ts";
import type { Candidate, Chat, Message, SignalType, Stats } from "./types.ts";

const DAY = 86_400_000;
const MAX_PER_SIGNAL = 6;

type Draft = Omit<Candidate, "id">;

/** Finds the candidate moments: spikes, catchphrases, plans that never happened and so on. Pure code. */
export function findCandidates(chat: Chat, stats: Stats): Candidate[] {
  const messages = chat.messages.filter((m) => !m.deleted);
  const ctx = { messages, stats, replies: replyTargets(messages), laughs: laughterCounts(messages), chat };
  const drafts: Draft[] = [
    ...spikes(ctx),
    ...catchphrases(ctx),
    ...plans(ctx),
    ...predictions(ctx),
    ...unanswered(ctx),
    ...quietVoices(ctx),
    ...charged(ctx),
    ...mediaMoments(ctx),
    ...callbacks(ctx),
    ...rituals(ctx),
    ...habits(ctx),
    ...vanishings(ctx),
    ...milestones(ctx),
  ];
  return drafts.map((d, i) => ({ id: `c${i + 1}`, ...d }));
}

type Ctx = { messages: Message[]; stats: Stats; replies: number[]; laughs: number[]; chat: Chat };

function around(messages: Message[], i: number, before = 10, after = 15): string[] {
  return messages.slice(Math.max(0, i - before), Math.min(messages.length, i + after + 1)).map((m) => m.id);
}
const authorsOf = (messages: Message[], ids: string[]) => {
  const set = new Set(ids);
  return [...new Set(messages.filter((m) => set.has(m.id)).map((m) => m.author))];
};
function topVoices(messages: Message[], ids: string[], n: number): string[] {
  const set = new Set(ids);
  const counts = new Map<string, number>();
  for (const m of messages) if (set.has(m.id)) counts.set(m.author, (counts.get(m.author) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([p]) => p);
}
function best(drafts: Draft[], n = MAX_PER_SIGNAL): Draft[] {
  return drafts.sort((a, b) => b.score - a.score).slice(0, n);
}

function spikes({ messages, stats }: Ctx): Draft[] {
  const byDay = new Map<string, number[]>();
  messages.forEach((m, i) => byDay.set(dayOf(m.ts), [...(byDay.get(dayOf(m.ts)) ?? []), i]));
  const med = median([...byDay.values()].map((v) => v.length));
  const out: Draft[] = [];
  for (const [day, idx] of byDay) {
    if (idx.length < Math.max(8, 2.5 * med)) continue;
    // Centre the window on the busiest hour of that day.
    const hours = new Map<number, number[]>();
    for (const i of idx) hours.set(hourOf(messages[i].ts), [...(hours.get(hourOf(messages[i].ts)) ?? []), i]);
    const peak = [...hours.values()].sort((a, b) => b.length - a.length)[0];
    const window = around(messages, peak[0], 5, 30);
    out.push({
      signal: "spike",
      summary: `${idx.length} messages on ${day}, ${(idx.length / Math.max(1, med)).toFixed(1)} times a normal day`,
      score: idx.length / Math.max(1, med),
      people: topVoices(messages, window, 3),
      window,
      facts: { date: day, count: idx.length, median_day: med, busiest_day: day === stats.busiest_day.date ? "yes" : "no" },
    });
  }
  return best(out, 4);
}

function catchphrases({ messages }: Ctx): Draft[] {
  const seen = new Map<string, { authors: Set<string>; idx: number[]; texts: Set<string> }>();
  // A long message pasted or repeated word for word is boilerplate, not a catchphrase.
  const copies = new Map<string, number>();
  for (const m of messages) copies.set(m.text.toLowerCase(), (copies.get(m.text.toLowerCase()) ?? 0) + 1);
  messages.forEach((m, i) => {
    const t = tokens(m.text);
    if (t.length >= 6 && (copies.get(m.text.toLowerCase()) ?? 0) >= 3) return;
    const local = new Set<string>();
    for (let n = 2; n <= 5; n++) {
      for (let k = 0; k + n <= t.length; k++) {
        const gram = t.slice(k, k + n);
        if (gram.every((w) => STOPWORDS.has(w) || w.length < 3)) continue;
        if (STOPWORDS.has(gram[0]) && STOPWORDS.has(gram[n - 1]) && n === 2) continue;
        local.add(gram.join(" "));
      }
    }
    for (const g of local) {
      const e = seen.get(g) ?? { authors: new Set(), idx: [], texts: new Set() };
      e.authors.add(m.author);
      e.idx.push(i);
      e.texts.add(m.text.toLowerCase());
      seen.set(g, e);
    }
  });
  const hits = [...seen.entries()].filter(([, e]) => e.authors.size >= 3 && e.texts.size >= 3);
  // Keep the longest phrase when a shorter one is just part of it with the same people.
  const kept = hits.filter(([g, e]) => !hits.some(([h, f]) => h !== g && h.includes(g) && f.authors.size >= e.authors.size && f.idx.length >= e.idx.length * 0.8));
  const out = kept.map(([g, e]): Draft => {
    const first = e.idx[0];
    const later = e.idx[Math.floor(e.idx.length / 2)];
    const window = [...new Set([...around(messages, first, 4, 6), ...around(messages, later, 4, 6), ...around(messages, e.idx[e.idx.length - 1], 3, 4)])];
    return {
      signal: "catchphrase",
      summary: `"${g}" said ${e.idx.length} times by ${e.authors.size} people`,
      score: e.authors.size * 2 + e.idx.length + g.split(" ").length,
      people: [...e.authors],
      window,
      facts: { phrase: g, uses: e.idx.length, people: e.authors.size, first_used_by: messages[first].author },
    };
  });
  return best(out, 5);
}

const PLAN = /\b(we should|let'?s (?:do|go|get|have|book|plan|organi[sz]e|meet|try)|shall we|who'?s up for|next time we|we need to (?:do|go|get|book|plan)|we must (?:do|go|get)|someone should organi[sz]e)\b/i;
const FOLLOW = /\b(booked|confirmed|tickets?|see you (?:there|then|tomorrow|tonight)|on my way|omw|done it|we did it|that was (?:great|amazing|brilliant|fun)|what a (?:night|day|trip))\b/i;

function plans({ messages }: Ctx): Draft[] {
  const out: Draft[] = [];
  messages.forEach((m, i) => {
    if (!PLAN.test(m.text) || m.text.length < 12) return;
    const window = around(messages, i, 3, 12);
    const people = authorsOf(messages, window);
    const until = new Date(m.ts).getTime() + 14 * DAY;
    const words = new Set(contentWords(m.text));
    const followed = messages.slice(i + 1).some((n) => {
      if (new Date(n.ts).getTime() > until) return false;
      if (!people.includes(n.author)) return false;
      return FOLLOW.test(n.text) && contentWords(n.text).some((w) => words.has(w));
    });
    if (followed) return;
    const keen = messages.slice(i + 1, i + 13).filter((n) => n.author !== m.author && /\b(yes|yess+|in|i'?m in|deffo|definitely|count me in|let'?s do it|100%|absolutely)\b/i.test(n.text)).length;
    out.push({
      signal: "unhappened_plan",
      summary: `${m.author} proposed "${m.text.slice(0, 80)}" and ${keen} people were keen, with no sign it happened`,
      score: keen + words.size * 0.2,
      people,
      window,
      facts: { proposed_by: m.author, date: dayOf(m.ts), keen },
    });
  });
  return best(out);
}

const PREDICT = /\b(i bet|bet you|mark my words|calling it|you heard it here|guarantee|will definitely|is going to (?:win|happen|be)|by (?:january|february|march|april|may|june|july|august|september|october|november|december|christmas|easter|summer|next year))\b/i;

function predictions({ messages }: Ctx): Draft[] {
  const out: Draft[] = [];
  messages.forEach((m, i) => {
    if (!PREDICT.test(m.text) || m.text.trim().endsWith("?")) return;
    const window = around(messages, i, 3, 10);
    const words = new Set(contentWords(m.text));
    const echoes = messages.slice(i + 30).filter((n) => contentWords(n.text).filter((w) => words.has(w)).length >= 2).length;
    out.push({
      signal: "prediction",
      summary: `${m.author} called it: "${m.text.slice(0, 90)}"`,
      score: 1 + echoes + (/mark my words|calling it|you heard it here/i.test(m.text) ? 2 : 0),
      people: [m.author],
      window,
      facts: { by: m.author, date: dayOf(m.ts), later_mentions: echoes },
    });
  });
  return best(out);
}

function unanswered({ messages }: Ctx): Draft[] {
  const out: Draft[] = [];
  messages.forEach((m, i) => {
    if (!m.text.trim().endsWith("?") || m.text.length < 15) return;
    const words = contentWords(m.text);
    if (!words.length) return;
    const next = messages.slice(i + 1, i + 31);
    const answered = next.some(
      (n, k) =>
        n.author !== m.author &&
        minutes(m.ts, n.ts) < 240 &&
        ((k < 5 && minutes(m.ts, n.ts) <= 30) || contentWords(n.text).some((w) => words.includes(w)) || /^(yes|no|yeah|nope|yep|in|i'?m in|probably|dunno|not sure)\b/i.test(n.text)),
    );
    if (answered) return;
    const echo = messages.slice(i + 31).findIndex((n) => contentWords(n.text).filter((w) => words.includes(w)).length >= Math.min(2, words.length));
    if (echo < 0) return;
    const j = i + 31 + echo;
    out.push({
      signal: "unanswered",
      summary: `${m.author} asked "${m.text.slice(0, 90)}" and nobody answered, but it came back later`,
      score: 1 + words.length * 0.3,
      people: [m.author, messages[j].author],
      window: [...around(messages, i, 2, 6), ...around(messages, j, 2, 4)],
      facts: { by: m.author, asked: dayOf(m.ts), echoed: dayOf(messages[j].ts) },
    });
  });
  return best(out, 4);
}

/** How the room answered message i: messages from others in the next 10 minutes, and laughing ones in the next 10. */
function reaction(messages: Message[], i: number): { replies: number; laughs: number } {
  const m = messages[i];
  let replies = 0;
  let laughs = 0;
  for (let k = i + 1; k < Math.min(messages.length, i + 25); k++) {
    const n = messages[k];
    if (minutes(m.ts, n.ts) > 10) break;
    if (n.author === m.author) continue;
    replies++;
    if (k <= i + 10 && LAUGH.test(n.text)) laughs++;
  }
  laughs += (m.reactions ?? []).filter((r) => /😂|🤣|😆/.test(r.emoji)).reduce((s, r) => s + r.count, 0);
  replies += (m.reactions ?? []).reduce((s, r) => s + r.count, 0) > 5 ? 2 : 0;
  return { replies, laughs };
}

function quietVoices({ messages, stats }: Ctx): Draft[] {
  const ranked = [...stats.people].sort((a, b) => a.messages - b.messages);
  // The bottom 30% by volume, ties included.
  const cutoff = ranked[Math.max(0, Math.floor(ranked.length * 0.3) - 1)]?.messages ?? 0;
  const quiet = new Set(ranked.filter((p) => p.messages <= cutoff).map((p) => p.name));
  // Slack thread replies count for their parent.
  const threadReplies = new Map<string, number>();
  for (const m of messages) if (m.replyTo) threadReplies.set(m.replyTo, (threadReplies.get(m.replyTo) ?? 0) + 1);
  const roomTypical = median(messages.map((_, i) => {
    const r = reaction(messages, i);
    return r.replies + r.laughs;
  }));
  const out: Draft[] = [];
  for (const name of quiet) {
    const own = messages.map((m, i) => [m, i] as const).filter(([m]) => m.author === name);
    if (!own.length) continue;
    const got = own.map(([m, i]) => {
      const r = reaction(messages, i);
      return { m, i, replies: r.replies + (threadReplies.get(m.id) ?? 0), laughs: r.laughs };
    });
    const top = got.sort((a, b) => b.replies + b.laughs - (a.replies + a.laughs))[0];
    const total = top.replies + top.laughs;
    // Measured against the room, not the person: a lurker has too few posts to have a "normal".
    if (total < Math.max(5, 2.5 * roomTypical)) continue;
    out.push({
      signal: "quiet_voice",
      summary: `${name} posts rarely (${own.length} messages) but one post got ${top.replies} replies and ${top.laughs} laughs`,
      score: total / Math.sqrt(own.length),
      people: [name],
      window: around(messages, top.i, 3, 14),
      facts: { by: name, their_messages: own.length, replies: top.replies, laughs: top.laughs, date: dayOf(top.m.ts) },
    });
  }
  return best(out, 4);
}

const ADMIN = /\b(change the subject|signal over noise|keep it civil|take it to dms?|calm down|that'?s enough|let'?s move on|move on|play nice|cool it|reminder of the rules|off.?topic)\b/i;

function charged({ messages }: Ctx): Draft[] {
  const out: Draft[] = [];
  const size = 12;
  for (let s = 0; s + size <= messages.length; s += 2) {
    const slice = messages.slice(s, s + size);
    const counts = new Map<string, number>();
    for (const m of slice) counts.set(m.author, (counts.get(m.author) ?? 0) + 1);
    const [a, b] = [...counts.values()].sort((x, y) => y - x);
    // A back-and-forth between two to four people: the top two carry most of it.
    if (counts.size < 2 || counts.size > 5 || a + (b ?? 0) < 8) continue;
    const gaps = slice.slice(1).map((m, k) => minutes(slice[k].ts, m.ts));
    if (median(gaps) > 2) continue;
    let alternations = 0;
    for (let k = 1; k < slice.length; k++) if (slice[k].author !== slice[k - 1].author) alternations++;
    const shouting = slice.filter((m) => {
      const letters = m.text.replace(/[^A-Za-z]/g, "");
      return letters.length >= 5 && letters === letters.toUpperCase();
    }).length;
    const bangs = slice.reduce((n, m) => n + (m.text.match(/[!?]{2,}/g)?.length ?? 0), 0);
    const after = messages.slice(s + size, s + size + 8);
    const admin = [...slice, ...after].some((m) => ADMIN.test(m.text));
    const laughedOff = after.some((m) => LAUGH.test(m.text));
    const score = alternations / size + shouting * 0.5 + bangs * 0.3 + (admin ? 2 : 0);
    if (score < 2) continue;
    const window = messages.slice(Math.max(0, s - 2), Math.min(messages.length, s + size + 10)).map((m) => m.id);
    const mid = slice[Math.floor(size / 2)];
    const people = [...counts.entries()].filter(([, c]) => c >= 2).sort((x, y) => y[1] - x[1]).map(([p]) => p);
    out.push({
      signal: "charged",
      summary: `A fast back-and-forth between ${people.join(", ")} on ${dayOf(mid.ts)}${admin ? ", with someone stepping in" : ""}${laughedOff ? ", ending in laughter" : ""}`,
      score,
      people,
      window,
      facts: { date: dayOf(mid.ts), people: people.length, admin_stepped_in: admin ? "yes" : "no", ended_in_laughter: laughedOff ? "yes" : "no" },
    });
  }
  return distinct(out, 4);
}

/** Best first, dropping any whose window overlaps one already kept. */
function distinct(drafts: Draft[], n: number): Draft[] {
  const kept: Draft[] = [];
  for (const d of drafts.sort((a, b) => b.score - a.score)) {
    if (kept.some((k) => k.window.some((id) => d.window.includes(id)))) continue;
    kept.push(d);
    if (kept.length === n) break;
  }
  return kept;
}

function mediaMoments({ messages }: Ctx): Draft[] {
  const withMedia = messages.map((m, i) => i).filter((i) => messages[i].media.length > 0);
  const typical = median(withMedia.map((i) => reaction(messages, i).replies)) || 1;
  const out = withMedia
    .map((i): Draft => {
      const m = messages[i];
      const r = reaction(messages, i);
      const kind = m.media.find((x) => x.type !== "link")?.type ?? "link";
      return {
        signal: "media",
        summary: `${m.author} posted a ${kind}${m.text ? ` ("${m.text.slice(0, 60)}")` : ""}: ${r.replies} messages followed in ten minutes, ${r.laughs} of them laughing`,
        score: (r.replies + r.laughs) / typical,
        people: [m.author],
        window: around(messages, i, 2, 14),
        facts: { by: m.author, kind, date: dayOf(m.ts), messages_after: r.replies, laughs: r.laughs },
      };
    })
    .filter((d) => d.score >= 2.5);
  return distinct(out, 4);
}

function callbacks({ messages }: Ctx): Draft[] {
  const copies = new Map<string, number>();
  for (const m of messages) copies.set(m.text.toLowerCase(), (copies.get(m.text.toLowerCase()) ?? 0) + 1);
  const freq = new Map<string, number[]>();
  messages.forEach((m, i) => {
    if ((copies.get(m.text.toLowerCase()) ?? 0) >= 3) return; // repeated lines aren't a callback
    for (const w of new Set(contentWords(m.text))) {
      if (w.length < 5) continue;
      freq.set(w, [...(freq.get(w) ?? []), i]);
    }
  });
  const out: Draft[] = [];
  for (const [word, idx] of freq) {
    if (idx.length < 3 || idx.length > 12) continue;
    const firstT = new Date(messages[idx[0]].ts).getTime();
    // A topic two or more people talked about within a few days, then silence, then it comes back.
    const early = idx.filter((i) => new Date(messages[i].ts).getTime() - firstT <= 3 * DAY);
    const late = idx.filter((i) => new Date(messages[i].ts).getTime() - firstT >= 7 * DAY);
    if (early.length < 2 || new Set(early.map((i) => messages[i].author)).size < 2 || !late.length) continue;
    if (early.length + late.length !== idx.length) continue;
    const gapDays = Math.round((new Date(messages[late[0]].ts).getTime() - firstT) / DAY);
    out.push({
      signal: "callback",
      summary: `"${word}" came up ${early.length} times, then came back ${gapDays} days later`,
      score: Math.log(1 + gapDays) + early.length * 0.5 + late.length * 0.5 + new Set(idx.map((i) => messages[i].author)).size * 0.5,
      people: [...new Set(idx.map((i) => messages[i].author))],
      window: [...around(messages, early[0], 2, 6), ...around(messages, late[0], 2, 6)],
      facts: { word, first: dayOf(messages[idx[0]].ts), returned: dayOf(messages[late[0]].ts), gap_days: gapDays },
    });
  }
  return best(out, 4);
}

function rituals({ messages }: Ctx): Draft[] {
  const openers = new Map<string, number[]>();
  messages.forEach((m, i) => {
    const t = tokens(m.text).slice(0, 3);
    if (t.length < 2) return;
    const key = /^poll:/i.test(m.text) ? "poll" : t.join(" ");
    if (key !== "poll" && t.every((w) => STOPWORDS.has(w))) return;
    openers.set(key, [...(openers.get(key) ?? []), i]);
  });
  const out: Draft[] = [];
  for (const [opener, idx] of openers) {
    const weeks = new Set(idx.map((i) => Math.floor(new Date(messages[i].ts).getTime() / (7 * DAY))));
    if (idx.length < 4 || weeks.size < 3) continue;
    const days = new Map<string, number>();
    const authors = new Map<string, number>();
    for (const i of idx) {
      const d = WEEKDAYS[new Date(messages[i].ts).getUTCDay()];
      days.set(d, (days.get(d) ?? 0) + 1);
      authors.set(messages[i].author, (authors.get(messages[i].author) ?? 0) + 1);
    }
    const [day, onDay] = [...days.entries()].sort((a, b) => b[1] - a[1])[0];
    const [owner, owned] = [...authors.entries()].sort((a, b) => b[1] - a[1])[0];
    // A ritual has a keeper or a day: one person runs it, or it lands on the same weekday.
    const sameDay = onDay / idx.length >= 0.6;
    if (!sameDay && owned / idx.length < 0.7 && opener !== "poll") continue;
    out.push({
      signal: "ritual",
      summary: `"${opener}" opened ${idx.length} messages across ${weeks.size} weeks${sameDay ? `, mostly on ${day}s` : ""}${owned / idx.length >= 0.7 ? `, nearly always from ${owner}` : ""}`,
      score: weeks.size + (onDay / idx.length) * 3 + (owned / idx.length) * 2,
      people: [...authors.keys()],
      window: [...around(messages, idx[0], 1, 4), ...around(messages, idx[idx.length - 1], 1, 4)],
      facts: { opener, times: idx.length, weeks: weeks.size, weekday: day, keeper: owner },
    });
  }
  return best(out, 3);
}

/** Night owls: a habit the stats can see, with a few of their late messages for colour. */
function habits({ messages, stats }: Ctx): Draft[] {
  const out: Draft[] = [];
  for (const p of stats.people) {
    if (p.night_posts < 5 || p.night_posts / p.messages < 0.1) continue;
    const late = messages.map((m, i) => [m, i] as const).filter(([m]) => m.author === p.name && hourOf(m.ts) < 5);
    const picks = [late[0], late[Math.floor(late.length / 2)], late[late.length - 1]].filter(Boolean);
    out.push({
      signal: "habit",
      summary: `${p.name} posted ${p.night_posts} times between midnight and 5am`,
      score: p.night_posts / 3,
      people: [p.name],
      window: [...new Set(picks.flatMap(([, i]) => around(messages, i, 1, 3)))],
      facts: { who: p.name, night_posts: p.night_posts, share_of_their_posts: `${Math.round((p.night_posts / p.messages) * 100)}%` },
    });
  }
  return best(out, 2);
}

function vanishings({ messages, stats }: Ctx): Draft[] {
  const out: Draft[] = [];
  for (const p of stats.people) {
    if (p.longest_silence_days < 21 || p.messages < 10) continue;
    const own = messages.map((m, i) => [m, i] as const).filter(([m]) => m.author === p.name);
    let gapAt = -1;
    for (let k = 4; k < own.length; k++) {
      const to = k + 1 < own.length ? new Date(own[k + 1][0].ts).getTime() : Number.POSITIVE_INFINITY;
      if ((to - new Date(own[k][0].ts).getTime()) / DAY >= p.longest_silence_days) {
        gapAt = k;
        break;
      }
    }
    if (gapAt < 0) continue;
    const back = own[gapAt + 1];
    out.push({
      signal: "vanishing",
      summary: `${p.name} went quiet for ${p.longest_silence_days} days${back ? " and then came back" : ""}`,
      score: p.longest_silence_days / 7,
      people: [p.name],
      window: [...around(messages, own[gapAt][1], 3, 3), ...(back ? around(messages, back[1], 2, 6) : [])],
      facts: { who: p.name, days: p.longest_silence_days, came_back: back ? "yes" : "no" },
    });
  }
  return best(out, 3);
}

function milestones({ messages }: Ctx): Draft[] {
  const out: Draft[] = [];
  let last = -100;
  messages.forEach((m, i) => {
    if (!WELCOME.test(m.text) || i - last < 15) return;
    const pile = messages.slice(i, i + 20).filter((n) => WELCOME.test(n.text) || /🎉|🥳|🎂|❤️|🙌|👏/.test(n.text)).length;
    if (pile < 3) return;
    last = i;
    const window = around(messages, i, 6, 16);
    out.push({
      signal: "milestone",
      summary: `${pile} people piled in with congratulations or a welcome on ${dayOf(m.ts)}`,
      score: pile,
      people: authorsOf(messages, window),
      window,
      facts: { date: dayOf(m.ts), first_in: m.author, messages: pile },
    });
  });
  return best(out, 4);
}

/** Message text for the windows, trimmed to fit one model call. Returns the candidates that fit and their messages. */
export function packCandidates(chat: Chat, candidates: Candidate[], maxChars = 200_000): { candidates: Candidate[]; messages: Message[] } {
  const byId = new Map(chat.messages.map((m) => [m.id, m]));
  // Round-robin across signal types, best first, so the set stays varied.
  const groups = new Map<SignalType, Candidate[]>();
  for (const c of [...candidates].sort((a, b) => b.score - a.score)) groups.set(c.signal, [...(groups.get(c.signal) ?? []), c]);
  const order: Candidate[] = [];
  for (let round = 0; order.length < candidates.length; round++) {
    for (const g of groups.values()) if (g[round]) order.push(g[round]);
  }
  const used = new Set<string>();
  const kept: Candidate[] = [];
  let chars = 0;
  for (const c of order) {
    const fresh = c.window.filter((id) => !used.has(id));
    const cost = fresh.reduce((n, id) => n + Math.min(300, byId.get(id)?.text.length ?? 0) + 40, 0) + c.summary.length + 120;
    if (chars + cost > maxChars) continue;
    chars += cost;
    fresh.forEach((id) => used.add(id));
    kept.push(c);
  }
  return { candidates: kept, messages: chat.messages.filter((m) => used.has(m.id)) };
}
