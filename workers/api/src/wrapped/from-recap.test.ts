import { describe, expect, it } from "vitest";
import type { PersonStats, Stats, StoredRecap } from "../recap/types.js";
import { recapToWrappedDeck, recapToWrappedInput } from "./from-recap.js";
import { renderWrappedHtml } from "./renderer.js";
import { validateWrappedInput } from "./schema.js";
import type { BusiestHourCard, StoryCard, ToastsCard, VerseCard } from "./types.js";

function makePerson(name: string, messages: number, hours?: number[]): PersonStats {
  return {
    name,
    messages,
    share: 0.1,
    replies_received: 5,
    laughter_received: 3,
    media: 2,
    links: 1,
    median_length: 24,
    hours: hours ?? new Array<number>(24).fill(0),
    night_posts: 1,
    longest_silence_days: 4,
    welcomes: 0,
    threads_started: 2,
  };
}

function makeStats(overrides: Partial<Stats> = {}): Stats {
  const aliceHours = new Array<number>(24).fill(0);
  aliceHours[9] = 10;
  aliceHours[21] = 25;

  const bobHours = new Array<number>(24).fill(0);
  bobHours[9] = 5;
  bobHours[21] = 30;
  bobHours[22] = 12;

  return {
    period: {
      start: "2026-01-01",
      end: "2026-12-17",
      days: 350,
      full_year: true,
      label: "your year",
    },
    total_messages: 4210,
    active_people: 6,
    messages_per_day: 12.0,
    busiest_day: { date: "2026-08-14", count: 194 },
    busiest_hour: { hour: 21, count: 55 },
    busiest_weekday: "Friday",
    quietest_weekday: "Tuesday",
    media_count: 310,
    link_count: 88,
    top_domains: [{ domain: "youtube.com", count: 22 }],
    top_emoji: [
      { emoji: "😂", count: 210 },
      { emoji: "🔥", count: 140 },
      { emoji: "🍻", count: 95 },
      { emoji: "👀", count: 60 },
    ],
    joins: 1,
    leaves: 0,
    removals: 0,
    admin_deletions: 0,
    people: [
      makePerson("Bob", 600, bobHours),
      makePerson("Alice", 950, aliceHours),
    ],
    ...overrides,
  };
}

function makeRecap(overrides: Partial<StoredRecap> = {}): StoredRecap {
  return {
    group_name: "Friday Pub Crew",
    title: "A Pint-Sized Year",
    period: {
      start: "2026-01-01",
      end: "2026-12-17",
      label: "your year",
    },
    cards: [
      {
        beat: "big_picture",
        label: "messages sent",
        big: "4,210",
        title: "Non-stop chatter",
        body: "Mostly debating which pub has the best chips.",
        pun: "You really raised the bar.",
        people: ["Alice", "Bob"],
        story_id: "s-big-1",
      },
      {
        beat: "moments",
        label: "August meltdown",
        big: "194 msgs",
        title: "The Friday nobody booked",
        body: "Everyone assumed someone else had reserved the table.",
        pun: "",
        people: ["Bob"],
      },
      {
        beat: "look_ahead",
        label: "2027 plan",
        big: "",
        title: "Book the table early",
        body: "Someone put it in the calendar this time.",
        pun: "No more table manners left to chance.",
        people: [],
        story_id: "s-ahead-1",
      },
    ],
    toasts: [
      { person: "Alice", archetype: "The Organiser", text: "Kept every plan almost alive." },
      { person: "Bob", text: "Always arrived twenty minutes after last orders." },
      { text: "To the Friday Pub Crew — may the next round actually be booked." },
    ],
    poem: {
      title: "Ode to the Unbooked Table",
      verses: [
        "Four thousand lines of pub debate,\nThree hundred memes arrived too late.",
        "Yet every Friday, rain or shine,\r\nYou somehow made it past nine.",
      ],
    },
    ...overrides,
  };
}

describe("recapToWrappedInput and recapToWrappedDeck", () => {
  it("converts a full StoredRecap + Stats into a valid WrappedInput with 0 validation errors", () => {
    const recap = makeRecap();
    const stats = makeStats();

    const input = recapToWrappedInput(recap, stats);
    const validation = validateWrappedInput(input);

    expect(validation.ok).toBe(true);
    if (!validation.ok) return;

    expect(validation.data.meta).toEqual({
      chatTitle: "Friday Pub Crew",
      dateRange: "2026-01-01 – 2026-12-17",
      windowNote: "your year",
      chilli: 1,
      titlePun: { text: "A Pint-Sized Year" },
    });

    expect(validation.data.stats?.totalMessages).toBe(4210);
    expect(validation.data.stats?.memberCount).toBe(6);
    expect(validation.data.stats?.busiestDay).toBe("2026-08-14");
    expect(validation.data.stories).toHaveLength(3);
    expect(validation.data.stories[0]).toEqual({
      id: "s-big-1",
      beat: "big_picture",
      headlineStat: "4,210 messages sent",
      story: "Non-stop chatter — Mostly debating which pub has the best chips.",
      people: [{ name: "Alice" }, { name: "Bob" }],
      pun: { text: "You really raised the bar." },
      skipPun: false,
    });
    expect(validation.data.stories[1]).toEqual({
      id: "recap-card-2",
      beat: "moments",
      headlineStat: "194 msgs August meltdown",
      story: "The Friday nobody booked — Everyone assumed someone else had reserved the table.",
      people: [{ name: "Bob" }],
      pun: null,
      skipPun: true,
    });
  });

  it("sets titlePun to null when group_name is absent and title is used as chatTitle", () => {
    const recap = makeRecap({ group_name: undefined, title: "Sunday Walkers" });
    const input = recapToWrappedInput(recap);

    expect(input.meta.chatTitle).toBe("Sunday Walkers");
    expect(input.meta.titlePun).toBeNull();
    expect(validateWrappedInput(input).ok).toBe(true);
  });

  it("aggregates hourlyCounts across people, sorts and caps topTalkers at 8, and caps topEmoji at 3", () => {
    const people: PersonStats[] = [];
    for (let i = 1; i <= 10; i++) {
      const hours = new Array<number>(24).fill(0);
      hours[8] = i;
      hours[20] = i * 2;
      people.push(makePerson(`Person ${i}`, i * 100, hours));
    }
    const stats = makeStats({ people });
    const input = recapToWrappedInput(makeRecap(), stats);

    expect(validateWrappedInput(input).ok).toBe(true);
    expect(input.stats?.topTalkers).toHaveLength(8);
    expect(input.stats?.topTalkers?.[0]).toEqual({ name: "Person 10", count: 1000 });
    expect(input.stats?.topTalkers?.[7]).toEqual({ name: "Person 3", count: 300 });

    expect(input.stats?.hourlyCounts).toHaveLength(24);
    expect(input.stats?.hourlyCounts?.[8]).toBe(55); // sum 1..10
    expect(input.stats?.hourlyCounts?.[20]).toBe(110); // sum 2..20
    expect(input.stats?.hourlyCounts?.[0]).toBe(0);

    expect(input.stats?.topEmoji).toEqual([
      { emoji: "😂", count: 210 },
      { emoji: "🔥", count: 140 },
      { emoji: "🍻", count: 95 },
    ]);

    const deck = recapToWrappedDeck("deck-1", makeRecap(), stats, "2026-12-17T12:00:00.000Z");
    const busiestHourCard = deck.cards.find((c): c is BusiestHourCard => c.type === "busiest_hour");
    expect(busiestHourCard?.peakHour).toBe(20);
    expect(busiestHourCard?.peakCount).toBe(110);
  });

  it("omits hourlyCounts when all hourly values are zero", () => {
    const stats = makeStats({
      people: [makePerson("Alice", 10), makePerson("Bob", 5)],
    });
    const input = recapToWrappedInput(makeRecap(), stats);

    expect(input.stats?.hourlyCounts).toBeUndefined();
    expect(validateWrappedInput(input).ok).toBe(true);
  });

  it("preserves prefilled puns and keeps skipPun cards as pun: null in WrappedDeck", () => {
    const deck = recapToWrappedDeck("deck-puns", makeRecap(), makeStats(), "2026-12-17T12:00:00.000Z");

    expect(deck.meta.titlePun).toEqual({ text: "A Pint-Sized Year" });
    const storyCards = deck.cards.filter((c): c is StoryCard => c.type === "story");
    expect(storyCards).toHaveLength(3);
    expect(storyCards[0].pun).toEqual({ text: "You really raised the bar." });
    expect(storyCards[1].pun).toBeNull();
    expect(storyCards[2].pun).toEqual({ text: "No more table manners left to chance." });
  });

  it("maps individual + group toasts, synthesizes default group toast if missing, and parses multi-line verses", () => {
    const deck = recapToWrappedDeck("deck-tv", makeRecap(), makeStats(), "2026-12-17T12:00:00.000Z");

    const toastsCard = deck.cards.find((c): c is ToastsCard => c.type === "toasts");
    expect(toastsCard).toEqual({
      type: "toasts",
      individual: [
        { name: "Alice", archetype: "The Organiser", toast: "Kept every plan almost alive." },
        { name: "Bob", toast: "Always arrived twenty minutes after last orders." },
      ],
      group: "To the Friday Pub Crew — may the next round actually be booked.",
    });

    const verseCard = deck.cards.find((c): c is VerseCard => c.type === "verse");
    expect(verseCard).toEqual({
      type: "verse",
      title: "Ode to the Unbooked Table",
      stanzas: [
        {
          lines: [
            "Four thousand lines of pub debate,",
            "Three hundred memes arrived too late.",
          ],
        },
        {
          lines: [
            "Yet every Friday, rain or shine,",
            "You somehow made it past nine.",
          ],
        },
      ],
    });

    // Individual toasts only -> default group toast synthesized so schema validates
    const individualOnly = makeRecap({
      toasts: [{ person: "Alice", text: "Carried the whole chat." }],
    });
    const indInput = recapToWrappedInput(individualOnly);
    expect(validateWrappedInput(indInput).ok).toBe(true);
    expect(indInput.toasts?.group).toBe("Here's to Friday Pub Crew.");
  });

  it("caps stories at 12 when recap has more than 12 cards", () => {
    const manyCards = Array.from({ length: 15 }, (_, idx) => ({
      beat: "moments" as const,
      label: `Moment ${idx + 1}`,
      big: `${idx + 1}`,
      title: `Title ${idx + 1}`,
      body: `Body ${idx + 1}`,
      pun: "",
      people: [],
    }));
    const input = recapToWrappedInput(makeRecap({ cards: manyCards }));

    expect(input.stories).toHaveLength(12);
    expect(validateWrappedInput(input).ok).toBe(true);
  });

  it("synthesizes a fallback story for empty cards and renders cleanly with renderWrappedHtml", () => {
    const emptyRecap = makeRecap({
      cards: [],
      toasts: [],
      poem: { title: "", verses: [] },
      period: { start: "", end: "", label: "the last eight weeks" },
    });

    const input = recapToWrappedInput(emptyRecap);
    expect(validateWrappedInput(input).ok).toBe(true);
    expect(input.stories).toHaveLength(1);
    expect(input.stories[0].beat).toBe("big_picture");
    expect(input.stories[0].skipPun).toBe(true);
    expect(input.stories[0].pun).toBeNull();
    expect(input.meta.dateRange).toBe("the last eight weeks");

    const deck = recapToWrappedDeck("deck-empty", emptyRecap, undefined, "2026-12-17T12:00:00.000Z");
    const html = renderWrappedHtml(deck);
    expect(html).toContain("<!DOCTYPE html>");
    expect(html).toContain("Friday Pub Crew");
  });
});
