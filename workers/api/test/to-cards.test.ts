import { describe, expect, it } from "vitest";
import { checkCards } from "../src/cards.js";
import { recapToCards } from "../src/recap/to-cards.ts";
import type { StoredRecap } from "../src/recap/types.ts";

const recap: StoredRecap = {
  title: "Flat 4B (fake): your year",
  period: { start: "2026-01-01", end: "2026-12-01", label: "your year" },
  group_name: "Flat 4B (fake)",
  cards: [
    { beat: "big_picture", label: "Messages", big: "4,212", title: "4,212 messages from 6 people.", body: "A busy one.", pun: "", people: [] },
    { beat: "moments", label: "bin saga", big: "Dougal", title: "Three weeks of arguing about the bins.", body: "Dougal said it best.", pun: "Someone has to refuse.", people: ["Dougal"] },
    { beat: "moments", label: "too long", big: "", title: "x", body: "y", pun: "one two three four five six seven eight nine ten eleven twelve thirteen", people: [] },
    { beat: "people", label: "Night messages", big: "212", title: "The quiet hours.", body: "z", pun: "", people: ["Priya"] },
    { beat: "moments", label: "more", big: "9", title: "Another number.", body: "z", pun: "", people: [] },
  ],
  toasts: [
    { person: "Priya", archetype: "night_owl", text: "Priya, thank you for being our night owl." },
    { person: "Dougal", archetype: "host", text: "Dougal, you ran it." },
    { person: "Priya", archetype: "heart", text: "Priya again." },
    { person: "Mo", archetype: "joker", text: "Mo, the jokes." },
    { person: "Sam", archetype: "planner", text: "Sam, the plans." },
    { person: "Everyone", archetype: "the_room", text: "Three wishes for next year." },
  ],
  poem: { title: "Ode", verses: ["Verse **one**."] },
};

describe("recapToCards", () => {
  it("keeps the story text, illustrations and big callouts and finishes with paired toasts and a poem", () => {
    const cards = recapToCards(recap);
    expect(cards).toHaveLength(9);
    expect(cards[0]).toMatchObject({ kind: "story", number: "4,212", label: "Messages", body: "A busy one.", image: "man" });
    expect(cards[1]).toMatchObject({ kind: "story", people: ["Dougal"] });
    expect(JSON.stringify(cards)).not.toContain("Someone has to refuse.");
    const toasts = cards.filter((c) => c.kind === "toast");
    expect(toasts.map(({ toasts: pair }) => pair!.length)).toEqual([2, 2, 2]);
    expect(toasts.at(-1)?.toasts?.at(-1)?.title).toBe("Cheers, everyone");
    expect(toasts.map((c) => c.image)).toEqual(["clinking-mugs", "clinking-mugs", "pint"]);
    expect(cards.at(-1)).toMatchObject({ kind: "poem", title: "Ode", verses: ["Verse one."] });
    expect(checkCards(cards)).toEqual(cards);
  });

  it("caps a large deck at ten, keeps one story per beat and lists participants on the final toast", () => {
    const beats = ["big_picture", "moments", "people", "turn", "look_ahead"] as const;
    const roster = ["Priya", "Dougal", "Mo", "Sam", "Nico", "Cal"];
    const cards = recapToCards({
      ...recap,
      participants: roster,
      cards: beats.flatMap((beat) => Array.from({ length: 5 }, () => ({ ...recap.cards[0]!, beat, title: beat }))),
      toasts: [...Array.from({ length: 12 }, (_, i) => ({ person: "Priya", text: `Toast ${i}` })), { text: "Cheers!" }],
    });
    expect(cards).toHaveLength(10);
    expect(cards.filter((c) => c.kind === "story").map((c) => c.title)).toEqual(beats);
    const toasts = cards.filter((c) => c.kind === "toast");
    expect(toasts.every((c) => c.toasts!.length <= 2)).toBe(true);
    expect(toasts.at(-1)?.people).toEqual(roster);
    expect(cards.at(-1)?.kind).toBe("poem");
    expect(cards.slice(1).every((card, index) => card.colour !== cards[index]!.colour)).toBe(true);
  });
});

describe("story illustrations", () => {
  const examples = [
    ["Sunday at eight", "Tuesday was the quietest day. The laughing emoji won the year.", "woman"],
    ["The day everyone messaged", "Phyllis voice-noted from a sauna.", "rotary-phone"],
    ["Our summer trip", "Everyone posted photos when we got there.", "compass"],
    ["The photo dump", "There were more photos of the trip in the replies.", "film-camera"],
    ["The award", "Someone posted photos afterward.", "trophy"],
    ["Another trophy", "We all saw it on a video call.", "trophy"],
    ["The house keys", "", "key-ring"],
    ["We finally booked a date", "", "desk-calendar"],
    ["Plan B in the rain", "", "folded-umbrella"],
    ["Our running joke", "", "magnifying-glass"],
    ["The quiet contributor", "", "tortoise"],
  ] as const;

  it.each(examples)("%s selects the right illustration", (title, body, image) => {
    const card = recapToCards({
      ...recap,
      cards: [{ ...recap.cards[1]!, title, body, label: "" }],
    })[0]!;
    expect(card.image).toBe(image);
  });

  it("keeps an accurate image when the same subject comes up twice", () => {
    const award = { ...recap.cards[1]!, title: "The award" };
    const cards = recapToCards({ ...recap, cards: [award, award] });
    expect(cards.slice(0, 2).map(({ image }) => image)).toEqual(["trophy", "trophy"]);
    expect(cards[0]!.colour).not.toBe(cards[1]!.colour);
  });
});
