import { isNoGo } from "../gate.js";
import { parseWhatsApp, type ChatMessage, type ParsedChat } from "../parse.js";
import { computeStats, type PersonStats, type Stats } from "../stats.js";
import type {
  CardMood,
  ChilliLevel,
  EmojiStat,
  IndividualToast,
  StoryBeat,
  WrappedInput,
  WrappedStoryInput,
} from "./types.js";

export interface ChatToWrappedOptions {
  chatName?: string;
  chilli?: ChilliLevel;
  roomContext?: string;
}

const EMOJI_REGEX = /\p{Extended_Pictographic}/gu;

/** Reduce speaker names to first names only before leaving the ingest boundary. */
function firstName(speaker: string): string {
  const trimmed = speaker.trim();
  const space = trimmed.indexOf(" ");
  return space === -1 ? trimmed : trimmed.slice(0, space);
}

function computeHourlyCounts(chat: ParsedChat): number[] {
  const hours = new Array<number>(24).fill(0);
  for (const m of chat.messages) {
    if (m.hour >= 0 && m.hour < 24) {
      hours[m.hour] = (hours[m.hour] ?? 0) + 1;
    }
  }
  return hours;
}

function computeBusiestDay(chat: ParsedChat): string | undefined {
  const counts = new Map<string, number>();
  for (const m of chat.messages) {
    counts.set(m.date, (counts.get(m.date) ?? 0) + 1);
  }
  let bestDay: string | undefined;
  let bestCount = 0;
  for (const [day, count] of counts) {
    if (count > bestCount) {
      bestCount = count;
      bestDay = day;
    }
  }
  return bestDay;
}

function computeTopEmoji(chat: ParsedChat): EmojiStat[] {
  const counts = new Map<string, number>();
  for (const m of chat.messages) {
    if (m.media) continue;
    const matches = m.text.match(EMOJI_REGEX);
    if (!matches) continue;
    for (const emoji of matches) {
      counts.set(emoji, (counts.get(emoji) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([emoji, count]) => ({ emoji, count }));
}

function buildDateRange(chat: ParsedChat): string {
  const first = chat.messages[0]?.date;
  const last = chat.messages[chat.messages.length - 1]?.date;
  if (!first) return "Your chat";
  if (!last || first === last) return first;
  return `${first} – ${last}`;
}

function extractStories(chat: ParsedChat, stats: Stats): WrappedStoryInput[] {
  const safeTextMessages = chat.messages.filter(
    (m) => !m.media && m.text.trim().length > 0 && !isNoGo(m.text),
  );

  const beats: readonly StoryBeat[] = ["big_picture", "moments", "people"];
  const moods: readonly CardMood[] = ["electric", "playful", "warm"];
  const emojis = ["💬", "⚡", "✨"];
  const stories: WrappedStoryInput[] = [];

  if (safeTextMessages.length > 0) {
    const bucketCount = Math.min(3, Math.max(1, Math.floor(safeTextMessages.length / 3)));
    const bucketSize = Math.ceil(safeTextMessages.length / bucketCount);

    for (let i = 0; i < bucketCount; i++) {
      const slice = safeTextMessages.slice(i * bucketSize, (i + 1) * bucketSize);
      if (slice.length === 0) continue;

      const quote: ChatMessage =
        [...slice]
          .filter((m) => m.text.length >= 15 && m.text.length <= 160)
          .sort((a, b) => b.text.length - a.text.length)[0] ?? slice[0]!;

      const speaker = firstName(quote.speaker);
      const snippet = slice
        .slice(0, 4)
        .map((m) => `${firstName(m.speaker)}: ${m.text.replace(/\s+/g, " ").trim()}`)
        .join(" ")
        .slice(0, 360);

      stories.push({
        id: `chat-story-${i + 1}`,
        beat: beats[i % beats.length]!,
        signal: i === 0 ? "ritual" : i === 1 ? "spike" : "habit",
        headlineStat: `${slice.length} messages on ${quote.date}`,
        story: snippet,
        people: [{ name: speaker }],
        quotes: [quote.text.slice(0, 160)],
        pun: null,
        emoji: emojis[i % emojis.length],
        mood: moods[i % moods.length],
      });
    }
  }

  // Always guarantee at least 1 story even for media-heavy or tightly gated chats.
  if (stories.length === 0) {
    const top = [...stats.perPerson].sort((a, b) => b.posts - a.posts)[0];
    stories.push({
      id: "chat-story-overview",
      beat: "big_picture",
      signal: "ritual",
      headlineStat: `${stats.total} messages`,
      story: top
        ? `${firstName(top.name)} led the room with ${top.posts} messages across ${stats.people} people.`
        : `${stats.total} messages traded across ${stats.people} people.`,
      people: top ? [{ name: firstName(top.name) }] : undefined,
      pun: null,
      emoji: "💬",
      mood: "playful",
    });
  }

  return stories;
}

function buildToasts(stats: Stats): WrappedInput["toasts"] {
  const sortedBy = (key: keyof PersonStats) =>
    [...stats.perPerson].sort((a, b) => (b[key] as number) - (a[key] as number))[0];

  const individual: IndividualToast[] = [];
  const used = new Set<string>();

  const candidates: Array<{
    person: PersonStats | undefined;
    archetype: string;
    check: (p: PersonStats) => boolean;
    toast: (name: string, p: PersonStats) => string;
  }> = [
    {
      person: sortedBy("night"),
      archetype: "The Night Owl",
      check: (p) => p.night >= 2,
      toast: (name, p) => `${name}, ${p.night} messages after midnight — get some sleep.`,
    },
    {
      person: sortedBy("laughsReceived"),
      archetype: "The Joker",
      check: (p) => p.laughsReceived >= 1,
      toast: (name, p) => `${name} pulled ${p.laughsReceived} laughs — keep them coming.`,
    },
    {
      person: sortedBy("media"),
      archetype: "The Curator",
      check: (p) => p.media >= 1,
      toast: (name, p) => `${name}, our resident librarian with ${p.media} clips and pics.`,
    },
    {
      person: sortedBy("posts"),
      archetype: "The Megaphone",
      check: (p) => p.posts >= 1,
      toast: (name, p) => `${name} kept the lights on with ${p.posts} messages.`,
    },
  ];

  for (const c of candidates) {
    if (!c.person || !c.check(c.person)) continue;
    const name = firstName(c.person.name);
    if (used.has(name)) continue;
    used.add(name);
    individual.push({
      name,
      archetype: c.archetype,
      toast: c.toast(name, c.person),
    });
  }

  if (individual.length === 0) return undefined;

  return {
    individual,
    group: `Here is to another ${stats.total} messages with this lot.`,
  };
}

/**
 * Bridge the Worker's WhatsApp ingest (`parseWhatsApp` + `computeStats` + `isNoGo`)
 * into the Card 615 `WrappedInput` contract. Raw chat never leaves this function.
 */
export function chatToWrappedInput(rawText: string, options: ChatToWrappedOptions = {}): WrappedInput {
  const chat = parseWhatsApp(rawText);
  const stats = computeStats(chat);
  const chatTitle = options.chatName?.trim().slice(0, 80) || chat.chatName || "Your chat";
  const topEmoji = computeTopEmoji(chat);

  const topTalkers = [...stats.perPerson]
    .sort((a, b) => b.posts - a.posts)
    .slice(0, 8)
    .map((p) => ({ name: firstName(p.name), count: p.posts }));

  return {
    meta: {
      chatTitle,
      dateRange: buildDateRange(chat),
      chilli: options.chilli ?? 1,
      ...(options.roomContext ? { roomContext: options.roomContext } : {}),
      titlePun: null,
    },
    stats: {
      totalMessages: stats.total,
      memberCount: stats.people,
      busiestDay: computeBusiestDay(chat),
      topTalkers,
      hourlyCounts: computeHourlyCounts(chat),
      ...(topEmoji.length > 0 ? { topEmoji } : {}),
    },
    stories: extractStories(chat, stats),
    toasts: buildToasts(stats),
  };
}
