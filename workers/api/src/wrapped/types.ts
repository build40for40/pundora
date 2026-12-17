export type ChilliLevel = 0 | 1 | 2 | 3;

export type StoryBeat = "big_picture" | "moments" | "people" | "turn" | "look_ahead";

export const STORY_BEATS: readonly StoryBeat[] = [
  "big_picture",
  "moments",
  "people",
  "turn",
  "look_ahead",
] as const;

export type CardMood = "warm" | "electric" | "cosmic" | "midnight" | "festive" | "playful";

export const CARD_MOODS: readonly CardMood[] = [
  "warm",
  "electric",
  "cosmic",
  "midnight",
  "festive",
  "playful",
] as const;

export interface PunObject {
  text: string;
  meanings?: [string, string];
  why?: string;
  hinge?: string;
}

export interface TalkerStat {
  name: string;
  count: number;
}

export interface EmojiStat {
  emoji: string;
  count: number;
}

export interface StoryPerson {
  name: string;
  archetype?: string;
}

export interface IndividualToast {
  name: string;
  archetype?: string;
  toast: string;
}

export interface VerseStanza {
  lines: string[];
}

export interface WrappedMeta {
  chatTitle: string;
  dateRange: string;
  windowNote?: string;
  chilli?: ChilliLevel;
  roomContext?: string;
  titlePun?: PunObject | null;
}

export interface WrappedStats {
  totalMessages?: number;
  memberCount?: number;
  busiestDay?: string;
  topTalkers?: TalkerStat[];
  hourlyCounts?: number[];
  topEmoji?: EmojiStat[];
}

export interface WrappedStoryInput {
  id: string;
  beat: StoryBeat;
  signal?: string;
  headlineStat?: string;
  story: string;
  people?: StoryPerson[];
  quotes?: string[];
  pun?: PunObject | null;
  skipPun?: boolean;
  emoji?: string;
  mood?: CardMood;
}

export interface WrappedToasts {
  individual: IndividualToast[];
  group: string;
}

export interface WrappedVerse {
  title?: string;
  stanzas: VerseStanza[];
}

export interface WrappedInput {
  meta: WrappedMeta;
  stats?: WrappedStats;
  stories: WrappedStoryInput[];
  toasts?: WrappedToasts;
  verse?: WrappedVerse;
}

export interface IntroCard {
  type: "intro";
  chatTitle: string;
  dateRange: string;
  windowNote?: string;
  totalMessages?: number;
  memberCount?: number;
  busiestDay?: string;
  titlePun: PunObject | null;
}

export interface TopTalkersCard {
  type: "top_talkers";
  talkers: TalkerStat[];
}

export interface BusiestHourCard {
  type: "busiest_hour";
  hourlyCounts: number[];
  peakHour: number;
  peakCount: number;
}

export interface EmojiPodiumCard {
  type: "emoji_podium";
  topEmoji: EmojiStat[];
}

export interface StoryCard {
  type: "story";
  id: string;
  beat: StoryBeat;
  signal?: string;
  headlineStat?: string;
  story: string;
  people?: StoryPerson[];
  quotes?: string[];
  pun: PunObject | null;
  emoji?: string;
  mood?: CardMood;
}

export interface ToastsCard {
  type: "toasts";
  individual: IndividualToast[];
  group: string;
}

export interface VerseCard {
  type: "verse";
  title?: string;
  stanzas: VerseStanza[];
}

export type WrappedCard =
  | IntroCard
  | TopTalkersCard
  | BusiestHourCard
  | EmojiPodiumCard
  | StoryCard
  | ToastsCard
  | VerseCard;

export interface WrappedDeck {
  id: string;
  createdAt: string;
  meta: WrappedInput["meta"] & { titlePun: PunObject | null };
  cards: WrappedCard[];
}

export interface PunStats {
  requested: number;
  succeeded: number;
  fallback: number;
  prefilled: number;
}

export interface CreateWrappedResult {
  id: string;
  url: string;
  cardCount: number;
  punStats: PunStats;
  deck: WrappedDeck;
}
