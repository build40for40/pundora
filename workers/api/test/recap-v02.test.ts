import { describe, expect, it } from "vitest";
import { parseRecapJson, statsForPrompt, generateRecapWithClaude } from "../src/recap-v02.js";
import { buildRecapSystemPrompt, formatConversation, PROMPT_V02_VERSION } from "../src/prompt-v02.js";
import type { ChatMessage } from "../src/parse.js";
import type { Stats } from "../src/stats.js";

const msgs: ChatMessage[] = [
  { id: "m1", speaker: "Dougal", text: "Nobody wants the rubbish but someone has to refuse", date: "2026-01-01", hour: 20, media: false },
  { id: "m2", speaker: "Priya", text: "haha true", date: "2026-01-01", hour: 20, media: false },
  { id: "m3", speaker: "Priya", text: "[photo]", date: "2026-01-01", hour: 21, media: true },
];
const stats: Stats = {
  total: 3,
  people: 2,
  media: 1,
  busiestHour: 20,
  perPerson: [
    { name: "Dougal", posts: 1, night: 0, media: 0, links: 0, laughsReceived: 1, repliesReceived: 1 },
    { name: "Priya", posts: 2, night: 0, media: 1, links: 0, laughsReceived: 0, repliesReceived: 0 },
  ],
};

const good = {
  room_card: { licence: { appetite: 2, cheek: 1, innuendo: 0, groan: 3, reach: 9 } },
  sections: [
    { id: 1, status: "open" },
    { id: 2, status: "closed" },
  ],
  puns: [
    {
      section_id: 1,
      message_id: "m1",
      card: {
        kicker: "The bin saga",
        setup: "Who takes the bins out.",
        punchline: "Someone has to refuse.",
        reveal: { a: { label: "Waste", words: ["rubbish"] }, b: { label: "Say no", words: ["wants"] }, pivot: "refuse" },
        alt_text: "A pun about bins.",
      },
    },
    { section_id: 1, message_id: "m99", card: { punchline: "Ghost id.", kicker: "x", setup: "y", reveal: { a: { label: "a" }, b: { label: "b" }, pivot: "p" } } },
    { section_id: 2, message_id: "m2", card: { punchline: "Closed one.", kicker: "x", setup: "y", reveal: { a: { label: "a" }, b: { label: "b" }, pivot: "p" } } },
    { section_id: 1, message_id: "m2", card: { punchline: "one two three four five six seven eight nine ten eleven twelve thirteen", kicker: "x", setup: "y", reveal: { a: { label: "a" }, b: { label: "b" }, pivot: "p" } } },
  ],
  cover: { title: "Flat 4B, bins at dawn", subtitle: "A very small war" },
  persona: { archetype: "The Joker", person: "Dougal", story: "One laugh, all his.", toast: "Keep them coming.", evidence: ["m1", "m77"] },
};

describe("prompt v0.2 (draft)", () => {
  it("keeps Nic's v0.1 text and adds the card, cover and persona parts", () => {
    const p = buildRecapSystemPrompt();
    expect(PROMPT_V02_VERSION).toBe("v0.2-draft");
    expect(p).toContain("No-go rules (override every dial)");
    expect(p).toContain("The Night Owl");
    expect(p).toContain('"cover"');
  });

  it("formats the chat with message ids and skips media", () => {
    expect(formatConversation(msgs)).toBe("[m1] Dougal: Nobody wants the rubbish but someone has to refuse\n[m2] Priya: haha true");
  });

  it("drops puns with unknown ids, in closed sections or over the word limit", () => {
    const r = parseRecapJson(JSON.stringify(good), msgs, stats);
    expect(r.puns.map((p) => p.punchline)).toEqual(["Someone has to refuse."]);
    expect(r.cover?.title).toBe("Flat 4B, bins at dawn");
    expect(r.licence?.reach).toBe(4);
  });

  it("keeps a persona only for a real speaker and a listed archetype, and real evidence ids", () => {
    const r = parseRecapJson(JSON.stringify(good), msgs, stats);
    expect(r.persona?.evidence).toEqual(["m1"]);
    const bad = { ...good, persona: { ...good.persona, person: "Nobody" } };
    expect(parseRecapJson(JSON.stringify(bad), msgs, stats).persona).toBeNull();
    const bad2 = { ...good, persona: { ...good.persona, archetype: "The Boss" } };
    expect(parseRecapJson(JSON.stringify(bad2), msgs, stats).persona).toBeNull();
  });

  it("copes with fences and rejects non-JSON", () => {
    expect(parseRecapJson("```json\n" + JSON.stringify(good) + "\n```", msgs, stats).puns).toHaveLength(1);
    expect(() => parseRecapJson("no json here", msgs, stats)).toThrow();
  });

  it("puts only counted facts in the stats block", () => {
    expect(statsForPrompt(stats)).toContain("Dougal: 1 posts, 0 after midnight");
  });

  it("calls the model once and parses the reply", async () => {
    let calls = 0;
    const fetchImpl = (async () => {
      calls++;
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(good) } }] }), { status: 200 });
    }) as unknown as typeof fetch;
    const r = await generateRecapWithClaude({
      apiKey: "test",
      model: "m",
      messages: msgs,
      stats,
      dials: { appetite: 2, cheek: 1, innuendo: 0, groan: 2, reach: 2 },
      chatName: "Flat 4B (fake)",
      fetchImpl,
    });
    expect(calls).toBe(1);
    expect(r.puns).toHaveLength(1);
  });
});
