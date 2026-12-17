import type { Chat, Message, Period, PersonStats, Stats } from "./types.ts";
import { EMOJI, LAUGH, WELCOME, WEEKDAYS, dayOf, domainOf, hourOf, median, minutes, topCounts } from "./text.ts";

const DAY = 86_400_000;

/**
 * For each message, the index of the message it most likely answers, or -1.
 * Slack threads say so. Otherwise it's the nearest earlier message by someone else, if it came within 3 minutes.
 */
export function replyTargets(messages: Message[]): number[] {
  const index = new Map(messages.map((m, i) => [m.id, i]));
  return messages.map((m, i) => {
    if (m.replyTo && index.has(m.replyTo)) return index.get(m.replyTo) as number;
    for (let j = i - 1; j >= 0; j--) {
      if (minutes(messages[j].ts, m.ts) > 3) return -1;
      if (messages[j].author !== m.author) return j;
    }
    return -1;
  });
}

/** For each message, how much laughter it got: laughing messages from others in the next 5, plus laughing reactions. */
export function laughterCounts(messages: Message[]): number[] {
  const counts = messages.map((m) =>
    (m.reactions ?? []).filter((r) => /😂|🤣|😆/.test(r.emoji)).reduce((n, r) => n + r.count, 0),
  );
  messages.forEach((m, i) => {
    if (!LAUGH.test(m.text)) return;
    // Credit the nearest earlier message by someone else, within the last 5 messages, that isn't itself laughing.
    for (let j = i - 1; j >= Math.max(0, i - 5); j--) {
      const t = messages[j];
      if (t.author === m.author) continue;
      if (LAUGH.test(t.text) && !t.text.replace(LAUGH, "").trim()) continue;
      counts[j]++;
      return;
    }
  });
  return counts;
}

export function computeStats(chat: Chat, period: Period): Stats {
  const messages = chat.messages.filter((m) => !m.deleted);
  const total = messages.length;
  const byDay = new Map<string, number>();
  const byHour = new Map<number, number>();
  const byWeekday = new Map<string, number>(WEEKDAYS.map((d) => [d, 0]));
  const domains = new Map<string, number>();
  const emoji = new Map<string, number>();
  let media = 0;
  let links = 0;

  for (const m of messages) {
    byDay.set(dayOf(m.ts), (byDay.get(dayOf(m.ts)) ?? 0) + 1);
    byHour.set(hourOf(m.ts), (byHour.get(hourOf(m.ts)) ?? 0) + 1);
    const wd = WEEKDAYS[new Date(m.ts).getUTCDay()];
    byWeekday.set(wd, (byWeekday.get(wd) ?? 0) + 1);
    if (m.media.some((x) => x.type !== "link")) media++;
    for (const x of m.media) {
      if (x.type !== "link" || !x.name) continue;
      links++;
      const d = domainOf(x.name);
      if (d) domains.set(d, (domains.get(d) ?? 0) + 1);
    }
    for (const e of m.text.match(EMOJI) ?? []) emoji.set(e, (emoji.get(e) ?? 0) + 1);
    for (const r of m.reactions ?? []) if (!r.emoji.startsWith(":")) emoji.set(r.emoji, (emoji.get(r.emoji) ?? 0) + r.count);
  }

  const [busiestDay] = topCounts(byDay, 1);
  const [busiestHour] = [...byHour.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]);
  const weekdays = topCounts(byWeekday, 7);

  return {
    period,
    total_messages: total,
    active_people: new Set(messages.map((m) => m.author)).size,
    messages_per_day: Math.round((total / period.days) * 10) / 10,
    busiest_day: { date: busiestDay[0], count: busiestDay[1] },
    busiest_hour: { hour: busiestHour[0], count: busiestHour[1] },
    busiest_weekday: weekdays[0][0],
    quietest_weekday: weekdays[weekdays.length - 1][0],
    media_count: media,
    link_count: links,
    top_domains: topCounts(domains, 5).map(([domain, count]) => ({ domain, count })),
    top_emoji: topCounts(emoji, 5).map(([e, count]) => ({ emoji: e, count })),
    joins: chat.system.filter((s) => s.kind === "join").length,
    leaves: chat.system.filter((s) => s.kind === "leave").length,
    removals: chat.system.filter((s) => s.kind === "removed").length,
    admin_deletions: chat.system.filter((s) => s.kind === "admin_deleted").length,
    people: personStats(messages, period),
  };
}

function personStats(messages: Message[], period: Period): PersonStats[] {
  const replies = replyTargets(messages);
  const laughs = laughterCounts(messages);
  const people = new Map<string, Message[]>();
  messages.forEach((m) => people.set(m.author, [...(people.get(m.author) ?? []), m]));
  const index = new Map(messages.map((m, i) => [m.id, i]));
  const end = new Date(`${period.end}T23:59:59Z`).getTime();

  const out: PersonStats[] = [];
  for (const [name, own] of people) {
    const idx = own.map((m) => index.get(m.id) as number);
    const hours = Array.from({ length: 24 }, () => 0);
    for (const m of own) hours[hourOf(m.ts)]++;

    let silence = 0;
    for (let k = 0; k < own.length; k++) {
      if (k < 4) continue; // only after a run of activity (5 messages or more)
      const from = new Date(own[k].ts).getTime();
      const to = k + 1 < own.length ? new Date(own[k + 1].ts).getTime() : end;
      silence = Math.max(silence, Math.floor((to - from) / DAY));
    }

    let welcomes = 0;
    let started = 0;
    for (const i of idx) {
      const m = messages[i];
      if (WELCOME.test(m.text)) {
        const earlier = messages.slice(Math.max(0, i - 15), i).some((p) => WELCOME.test(p.text) && minutes(p.ts, m.ts) < 30);
        if (!earlier) welcomes++;
      }
      if (i === 0 || minutes(messages[i - 1].ts, m.ts) >= 120) started++;
    }

    out.push({
      name,
      messages: own.length,
      share: Math.round((own.length / messages.length) * 100),
      replies_received: replies.filter((t, i) => t >= 0 && messages[t].author === name && messages[i].author !== name).length,
      laughter_received: idx.reduce((n, i) => n + laughs[i], 0),
      media: own.filter((m) => m.media.some((x) => x.type !== "link")).length,
      links: own.reduce((n, m) => n + m.media.filter((x) => x.type === "link").length, 0),
      median_length: Math.round(median(own.filter((m) => m.text).map((m) => m.text.length))),
      hours,
      night_posts: hours.slice(0, 5).reduce((a, b) => a + b, 0),
      longest_silence_days: silence,
      welcomes,
      threads_started: started,
    });
  }
  return out.sort((a, b) => b.messages - a.messages || (a.name < b.name ? -1 : 1));
}

/** Every number the stats hold, for checking numbers in model text. */
export function statNumbers(stats: Stats): Set<number> {
  const out = new Set<number>();
  const walk = (v: unknown) => {
    if (typeof v === "number") {
      out.add(v);
      out.add(Math.round(v));
    } else if (typeof v === "string") {
      for (const n of v.match(/\d+(?:\.\d+)?/g) ?? []) out.add(Number(n));
    } else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") Object.values(v).forEach(walk);
  };
  walk(stats);
  // Hours as people write them: 23 is 11pm.
  for (let h = 0; h < 24; h++) if (out.has(h)) out.add(h % 12 || 12);
  return out;
}
