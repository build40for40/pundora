import composerPrompt from "../prompts/composer.md";
import roomPrompt from "../prompts/room-profile.md";
import safetyPrompt from "../prompts/safety.md";
import minerPrompt from "../prompts/story-miner.md";
import { SENSITIVE, applyCuts, codeChecks, namesIn, unknownNumbers } from "./checks.ts";
import type { Ingested } from "./ingest.ts";
import { callJson, type ModelClient } from "./model.ts";
import { type PunClient, judgePuns, mapLimit } from "./pun.ts";
import { findCandidates, packCandidates } from "./signals.ts";
import { computeStats, statNumbers } from "./stats.ts";
import { cut, normaliseForMatch } from "./text.ts";
import {
  type Candidate,
  type Cut,
  type Diagnostics,
  Licence as LicenceSchema,
  type Licence,
  type Message,
  Recap,
  RoomProfile,
  SafetyResult,
  type Stage,
  type Stats,
  type Story,
  type StoredRecap,
  StoryMinerResult,
} from "./types.ts";

export type PipelineInput = {
  ingested: Ingested;
  groupName?: string;
  dials?: Partial<Licence>;
  model: ModelClient;
  puns?: PunClient;
  onStage?: (stage: Stage) => Promise<void> | void;
  onStats?: (stats: Stats) => Promise<void> | void;
  onStories?: (stories: Story[]) => Promise<void> | void;
  onProfile?: (profile: RoomProfile) => Promise<void> | void;
  debug?: boolean;
};

export type StoryWithPun = Story & { pun?: { text: string; why: string; score: number } };

const SAMPLE_MESSAGES = 260;
const MINORS = /\b(child|children|kid|kids|teen|teenager|minor|son|daughter|year[- ]old|school ?(?:age|child)|under ?18)\b/i;

/** Runs every stage. Numbers come from code; the model reads, judges and writes. */
export async function runPipeline(input: PipelineInput): Promise<StoredRecap> {
  const { ingested, model } = input;
  const { chat, period, removed } = ingested;
  const stage = async (s: Stage) => input.onStage?.(s);

  // 1 and 2. Stats and candidate signals (code).
  await stage("counting");
  const stats = computeStats(chat, period);
  await input.onStats?.(stats);
  // A removed member never gets a story: drop what's about them, and take them off the rest.
  const all = findCandidates(chat, stats)
    .filter((c) => !(c.people.length && removed.includes(c.people[0])) && !(c.people.length <= 2 && c.people.some((p) => removed.includes(p))))
    .map((c) => ({ ...c, people: c.people.filter((p) => !removed.includes(p)) }));
  const packed = packCandidates(chat, all);
  const allowed = statNumbers(stats);

  // 3. Room profile and archetypes.
  await stage("reading_the_room");
  const rawProfile = await callJson(model, {
    stage: "room_profile",
    system: roomPrompt,
    effort: "medium",
    schema: RoomProfile,
    input: { group_name: input.groupName, period, stats: statsForModel(stats), sample: sample(chat.messages, SAMPLE_MESSAGES) },
  });
  const dials = input.puns ? input.dials : { ...input.dials, appetite: 0 };
  const licence = applyDials(rawProfile.licence, dials, rawProfile.vulnerability_floor);
  const profile: RoomProfile = {
    ...rawProfile,
    licence,
    archetypes: rawProfile.archetypes.filter((a) => !removed.includes(a.person)),
  };
  await input.onProfile?.(profile);

  // 4. Story mining and scoring.
  await stage("finding_stories");
  const mined = await callJson(model, {
    stage: "story_miner",
    system: minerPrompt,
    effort: "high",
    schema: StoryMinerResult,
    input: {
      room_profile: profile,
      stats: statsForModel(stats),
      period,
      removed_members: removed,
      candidates: packed.candidates.map(candidateForModel),
      messages: packed.messages.map(messageForModel),
    },
  });
  const said = packed.messages.map((m) => normaliseForMatch(m.text)).filter(Boolean);
  const kept = filterStories(mined.stories, { allowed, said, removed, known: new Set(chat.messages.map((m) => m.id)) });
  await input.onStories?.(kept);

  // 5. Puns for the stories that stayed.
  let stories: StoryWithPun[] = kept;
  if (input.puns && licence.appetite > 0) {
    await stage("writing_puns");
    stories = await addPuns(kept, profile, input.puns, model);
  }

  // 6. Compose.
  await stage("composing");
  const composed = await callJson(model, {
    stage: "composer",
    system: composerPrompt,
    effort: "medium",
    schema: Recap,
    input: {
      group_name: input.groupName,
      room_profile: profile,
      stats: statsForModel(stats),
      period,
      stories: stories.map(({ scores: _s, evidence: _e, ...s }) => ({ ...s, pun: s.pun ? { text: s.pun.text, why: s.pun.why } : undefined })),
    },
  });
  const recap = { ...composed, period: { start: period.start, end: period.end, label: period.label } };

  // 7. Safety: the model's cuts plus the Worker's own checks. Cut, never soften.
  await stage("checking");
  const safety = await callJson(model, {
    stage: "safety",
    system: safetyPrompt,
    effort: "medium",
    schema: SafetyResult,
    input: { room_profile: profile, removed_members: removed, recap },
  });
  const code = codeChecks(recap, { stats, said, removed });
  const cuts: Cut[] = [...safety.cuts.map((c) => ({ ...c, by: "model" as const })), ...code.cuts];
  const checked = applyCuts(recap, cuts);

  const warnings = [...code.warnings];
  const cutToasts = cuts.filter((c) => c.where === "toast").length;
  if (cutToasts) warnings.push(`${cutToasts} toast${cutToasts > 1 ? "s" : ""} cut by the safety check`);
  if (checked.cards.length < 10) warnings.push(`only ${checked.cards.length} cards left after the safety check`);
  if (!period.full_year && /\byear\b/i.test(checked.title)) checked.title = `${input.groupName ?? "The chat"}: ${period.label}`;

  const out: StoredRecap = {
    ...checked,
    cards: input.puns ? checked.cards : checked.cards.map((card) => ({ ...card, pun: "" })),
    group_name: input.groupName,
    participants: stats.people.map((person) => person.name).filter((name) => !removed.includes(name)),
    warnings: warnings.length ? warnings : undefined,
  };
  if (input.debug) out.diagnostics = diagnostics(stats, profile, packed.candidates, stories, mined.dropped, cuts);
  return out;
}

/** The licence the room read gives, overridden by explicit dials, then pulled down by the safety rules. */
export function applyDials(read: Licence, dials: Partial<Licence> | undefined, vulnerable: string[]): Licence {
  const clamp = (n: number) => Math.max(0, Math.min(4, Math.round(n)));
  const merged = { ...read, ...Object.fromEntries(Object.entries(dials ?? {}).filter(([, v]) => typeof v === "number")) } as Licence;
  const licence = LicenceSchema.parse(Object.fromEntries(Object.entries(merged).map(([k, v]) => [k, clamp(v)])));
  // The no-go rules beat every dial: no innuendo with a child in the room.
  if (vulnerable.some((v) => MINORS.test(v))) licence.innuendo = 0;
  return licence;
}

export function filterStories(
  stories: Story[],
  ctx: { allowed: Set<number>; said: string[]; removed: string[]; known: Set<string> },
): Story[] {
  return stories
    .filter((s) => s.scores.safety >= 4 && s.scores.surprise + s.scores.recognition >= 6)
    .filter((s) => !namesIn(`${s.story} ${s.people.map((p) => p.name).join(" ")} ${s.quotes.join(" ")}`, ctx.removed).length)
    .filter((s) => !SENSITIVE.test(`${s.story} ${s.quotes.join(" ")}`))
    .map((s) => ({
      ...s,
      // A stat that isn't in the computed stats goes; the story stays.
      headline_stat: s.headline_stat && !unknownNumbers(s.headline_stat, ctx.allowed).length ? s.headline_stat : undefined,
      quotes: s.quotes.filter((q) => ctx.said.some((m) => m.includes(normaliseForMatch(q).replace(/[.,!?…]+$/, "")))),
      evidence: s.evidence.filter((id) => ctx.known.has(id)),
    }));
}

async function addPuns(stories: Story[], profile: RoomProfile, puns: PunClient, model: ModelClient): Promise<StoryWithPun[]> {
  const { licence } = profile;
  const chilli = Math.min(licence.innuendo, licence.cheek, 3) as 0 | 1 | 2 | 3;
  const context = `${profile.one_liner} Knows about: ${profile.knowledge_depth.topics.join(", ")}. ${profile.language}.`;
  const results = await mapLimit(stories, 5, (s) => puns.generatePun({ text: s.story, chilli, context, licence, quotes: s.quotes }));
  const written = stories.flatMap((s, i) => {
    const r = results[i];
    return r.status === "fulfilled" && r.value ? [{ id: s.id, story: s.story, pun: r.value.pun, why: r.value.why }] : [];
  });
  let scores = new Map<string, number>();
  try {
    scores = await judgePuns(model, written);
  } catch {
    // No judge, no puns: story first, pun second.
  }
  return stories.map((s) => {
    const w = written.find((x) => x.id === s.id);
    const score = scores.get(s.id) ?? 0;
    return w && score >= 4 ? { ...s, pun: { text: w.pun, why: w.why, score } } : s;
  });
}

function statsForModel(stats: Stats) {
  return {
    ...stats,
    people: stats.people.map(({ hours, ...p }) => ({ ...p, busiest_hour: hours.indexOf(Math.max(...hours)) })),
  };
}

function candidateForModel(c: Candidate) {
  return { id: c.id, signal: c.signal, summary: c.summary, people: c.people, facts: c.facts, window: c.window };
}

function messageForModel(m: Message) {
  const media = m.media.filter((x) => x.type !== "link").map((x) => x.type);
  const reacts = (m.reactions ?? []).map((r) => `${r.emoji}${r.count}`).join(" ");
  return {
    id: m.id,
    at: m.ts.slice(0, 16).replace("T", " "),
    from: m.author,
    text: Array.from(m.text).length > 300 ? `${cut(m.text, 300)}…` : m.text,
    ...(media.length ? { media } : {}),
    ...(reacts ? { reactions: reacts } : {}),
  };
}

/** An even spread of messages across the period, for the room read. */
export function sample(messages: Message[], n: number) {
  const live = messages.filter((m) => !m.deleted && m.text);
  const step = Math.max(1, live.length / n);
  const out: ReturnType<typeof messageForModel>[] = [];
  for (let i = 0; i < live.length && out.length < n; i += step) out.push(messageForModel(live[Math.floor(i)]));
  return out;
}

function diagnostics(
  stats: Stats,
  profile: RoomProfile,
  candidates: Candidate[],
  stories: StoryWithPun[],
  dropped: { candidate: string; reason: string }[],
  cuts: Cut[],
): Diagnostics {
  return {
    stats,
    licence: profile.licence,
    profile,
    candidates: candidates.map((c) => ({ id: c.id, signal: c.signal, summary: c.summary })),
    kept: stories.map((s) => ({ id: s.id, signal: s.signal, beat: s.beat, story: s.story, pun: s.pun?.text, evidence: s.evidence })),
    dropped,
    cuts,
  };
}
