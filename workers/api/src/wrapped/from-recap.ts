import type { Stats, StoredRecap } from "../recap/types.js";
import { assembleDeck } from "./pipeline.js";
import type {
  EmojiStat,
  IndividualToast,
  PunObject,
  TalkerStat,
  VerseStanza,
  WrappedDeck,
  WrappedInput,
  WrappedMeta,
  WrappedStats,
  WrappedStoryInput,
  WrappedToasts,
  WrappedVerse,
} from "./types.js";

const MAX_STORIES = 12;
const MAX_TOP_TALKERS = 8;
const MAX_TOP_EMOJI = 3;

function buildStats(stats: Stats): WrappedStats {
  const out: WrappedStats = {
    totalMessages: Math.max(0, Math.trunc(stats.total_messages)),
    memberCount: Math.max(0, Math.trunc(stats.active_people)),
  };

  const busiestDay = stats.busiest_day?.date?.trim();
  if (busiestDay) {
    out.busiestDay = busiestDay;
  }

  const topTalkers: TalkerStat[] = [...stats.people]
    .filter((p) => p.name.trim().length > 0)
    .sort((a, b) => b.messages - a.messages)
    .slice(0, MAX_TOP_TALKERS)
    .map((p) => ({
      name: p.name.trim(),
      count: Math.max(0, Math.trunc(p.messages)),
    }));
  if (topTalkers.length > 0) {
    out.topTalkers = topTalkers;
  }

  const hourlyCounts = new Array<number>(24).fill(0);
  for (const person of stats.people) {
    for (let h = 0; h < 24; h++) {
      const value = person.hours?.[h] ?? 0;
      if (Number.isFinite(value) && value > 0) {
        hourlyCounts[h] += Math.trunc(value);
      }
    }
  }
  if (hourlyCounts.some((count) => count > 0)) {
    out.hourlyCounts = hourlyCounts;
  }

  const topEmoji: EmojiStat[] = [...stats.top_emoji]
    .filter((e) => e.emoji.trim().length > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, MAX_TOP_EMOJI)
    .map((e) => ({
      emoji: e.emoji.trim(),
      count: Math.max(0, Math.trunc(e.count)),
    }));
  if (topEmoji.length > 0) {
    out.topEmoji = topEmoji;
  }

  return out;
}

function buildStories(
  recap: StoredRecap,
  chatTitle: string,
  dateRange: string,
): WrappedStoryInput[] {
  const stories: WrappedStoryInput[] = recap.cards.slice(0, MAX_STORIES).map((card, i) => {
    const id = card.story_id?.trim() || `recap-card-${i + 1}`;
    const headlineStat = [card.big, card.label]
      .map((part) => part.trim())
      .filter(Boolean)
      .join(" ")
      .trim();
    const storyText =
      [card.title, card.body]
        .map((part) => part.trim())
        .filter(Boolean)
        .join(" — ")
        .trim() ||
      card.label.trim() ||
      "Highlight";
    const people = card.people
      .map((name) => name.trim())
      .filter(Boolean)
      .map((name) => ({ name }));
    const punText = card.pun.trim();

    const story: WrappedStoryInput = {
      id,
      beat: card.beat,
      story: storyText,
      pun: punText ? { text: punText } : null,
      skipPun: !punText,
    };
    if (headlineStat) {
      story.headlineStat = headlineStat;
    }
    if (people.length > 0) {
      story.people = people;
    }
    return story;
  });

  if (stories.length === 0) {
    stories.push({
      id: "recap-card-1",
      beat: "big_picture",
      story: `${chatTitle} — ${dateRange}`,
      pun: null,
      skipPun: true,
    });
  }

  return stories;
}

function buildToasts(recap: StoredRecap, chatTitle: string): WrappedToasts | undefined {
  if (!recap.toasts || recap.toasts.length === 0) {
    return undefined;
  }

  const individual: IndividualToast[] = [];
  let group: string | undefined;

  for (const toast of recap.toasts) {
    const text = toast.text.trim();
    if (!text) continue;

    const person = toast.person?.trim();
    if (person) {
      const archetype = toast.archetype?.trim();
      const entry: IndividualToast = {
        name: person,
        toast: text,
      };
      if (archetype) {
        entry.archetype = archetype;
      }
      individual.push(entry);
    } else if (group === undefined) {
      group = text;
    }
  }

  if (individual.length === 0 && group === undefined) {
    return undefined;
  }

  return {
    individual,
    group: group ?? `Here's to ${chatTitle}.`,
  };
}

function buildVerse(recap: StoredRecap): WrappedVerse | undefined {
  const rawVerses = recap.poem?.verses;
  if (!rawVerses || rawVerses.length === 0) {
    return undefined;
  }

  const stanzas: VerseStanza[] = rawVerses
    .map((verse) => ({
      lines: verse
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean),
    }))
    .filter((stanza) => stanza.lines.length > 0);

  if (stanzas.length === 0) {
    return undefined;
  }

  const title = recap.poem.title?.trim();
  const out: WrappedVerse = { stanzas };
  if (title) {
    out.title = title;
  }
  return out;
}

export function recapToWrappedInput(recap: StoredRecap, stats?: Stats): WrappedInput {
  const trimmedTitle = recap.title?.trim() ?? "";
  const chatTitle = recap.group_name?.trim() || trimmedTitle || "Your chat";

  const start = recap.period?.start?.trim();
  const end = recap.period?.end?.trim();
  const periodLabel = recap.period?.label?.trim();
  const dateRange =
    start && end ? `${start} – ${end}` : periodLabel || start || end || "Your chat";

  const titlePun: PunObject | null =
    trimmedTitle.length > 0 && trimmedTitle !== chatTitle ? { text: trimmedTitle } : null;

  const meta: WrappedMeta = {
    chatTitle,
    dateRange,
    titlePun,
  };
  if (periodLabel) {
    meta.windowNote = periodLabel;
  }

  const input: WrappedInput = {
    meta,
    stories: buildStories(recap, chatTitle, dateRange),
  };

  const resolvedStats = stats ?? recap.diagnostics?.stats;
  if (resolvedStats) {
    input.stats = buildStats(resolvedStats);
  }

  const toasts = buildToasts(recap, chatTitle);
  if (toasts) {
    input.toasts = toasts;
  }

  const verse = buildVerse(recap);
  if (verse) {
    input.verse = verse;
  }

  return input;
}

export function recapToWrappedDeck(
  id: string,
  recap: StoredRecap,
  stats?: Stats,
  createdAt: string = new Date().toISOString(),
): WrappedDeck {
  const input = recapToWrappedInput(recap, stats);
  const storyPuns = new Map<number, PunObject | null>();
  for (let i = 0; i < input.stories.length; i++) {
    storyPuns.set(i, input.stories[i].pun ?? null);
  }

  return assembleDeck({
    id,
    createdAt,
    input,
    titlePun: input.meta.titlePun ?? null,
    storyPuns,
  });
}
