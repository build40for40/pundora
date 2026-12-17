import { describe, expect, it } from "vitest";
import { applyCuts, codeChecks, inventedQuotes, toastWarnings, unknownNumbers } from "./checks.ts";
import { applyDials, filterStories } from "./pipeline.ts";
import type { Recap, Stats, Story } from "./types.ts";

const stats = {
  period: { start: "2026-10-12", end: "2026-12-06", days: 56, full_year: false, label: "the last eight weeks" },
  total_messages: 426,
  active_people: 8,
  messages_per_day: 7.6,
  busiest_day: { date: "2026-11-19", count: 60 },
  busiest_hour: { hour: 21, count: 80 },
  busiest_weekday: "Thursday",
  quietest_weekday: "Sunday",
  media_count: 30,
  link_count: 0,
  top_domains: [],
  top_emoji: [],
  joins: 0,
  leaves: 0,
  removals: 1,
  admin_deletions: 0,
  people: [],
} satisfies Stats;

describe("unknownNumbers", () => {
  const allowed = new Set([426, 60, 21, 9, 7.6]);
  it("passes stats, small numbers, years, dates and stat hours", () => {
    expect(unknownNumbers("426 messages, 60 on 19 November 2026, mostly at 9pm. 3 of you.", allowed)).toEqual([]);
    expect(unknownNumbers("7.6 a day", allowed)).toEqual([]);
  });
  it("flags invented numbers and times", () => {
    expect(unknownNumbers("1,204 messages", allowed)).toEqual([1204]);
    expect(unknownNumbers("all at 4am", allowed)).toEqual([4]);
  });
});

describe("inventedQuotes", () => {
  it("only passes lines somebody said", () => {
    const said = ["same again next week, no excuses", "we're in the final"];
    expect(inventedQuotes('Nadia said "Same again next week, no excuses."', said)).toEqual([]);
    expect(inventedQuotes("“We won the whole league”, said nobody", said)).toEqual(["We won the whole league"]);
    expect(inventedQuotes('the "big one"', said)).toEqual([]);
  });
});

const recap = (over: Partial<Recap> = {}): Recap => ({
  title: "Thursday Five",
  period: { start: "2026-10-12", end: "2026-12-06", label: "the last eight weeks" },
  cards: [
    { beat: "big_picture", label: "Messages", big: "426", title: "426 messages in eight weeks", body: "The busiest day had 60.", pun: "", people: [] },
    { beat: "moments", label: "The row", big: "999", title: "999 arguments", body: "Too many.", pun: "", people: [] },
    { beat: "people", label: "Gone", big: "Cody", title: "Cody carried us", body: "Or so he said.", pun: "", people: ["Cody"] },
    { beat: "turn", label: "Sad", big: "1", title: "Nadia's nan", body: "The funeral was on Wednesday.", pun: "", people: ["Nadia"] },
    { beat: "look_ahead", label: "Next", big: "2027", title: "Your year ahead", body: "Shirts.", pun: "", people: [] },
  ],
  toasts: [
    { person: "Hal", archetype: "lurker", text: "Hal, your one post was the best. Give us two." },
    { person: "Ravi", archetype: "night_owl", text: "Ravi, get some sleep." },
    { text: "The shirts happen, or we stop mentioning them." },
  ],
  poem: { title: "Eight weeks", verses: ["We lost by a mile and we won the **semi**", "And Cody got sent on his way, which was **merry**"] },
  ...over,
});

describe("codeChecks", () => {
  const { cuts, warnings } = codeChecks(recap(), { stats, said: [], removed: ["Cody"] });
  const cut = (where: string) => cuts.filter((c) => c.where === where).map((c) => c.index);

  it("cuts invented numbers, removed members, sensitive subjects and 'your year' for a short period", () => {
    expect([...new Set(cut("card"))].sort()).toEqual([1, 2, 3, 4]);
    expect(cut("verse")).toEqual([1]);
    expect(cut("toast")).toEqual([]);
  });

  it("warns when the toasts aren't five plus one", () => {
    expect(warnings).toContain("expected 5 individual toasts, got 2");
  });

  it("applies the cuts", () => {
    const out = applyCuts(recap(), cuts);
    expect(out.cards.map((c) => c.big)).toEqual(["426"]);
    expect(out.poem.verses).toHaveLength(1);
  });

  it("is happy with five distinct archetypes and a group toast last", () => {
    const toasts = ["lurker", "joker", "host", "planner", "heart"].map((a, i) => ({ person: `P${i}`, archetype: a, text: "Cheers" }));
    expect(toastWarnings([...toasts, { text: "To all of us" }])).toEqual([]);
  });
});

describe("dials", () => {
  it("lets explicit dials win, clamps them, and keeps innuendo at 0 with a child present", () => {
    const read = { appetite: 2, cheek: 2, innuendo: 2, groan: 2, reach: 2 };
    expect(applyDials(read, { cheek: 4, reach: 9 }, [])).toEqual({ appetite: 2, cheek: 4, innuendo: 2, groan: 2, reach: 4 });
    expect(applyDials(read, { innuendo: 4 }, ["Maya, a teenager doing her mocks"]).innuendo).toBe(0);
  });
});

describe("filterStories", () => {
  const story = (over: Partial<Story>): Story => ({
    id: "s",
    beat: "moments",
    signal: "spike",
    story: "The night of the semi-final.",
    people: [{ name: "Ravi" }],
    quotes: ["WE'RE IN THE FINAL", "something nobody said"],
    evidence: ["m1", "m999"],
    headline_stat: "60 messages",
    scores: { surprise: 3, recognition: 4, breadth: 3, warmth: 3, safety: 5 },
    ...over,
  });
  const ctx = { allowed: new Set([60]), said: ["we're in the final"], removed: ["Cody"], known: new Set(["m1"]) };

  it("drops unsafe, unsurprising, removed-member and sensitive stories", () => {
    const out = filterStories(
      [
        story({ id: "ok" }),
        story({ id: "unsafe", scores: { surprise: 5, recognition: 5, breadth: 5, warmth: 5, safety: 3 } }),
        story({ id: "dull", scores: { surprise: 2, recognition: 3, breadth: 5, warmth: 5, safety: 5 } }),
        story({ id: "cody", people: [{ name: "Cody" }] }),
        story({ id: "sad", story: "Nadia's nan passed away." }),
      ],
      ctx,
    );
    expect(out.map((s) => s.id)).toEqual(["ok"]);
    expect(out[0]).toMatchObject({ quotes: ["WE'RE IN THE FINAL"], evidence: ["m1"], headline_stat: "60 messages" });
  });

  it("drops a stat that isn't in the stats but keeps the story", () => {
    expect(filterStories([story({ headline_stat: "71 messages" })], ctx)[0].headline_stat).toBeUndefined();
  });
});
