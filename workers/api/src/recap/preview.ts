import { isNoGo } from "../gate.ts";
import type { RoomProfile, Stats, Story } from "./types.ts";

/**
 * What the progress screen can show before the recap is done. Both parts are the engine's own early output,
 * shown as they land: the numbers (code, within a moment of upload) and the one-line read of the group
 * (the room profile, about half a minute in). Neither goes through the final safety check.
 */
export type Preview = {
  numbers?: {
    messages: number;
    people: number;
    perDay: number;
    /** ISO date and its message count. */
    busiestDay: { date: string; count: number };
    /** 0 to 23. */
    busiestHour: number;
    busiestWeekday: string;
    topTalkers: { name: string; messages: number }[];
    topEmoji?: string;
  };
  vibe?: { line: string; relationship: string };
  /** The stories it has found so far, in the engine's words, before they are written up. */
  stories?: { text: string; quote?: string; people: string[] }[];
};

export function numbersPreview(stats: Stats, removed: string[] = []): NonNullable<Preview["numbers"]> {
  return {
    messages: stats.total_messages,
    people: stats.active_people,
    perDay: Math.round(stats.messages_per_day),
    busiestDay: stats.busiest_day,
    busiestHour: stats.busiest_hour.hour,
    busiestWeekday: stats.busiest_weekday,
    topTalkers: stats.people
      .filter((p) => !removed.includes(p.name))
      .sort((a, b) => b.messages - a.messages)
      .slice(0, 3)
      .map((p) => ({ name: p.name, messages: p.messages })),
    topEmoji: stats.top_emoji[0]?.emoji,
  };
}

export function vibePreview(profile: RoomProfile): NonNullable<Preview["vibe"]> {
  return { line: profile.one_liner.trim().slice(0, 240), relationship: profile.relationship.trim().slice(0, 80) };
}

const firstSentence = (text: string) => {
  const t = text.replace(/\s+/g, " ").trim();
  const end = t.search(/[.!?](\s|$)/);
  const sentence = end > 20 ? t.slice(0, end + 1) : t;
  return sentence.length > 140 ? `${sentence.slice(0, 137).trimEnd()}...` : sentence;
};

/** A few of the stories the engine kept: a line each and, where there is one, a real quote. */
export function storiesPreview(stories: Story[]): NonNullable<Preview["stories"]> {
  return stories
    .filter((s) => s.beat !== "big_picture")
    .map((s) => ({
      text: firstSentence(s.story),
      quote: s.quotes.find((q) => q.trim().length >= 8 && q.length <= 110)?.trim(),
      people: s.people.map((p) => p.name).slice(0, 3),
    }))
    .filter((s) => s.text && !isNoGo(`${s.text} ${s.quote ?? ""}`))
    .slice(0, 4);
}
