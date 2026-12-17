import type { PunClient, PunResponse } from "./pun-client.js";
import { DEFAULT_RECAP_TTL_SECONDS, type RecapStore } from "./store.js";
import {
  STORY_BEATS,
  type ChilliLevel,
  type CreateWrappedResult,
  type PunObject,
  type PunStats,
  type StoryBeat,
  type StoryCard,
  type WrappedCard,
  type WrappedDeck,
  type WrappedInput,
} from "./types.js";

export const DEFAULT_TTL_SECONDS = DEFAULT_RECAP_TTL_SECONDS;

export interface CreateWrappedDeps {
  punClient: PunClient;
  store: RecapStore;
  baseUrl: string;
  ttlSeconds?: number;
  generateId?: () => string;
  now?: () => Date;
}

const BEAT_ORDER: Readonly<Record<StoryBeat, number>> = {
  big_picture: 0,
  moments: 1,
  people: 2,
  turn: 3,
  look_ahead: 4,
};

export function generateRecapId(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function toPunObject(res: PunResponse): PunObject {
  return {
    text: res.pun,
    meanings: [res.meanings[0], res.meanings[1]],
    why: res.why,
  };
}

function findPeakHour(hourlyCounts: readonly number[]): { peakHour: number; peakCount: number } {
  let peakHour = 0;
  let peakCount = hourlyCounts[0] ?? 0;
  for (let hour = 1; hour < hourlyCounts.length; hour++) {
    if (hourlyCounts[hour] > peakCount) {
      peakCount = hourlyCounts[hour];
      peakHour = hour;
    }
  }
  return { peakHour, peakCount };
}

export function assembleDeck(params: {
  id: string;
  createdAt: string;
  input: WrappedInput;
  titlePun: PunObject | null;
  storyPuns: ReadonlyMap<number, PunObject | null>;
}): WrappedDeck {
  const { id, createdAt, input, titlePun, storyPuns } = params;
  const chilli: ChilliLevel = input.meta.chilli ?? 1;

  const cards: WrappedCard[] = [];

  // 1. Intro card
  const introCard: WrappedCard = {
    type: "intro",
    chatTitle: input.meta.chatTitle,
    dateRange: input.meta.dateRange,
    ...(input.meta.windowNote !== undefined ? { windowNote: input.meta.windowNote } : {}),
    ...(input.stats?.totalMessages !== undefined
      ? { totalMessages: input.stats.totalMessages }
      : {}),
    ...(input.stats?.memberCount !== undefined ? { memberCount: input.stats.memberCount } : {}),
    ...(input.stats?.busiestDay !== undefined ? { busiestDay: input.stats.busiestDay } : {}),
    titlePun,
  };
  cards.push(introCard);

  // 2. Optional stats cards
  if (input.stats?.topTalkers && input.stats.topTalkers.length > 0) {
    cards.push({
      type: "top_talkers",
      talkers: input.stats.topTalkers.map((t) => ({ name: t.name, count: t.count })),
    });
  }

  if (input.stats?.hourlyCounts && input.stats.hourlyCounts.length === 24) {
    const { peakHour, peakCount } = findPeakHour(input.stats.hourlyCounts);
    cards.push({
      type: "busiest_hour",
      hourlyCounts: [...input.stats.hourlyCounts],
      peakHour,
      peakCount,
    });
  }

  if (input.stats?.topEmoji && input.stats.topEmoji.length > 0) {
    cards.push({
      type: "emoji_podium",
      topEmoji: input.stats.topEmoji.map((e) => ({ emoji: e.emoji, count: e.count })),
    });
  }

  // 3. Story cards ordered by the 5-beat arc, preserving relative order within each beat
  const indexedStories = input.stories.map((story, index) => ({ story, index }));
  indexedStories.sort((a, b) => {
    const beatDiff = BEAT_ORDER[a.story.beat] - BEAT_ORDER[b.story.beat];
    return beatDiff !== 0 ? beatDiff : a.index - b.index;
  });

  for (const { story, index } of indexedStories) {
    const resolvedPun = storyPuns.has(index) ? (storyPuns.get(index) ?? null) : (story.pun ?? null);
    const storyCard: StoryCard = {
      type: "story",
      id: story.id,
      beat: story.beat,
      story: story.story,
      pun: resolvedPun,
      ...(story.signal !== undefined ? { signal: story.signal } : {}),
      ...(story.headlineStat !== undefined ? { headlineStat: story.headlineStat } : {}),
      ...(story.people !== undefined
        ? { people: story.people.map((p) => ({ ...p })) }
        : {}),
      ...(story.quotes !== undefined ? { quotes: [...story.quotes] } : {}),
      ...(story.emoji !== undefined ? { emoji: story.emoji } : {}),
      ...(story.mood !== undefined ? { mood: story.mood } : {}),
    };
    cards.push(storyCard);
  }

  // 4. Optional toasts card
  if (input.toasts) {
    cards.push({
      type: "toasts",
      individual: input.toasts.individual.map((t) => ({ ...t })),
      group: input.toasts.group,
    });
  }

  // 5. Optional verse card
  if (input.verse) {
    cards.push({
      type: "verse",
      ...(input.verse.title !== undefined ? { title: input.verse.title } : {}),
      stanzas: input.verse.stanzas.map((s) => ({ lines: [...s.lines] })),
    });
  }

  return {
    id,
    createdAt,
    meta: {
      ...input.meta,
      chilli,
      titlePun,
    },
    cards,
  };
}

interface PunJob {
  target: "title" | number;
  text: string;
}

export async function createWrapped(
  input: WrappedInput,
  deps: CreateWrappedDeps,
): Promise<CreateWrappedResult> {
  const id = (deps.generateId ?? generateRecapId)();
  const createdAt = (deps.now ?? (() => new Date()))().toISOString();
  const chilli: ChilliLevel = input.meta.chilli ?? 1;
  const context = input.meta.roomContext;
  const ttlSeconds = deps.ttlSeconds ?? DEFAULT_TTL_SECONDS;

  const punStats: PunStats = {
    requested: 0,
    succeeded: 0,
    fallback: 0,
    prefilled: 0,
  };

  let resolvedTitlePun: PunObject | null = null;
  const storyPuns = new Map<number, PunObject | null>();
  const jobs: PunJob[] = [];

  if (input.meta.titlePun) {
    resolvedTitlePun = { ...input.meta.titlePun };
    punStats.prefilled++;
  } else {
    const titlePrompt = input.meta.windowNote
      ? `${input.meta.chatTitle} (${input.meta.dateRange} — ${input.meta.windowNote})`
      : `${input.meta.chatTitle} (${input.meta.dateRange})`;
    jobs.push({ target: "title", text: titlePrompt });
  }

  for (let i = 0; i < input.stories.length; i++) {
    const story = input.stories[i];
    if (story.pun) {
      storyPuns.set(i, { ...story.pun });
      punStats.prefilled++;
    } else if (story.skipPun === true) {
      storyPuns.set(i, null);
    } else {
      const promptText = story.headlineStat
        ? `${story.headlineStat}. ${story.story}`
        : story.story;
      jobs.push({ target: i, text: promptText });
    }
  }

  punStats.requested = jobs.length;

  if (jobs.length > 0) {
    const results = await Promise.allSettled(
      jobs.map((job) =>
        deps.punClient.generatePun({
          text: job.text,
          chilli,
          ...(context !== undefined ? { context } : {}),
        }),
      ),
    );

    for (let i = 0; i < results.length; i++) {
      const job = jobs[i];
      const result = results[i];
      if (result.status === "fulfilled") {
        const punObj = toPunObject(result.value);
        if (job.target === "title") {
          resolvedTitlePun = punObj;
        } else {
          storyPuns.set(job.target, punObj);
        }
        punStats.succeeded++;
      } else {
        if (job.target === "title") {
          resolvedTitlePun = null;
        } else {
          storyPuns.set(job.target, null);
        }
        punStats.fallback++;
      }
    }
  }

  const deck = assembleDeck({
    id,
    createdAt,
    input,
    titlePun: resolvedTitlePun,
    storyPuns,
  });

  await deps.store.put(id, deck, ttlSeconds);

  const normalizedBaseUrl = deps.baseUrl.replace(/\/+$/, "");

  return {
    id,
    url: `${normalizedBaseUrl}/pundora/s/${id}`,
    cardCount: deck.cards.length,
    punStats,
    deck,
  };
}

export { STORY_BEATS };
