import type { ModelClient, ModelRequest } from "./model.ts";
import { SENSITIVE } from "./checks.ts";
import type { Beat, Card, Recap, RoomProfile, Stats, Story, Toast } from "./types.ts";

/**
 * A canned engine with the same shapes as the real one, built from the inputs it's given.
 * Used by the tests and by `RECAP_MODEL=fake` for local app work without spending tokens.
 * Its writing is deliberately plain: it proves the plumbing, not the jokes.
 */
export class FakeModel implements ModelClient {
  calls: ModelRequest[] = [];

  async complete(req: ModelRequest): Promise<string> {
    this.calls.push(req);
    return JSON.stringify(this.answer(req));
  }

  private answer(req: ModelRequest): unknown {
    const input = req.input as Record<string, unknown>;
    switch (req.stage) {
      case "room_profile":
        return roomProfile(input.stats as Stats);
      case "story_miner":
        return storyMiner(input as never);
      case "pun":
        return { pun: `That was ${String(input.story).split(" ").slice(0, 3).join(" ")}, and then some.`, meanings: ["the story", "a pun"], why: "A placeholder from the fake engine." };
      case "pun_judge":
        return { scores: (input.puns as { id: string }[]).map((p) => ({ id: p.id, score: 4, reason: "fake" })) };
      case "composer":
        return compose(input as never);
      case "safety":
        return { pass: true, cuts: [] };
    }
  }
}

const ARCHETYPE_ORDER = ["host", "spark", "lurker", "joker", "curator", "night_owl", "heart", "vanisher", "planner", "debater"];

function roomProfile(stats: Stats): RoomProfile {
  const people = stats.people;
  const by = (f: (p: Stats["people"][number]) => number) => [...people].sort((a, b) => f(b) - f(a))[0];
  const archetypes: RoomProfile["archetypes"] = [];
  const add = (archetype: string, p: Stats["people"][number] | undefined, evidence: string) => {
    if (p && !archetypes.some((a) => a.person === p.name)) archetypes.push({ person: p.name, archetype, evidence });
  };
  add("host", by((p) => p.messages), "posts most");
  add("spark", by((p) => p.replies_received), "most replies");
  add("joker", by((p) => p.laughter_received), "most laughter");
  add("curator", by((p) => p.media + p.links), "most media and links");
  add("night_owl", by((p) => p.night_posts), "posts late");
  add("heart", by((p) => p.welcomes), "first to welcome");
  add("vanisher", by((p) => p.longest_silence_days), "long silence");
  add("lurker", [...people].sort((a, b) => a.messages - b.messages)[0], "posts least");
  return {
    relationship: "friends",
    formality: 3,
    one_liner: "A busy group that keeps each other going.",
    humour_ceiling: { quote: "", by: "", reaction: "" },
    vulnerability_floor: [],
    knowledge_depth: { topics: [], jargon: [] },
    vibe: "warm",
    language: "British English",
    licence: { appetite: 2, cheek: 2, innuendo: 1, groan: 2, reach: 2 },
    archetypes,
  };
}

const BEATS: Record<string, Beat> = {
  spike: "moments",
  media: "moments",
  charged: "moments",
  catchphrase: "big_picture",
  ritual: "big_picture",
  callback: "people",
  quiet_voice: "people",
  vanishing: "people",
  prediction: "look_ahead",
  unhappened_plan: "look_ahead",
  unanswered: "look_ahead",
  milestone: "turn",
};

function storyMiner(input: {
  candidates: { id: string; signal: string; summary: string; people: string[]; window: string[] }[];
  messages: { id: string; from: string; text: string }[];
}): { stories: Story[]; dropped: { candidate: string; reason: string }[] } {
  const byId = new Map(input.messages.map((m) => [m.id, m]));
  const stories: Story[] = [];
  const dropped: { candidate: string; reason: string }[] = [];
  for (const c of input.candidates) {
    const window = c.window.map((id) => byId.get(id)).filter((m): m is NonNullable<typeof m> => Boolean(m));
    const raw = window.some((m) => SENSITIVE.test(m.text));
    const quote = window.find((m) => m.text.split(/\s+/).length >= 3 && m.text.split(/\s+/).length < 15 && !SENSITIVE.test(m.text));
    stories.push({
      id: `st_${c.id}`,
      beat: BEATS[c.signal] ?? "moments",
      signal: c.signal,
      story: c.summary,
      people: c.people.slice(0, 3).map((name) => ({ name })),
      quotes: quote ? [quote.text] : [],
      evidence: c.window.slice(0, 8),
      scores: { surprise: 3, recognition: 4, breadth: 3, warmth: 3, safety: raw ? 1 : 5 },
    });
    if (raw) dropped.push({ candidate: c.id, reason: "touches a sensitive subject" });
  }
  return { stories, dropped };
}

function compose(input: {
  group_name?: string;
  room_profile: RoomProfile;
  stats: Stats;
  period: Stats["period"];
  stories: (Omit<Story, "scores" | "evidence"> & { pun?: { text: string } })[];
}): Recap {
  const { stats, period } = input;
  const cards: Card[] = [
    {
      beat: "big_picture",
      label: period.full_year ? "Your year in messages" : `Messages in ${period.label}`,
      big: String(stats.total_messages),
      title: `${stats.total_messages} messages from ${stats.active_people} people.`,
      body: `The busiest day was ${stats.busiest_day.date}, with ${stats.busiest_day.count} messages.`,
      pun: "",
      people: [],
    },
  ];
  for (const s of input.stories.slice(0, 20)) {
    cards.push({
      beat: s.beat,
      label: s.signal.replace(/_/g, " "),
      big: s.people[0]?.name ?? s.signal,
      title: s.story.replace(/\d[\d.,]*/g, "").slice(0, 80),
      body: s.quotes[0] ? `${s.people[0]?.name ?? "Someone"} said it best: "${s.quotes[0]}"` : "The group will remember this one.",
      pun: s.pun?.text ?? "",
      people: s.people.map((p) => p.name),
      story_id: s.id,
    });
  }
  const used = new Set<string>();
  const toasts: Toast[] = [];
  for (const archetype of ARCHETYPE_ORDER) {
    const a = input.room_profile.archetypes.find((x) => x.archetype === archetype && !used.has(x.person));
    if (!a || toasts.length === 5) continue;
    used.add(a.person);
    toasts.push({ person: a.person, archetype, text: `${a.person}, thank you for being our ${archetype.replace("_", " ")}. Keep it coming.` });
  }
  toasts.push({ text: "Three wishes: more puns, more plans that happen, and fewer unanswered questions." });
  const verses = input.stories.slice(0, 14).map((s, i) => `Verse ${i + 1} for ${s.people[0]?.name ?? "all of us"}, who gave us a **moment**.`);
  return {
    title: `${input.group_name ?? "The chat"}: ${period.label}`,
    period: { start: period.start, end: period.end, label: period.label },
    cards,
    toasts,
    poem: { title: "The chat, in verse", verses },
  };
}
