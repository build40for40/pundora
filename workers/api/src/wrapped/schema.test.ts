import { describe, expect, it } from "vitest";
import { DEMO_WRAPPED_INPUT } from "./fixtures.js";
import { validateWrappedInput } from "./schema.js";

const minimalValid = {
  meta: {
    chatTitle: "Weekend Crew",
    dateRange: "2026",
  },
  stories: [
    {
      id: "s1",
      beat: "moments",
      story: "We booked the wrong ferry and ended up on a much better island.",
    },
  ],
};

describe("validateWrappedInput", () => {
  it("accepts the full DEMO_WRAPPED_INPUT fixture", () => {
    const result = validateWrappedInput(DEMO_WRAPPED_INPUT);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.meta.chatTitle).toBe("Product Builders");
      expect(result.data.stories).toHaveLength(5);
      expect(result.data.toasts?.individual).toHaveLength(5);
    }
  });

  it("accepts minimal input and defaults chilli to 1 and skipPun to false", () => {
    const result = validateWrappedInput(minimalValid);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.meta.chilli).toBe(1);
      expect(result.data.stories[0].skipPun).toBe(false);
      expect(result.data.stats).toBeUndefined();
      expect(result.data.toasts).toBeUndefined();
      expect(result.data.verse).toBeUndefined();
    }
  });

  it("rejects non-object roots", () => {
    for (const bad of [null, undefined, "hello", 42, []]) {
      const result = validateWrappedInput(bad);
      expect(result.ok).toBe(false);
    }
  });

  it("rejects missing or blank required meta strings", () => {
    const result = validateWrappedInput({
      meta: { chatTitle: "   ", dateRange: "" },
      stories: minimalValid.stories,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      const paths = result.errors.map((e) => e.path);
      expect(paths).toContain("meta.chatTitle");
      expect(paths).toContain("meta.dateRange");
    }
  });

  it("rejects chilli outside 0..3 or non-integers", () => {
    for (const badChilli of [-1, 4, 1.5, "2"]) {
      const result = validateWrappedInput({
        meta: { ...minimalValid.meta, chilli: badChilli },
        stories: minimalValid.stories,
      });
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.errors.some((e) => e.path === "meta.chilli")).toBe(true);
      }
    }
  });

  it("enforces stories length between 1 and 12", () => {
    const empty = validateWrappedInput({ meta: minimalValid.meta, stories: [] });
    expect(empty.ok).toBe(false);
    if (!empty.ok) {
      expect(empty.errors.some((e) => e.path === "stories")).toBe(true);
    }

    const thirteen = Array.from({ length: 13 }, (_, i) => ({
      id: `s${i}`,
      beat: "moments",
      story: `Story ${i}`,
    }));
    const tooMany = validateWrappedInput({ meta: minimalValid.meta, stories: thirteen });
    expect(tooMany.ok).toBe(false);
    if (!tooMany.ok) {
      expect(tooMany.errors.some((e) => e.path === "stories")).toBe(true);
    }
  });

  it("rejects invalid beat and mood values", () => {
    const result = validateWrappedInput({
      meta: minimalValid.meta,
      stories: [
        {
          id: "s1",
          beat: "finale",
          story: "Something happened.",
          mood: "spooky",
        },
      ],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      const paths = result.errors.map((e) => e.path);
      expect(paths).toContain("stories[0].beat");
      expect(paths).toContain("stories[0].mood");
    }
  });

  it("enforces hourlyCounts length 24 and non-negative integers", () => {
    const shortHours = validateWrappedInput({
      ...minimalValid,
      stats: { hourlyCounts: [1, 2, 3] },
    });
    expect(shortHours.ok).toBe(false);
    if (!shortHours.ok) {
      expect(shortHours.errors.some((e) => e.path === "stats.hourlyCounts")).toBe(true);
    }

    const negativeHour = validateWrappedInput({
      ...minimalValid,
      stats: { hourlyCounts: Array.from({ length: 24 }, (_, i) => (i === 5 ? -1 : 10)) },
    });
    expect(negativeHour.ok).toBe(false);
    if (!negativeHour.ok) {
      expect(negativeHour.errors.some((e) => e.path === "stats.hourlyCounts[5]")).toBe(true);
    }
  });

  it("enforces max lengths for topTalkers (8) and topEmoji (3)", () => {
    const tooManyTalkers = validateWrappedInput({
      ...minimalValid,
      stats: {
        topTalkers: Array.from({ length: 9 }, (_, i) => ({ name: `User${i}`, count: 10 })),
      },
    });
    expect(tooManyTalkers.ok).toBe(false);
    if (!tooManyTalkers.ok) {
      expect(tooManyTalkers.errors.some((e) => e.path === "stats.topTalkers")).toBe(true);
    }

    const tooManyEmoji = validateWrappedInput({
      ...minimalValid,
      stats: {
        topEmoji: Array.from({ length: 4 }, (_, i) => ({ emoji: `🔥${i}`, count: 5 })),
      },
    });
    expect(tooManyEmoji.ok).toBe(false);
    if (!tooManyEmoji.ok) {
      expect(tooManyEmoji.errors.some((e) => e.path === "stats.topEmoji")).toBe(true);
    }
  });

  it("validates PunObject shape when provided", () => {
    const badPun = validateWrappedInput({
      ...minimalValid,
      meta: {
        ...minimalValid.meta,
        titlePun: { text: "", meanings: ["only one"] },
      },
    });
    expect(badPun.ok).toBe(false);
    if (!badPun.ok) {
      const paths = badPun.errors.map((e) => e.path);
      expect(paths).toContain("meta.titlePun.text");
      expect(paths).toContain("meta.titlePun.meanings");
    }
  });

  it("validates toasts and verse when provided", () => {
    const badExtras = validateWrappedInput({
      ...minimalValid,
      toasts: { individual: [{ name: "Sam", toast: "" }], group: "" },
      verse: { stanzas: [{ lines: [] }] },
    });
    expect(badExtras.ok).toBe(false);
    if (!badExtras.ok) {
      const paths = badExtras.errors.map((e) => e.path);
      expect(paths).toContain("toasts.individual[0].toast");
      expect(paths).toContain("toasts.group");
      expect(paths).toContain("verse.stanzas[0].lines");
    }
  });
});
