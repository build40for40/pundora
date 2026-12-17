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
  ],
  toasts: [
    { person: "Priya", archetype: "night_owl", text: "Priya, thank you for being our night owl." },
    { text: "Three wishes." },
  ],
  poem: { title: "Ode", verses: ["Verse **one**."] },
};

describe("recapToCards", () => {
  const cards = recapToCards(recap);

  it("makes a cover first and a share card last", () => {
    expect(cards[0]).toMatchObject({ kind: "cover", number: "4,212", label: "Messages" });
    expect(cards.at(-1)!.kind).toBe("share");
  });

  it("makes pun cards only from puns of 12 words or fewer, and number cards from the rest", () => {
    const puns = cards.filter((c) => c.kind === "pun");
    expect(puns.map((c) => c.punchline)).toEqual(["Someone has to refuse."]);
    expect(cards.some((c) => c.kind === "cover" && c.number === "212")).toBe(true);
    expect(JSON.stringify(cards)).not.toContain("thirteen");
  });

  it("turns a toast that names a person into a persona card, and skips the anonymous one", () => {
    const p = cards.filter((c) => c.kind === "persona");
    expect(p).toHaveLength(1);
    expect(p[0]!.persona).toMatchObject({ archetype: "Night owl", person: "Priya" });
    expect(p[0]!.image).toBe("owl");
  });

  it("passes the publish check", () => {
    expect(checkCards(cards)).not.toBeNull();
  });
});
