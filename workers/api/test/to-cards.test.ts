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
  const cards = recapToCards(recap);

  it("makes a cover first and a share card last", () => {
    expect(cards[0]).toMatchObject({ kind: "cover", number: "4,212", label: "Messages" });
    expect(cards.at(-1)!.kind).toBe("share");
  });

  it("makes pun cards that are the pun alone, and one number card", () => {
    const puns = cards.filter((c) => c.kind === "pun");
    expect(puns.map((c) => c.punchline)).toEqual(["Someone has to refuse."]);
    expect(puns[0]!.kicker).toBe("Dougal");
    expect(puns[0]!.quote).toBeUndefined();
    expect(puns[0]!.setup).toBeUndefined();
    expect(cards.filter((c) => c.kind === "cover" && c.number === "212")).toHaveLength(1);
    expect(cards.some((c) => c.number === "9")).toBe(false);
    expect(JSON.stringify(cards)).not.toContain("thirteen");
  });

  it("ends with up to three different people toasting, then the room, all with a glass in hand", () => {
    const toasts = cards.filter((c) => c.kind === "persona");
    expect(toasts.map((c) => c.persona!.person)).toEqual(["Priya", "Dougal", "Mo", "Everyone"]);
    expect(toasts.at(-1)!.persona!.archetype).toBe("Cheers");
    expect(toasts.every((c) => c.image === "pint")).toBe(true);
    expect(cards.at(-2)).toBe(toasts.at(-1));
  });

  it("stays short", () => {
    expect(cards.length).toBeLessThanOrEqual(12);
  });

  it("passes the publish check", () => {
    expect(checkCards(cards)).not.toBeNull();
  });
});
