import { describe, expect, it } from "vitest";
import { buildFixtures } from "../../evals/recap/fixtures/chats.ts";
import { ingest, normalise } from "./ingest.ts";
import { findCandidates } from "./signals.ts";
import { computeStats, laughterCounts, replyTargets, statNumbers } from "./stats.ts";
import type { RawMessage } from "./whatsapp.ts";

const raw = (minute: number, author: string, text: string, extra: Partial<RawMessage> = {}): RawMessage => ({
  date: new Date(Date.UTC(2026, 2, 10, 20, minute)),
  author,
  text,
  media: [],
  deleted: false,
  edited: false,
  ...extra,
});

describe("stats", () => {
  const { chat, period } = normalise(
    [
      raw(0, "Sam", "Who's coming to the quiz"),
      raw(1, "Priya", "Me"),
      raw(2, "Josh", "haha go on then"),
      raw(3, "Sam", "Brilliant, see you at 8"),
      raw(4, "Priya", "😂😂"),
      raw(30, "Josh", "", { media: [{ type: "image" }] }),
      raw(31, "Josh", "https://www.example.com/a", { media: [{ type: "link", name: "https://www.example.com/a" }] }),
      raw(32, "Sam", "Welcome to the group Kemi"),
      raw(60 * 5, "Kemi", "Thanks all", { date: new Date(Date.UTC(2026, 2, 11, 2, 10)) }),
    ],
    "whatsapp_android",
  );
  const stats = computeStats(chat, period);

  it("counts the group", () => {
    expect(stats).toMatchObject({
      total_messages: 9,
      active_people: 4,
      busiest_day: { date: "2026-03-10", count: 8 },
      busiest_hour: { hour: 20, count: 8 },
      media_count: 1,
      link_count: 1,
      top_domains: [{ domain: "example.com", count: 1 }],
    });
    expect(stats.top_emoji[0]).toEqual({ emoji: "😂", count: 2 });
  });

  it("counts people: replies, laughter, links, night posts and welcomes", () => {
    const by = Object.fromEntries(stats.people.map((p) => [p.name, p]));
    expect(by.Sam).toMatchObject({ messages: 3, share: 33, welcomes: 1 });
    expect(by.Sam.replies_received).toBe(2);
    expect(by.Josh).toMatchObject({ media: 1, links: 1 });
    expect(by.Kemi.night_posts).toBe(1);
    expect(by.Sam.laughter_received).toBe(1);
  });

  it("links replies and laughter to the message before", () => {
    expect(replyTargets(chat.messages).slice(0, 3)).toEqual([-1, 0, 1]);
    expect(laughterCounts(chat.messages)[3]).toBe(1);
  });

  it("lists every stat number for the checks", () => {
    const numbers = statNumbers(stats);
    expect(numbers.has(9)).toBe(true);
    expect(numbers.has(8)).toBe(true);
    expect(numbers.has(4321)).toBe(false);
  });
});

describe("candidate signals on the fixtures", () => {
  for (const f of buildFixtures()) {
    it(`${f.manifest.id}: finds the planted moments`, () => {
      const { chat, period, removed } = ingest(new TextEncoder().encode(f.content), f.manifest.file);
      expect(removed).toEqual([f.manifest.removed]);
      expect(period.full_year).toBe(f.manifest.full_year);
      const stats = computeStats(chat, period);
      expect(stats.total_messages).toBeGreaterThanOrEqual(300);
      expect(stats.total_messages).toBeLessThanOrEqual(800);
      const candidates = findCandidates(chat, stats);
      const text = (signal: string) => candidates.filter((c) => c.signal === signal).map((c) => `${c.summary} ${JSON.stringify(c.facts)}`.toLowerCase()).join("\n");

      const byName = (n: string) => f.manifest.signals.find((s) => s.name.startsWith(n))!;
      expect(text("spike")).toContain(stats.busiest_day.date);
      expect(byName("catchphrase").keywords.some((k) => text("catchphrase").includes(k))).toBe(true);
      expect(byName("plan").keywords.some((k) => text("unhappened_plan").includes(k))).toBe(true);
      expect(text("quiet_voice")).toMatch(/posts rarely \([1-3] messages?\)/);
      expect(text("habit")).toContain("between midnight and 5am");
      expect(text("charged")).toContain("ending in laughter");
    });
  }
});
