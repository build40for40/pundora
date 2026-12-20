import * as z from "zod/v4";

// ---------- Parsed chat (code only, never stored) ----------

export type MediaType = "image" | "video" | "gif" | "sticker" | "audio" | "document" | "link";

export type Message = {
  id: string;
  /** ISO time, as written in the export (treated as the group's wall clock). */
  ts: string;
  author: string;
  text: string;
  media: { type: MediaType; name?: string }[];
  replyTo?: string;
  reactions?: { emoji: string; count: number }[];
  deleted: boolean;
  edited: boolean;
  system: boolean;
};

export type SystemKind = "join" | "leave" | "removed" | "pin" | "admin" | "admin_deleted" | "other";

export type SystemEvent = {
  id: string;
  ts: string;
  kind: SystemKind;
  /** The person it happened to, as a first name, when the line names one. */
  subject?: string;
  text: string;
};

export type ChatSource = "whatsapp_ios" | "whatsapp_android" | "slack";

export type Chat = {
  source: ChatSource;
  messages: Message[];
  system: SystemEvent[];
};

// ---------- Stats (code only) ----------

export type Period = {
  start: string;
  end: string;
  days: number;
  full_year: boolean;
  /** "your 2026", "2026 so far", "your autumn", "the last eight weeks"… */
  label: string;
};

export type PersonStats = {
  name: string;
  messages: number;
  share: number;
  replies_received: number;
  laughter_received: number;
  media: number;
  links: number;
  median_length: number;
  hours: number[];
  night_posts: number;
  longest_silence_days: number;
  welcomes: number;
  threads_started: number;
};

export type Stats = {
  period: Period;
  total_messages: number;
  active_people: number;
  messages_per_day: number;
  busiest_day: { date: string; count: number };
  busiest_hour: { hour: number; count: number };
  busiest_weekday: string;
  quietest_weekday: string;
  media_count: number;
  link_count: number;
  top_domains: { domain: string; count: number }[];
  top_emoji: { emoji: string; count: number }[];
  joins: number;
  leaves: number;
  removals: number;
  admin_deletions: number;
  people: PersonStats[];
};

export type SignalType =
  | "spike"
  | "catchphrase"
  | "unhappened_plan"
  | "prediction"
  | "unanswered"
  | "quiet_voice"
  | "charged"
  | "media"
  | "callback"
  | "ritual"
  | "vanishing"
  | "milestone"
  | "habit";

export type Candidate = {
  id: string;
  signal: SignalType;
  summary: string;
  score: number;
  people: string[];
  /** Ids of the messages in the window, in order. */
  window: string[];
  /** Words or ids that flagged it, for the model and for debugging. */
  facts: Record<string, string | number>;
};

// ---------- Model outputs (validated with zod) ----------

export const Beat = z.enum(["big_picture", "moments", "people", "turn", "look_ahead"]);
export type Beat = z.infer<typeof Beat>;

export const Licence = z.object({
  appetite: z.number(),
  cheek: z.number(),
  innuendo: z.number(),
  groan: z.number(),
  reach: z.number(),
});
export type Licence = z.infer<typeof Licence>;

export const RoomProfile = z.object({
  relationship: z.string(),
  formality: z.number(),
  one_liner: z.string(),
  humour_ceiling: z.object({ quote: z.string(), by: z.string(), reaction: z.string() }),
  vulnerability_floor: z.array(z.string()),
  knowledge_depth: z.object({ topics: z.array(z.string()), jargon: z.array(z.string()) }),
  vibe: z.string(),
  language: z.string(),
  licence: Licence,
  archetypes: z.array(z.object({ person: z.string(), archetype: z.string(), evidence: z.string() })),
});
export type RoomProfile = z.infer<typeof RoomProfile>;

const Scores = z.object({
  surprise: z.number(),
  recognition: z.number(),
  breadth: z.number(),
  warmth: z.number(),
  safety: z.number(),
});

export const Story = z.object({
  id: z.string(),
  beat: Beat,
  signal: z.string(),
  headline_stat: z.string().optional(),
  story: z.string(),
  people: z.array(z.object({ name: z.string(), archetype: z.string().optional() })),
  quotes: z.array(z.string()),
  evidence: z.array(z.string()),
  emotion: z.string().optional(),
  scores: Scores,
});
export type Story = z.infer<typeof Story>;

export const StoryMinerResult = z.object({
  stories: z.array(Story),
  dropped: z.array(z.object({ candidate: z.string(), reason: z.string() })),
});
export type StoryMinerResult = z.infer<typeof StoryMinerResult>;

export const PunResult = z.object({
  pun: z.string(),
  meanings: z.array(z.string()),
  why: z.string(),
});
export type PunResult = z.infer<typeof PunResult>;

export const PunJudgement = z.object({
  scores: z.array(z.object({ id: z.string(), score: z.number(), reason: z.string() })),
});
export type PunJudgement = z.infer<typeof PunJudgement>;

export const Card = z.object({
  beat: Beat,
  label: z.string(),
  big: z.string(),
  title: z.string(),
  body: z.string(),
  pun: z.string(),
  people: z.array(z.string()),
  story_id: z.string().optional(),
});
export type Card = z.infer<typeof Card>;

export const Toast = z.object({
  person: z.string().optional(),
  archetype: z.string().optional(),
  text: z.string(),
});
export type Toast = z.infer<typeof Toast>;

export const Recap = z.object({
  title: z.string(),
  period: z.object({ start: z.string(), end: z.string(), label: z.string() }),
  cards: z.array(Card),
  toasts: z.array(Toast),
  poem: z.object({ title: z.string(), verses: z.array(z.string()) }),
});
export type Recap = z.infer<typeof Recap>;

export const SafetyResult = z.object({
  pass: z.boolean(),
  cuts: z.array(
    z.object({ where: z.enum(["card", "toast", "verse"]), index: z.number(), reason: z.string() }),
  ),
});
export type SafetyResult = z.infer<typeof SafetyResult>;
export type Cut = SafetyResult["cuts"][number] & { by: "model" | "code" };

/** What the app gets back and what is stored. */
export type StoredRecap = Recap & {
  group_name?: string;
  participants?: string[];
  warnings?: string[];
  diagnostics?: Diagnostics;
};

export type Diagnostics = {
  stats: Stats;
  licence: Licence;
  profile: RoomProfile;
  candidates: { id: string; signal: string; summary: string }[];
  kept: { id: string; signal: string; beat: string; story: string; pun?: string; evidence: string[] }[];
  dropped: { candidate: string; reason: string }[];
  cuts: Cut[];
};

export type Stage = "counting" | "reading_the_room" | "finding_stories" | "writing_puns" | "composing" | "checking";
