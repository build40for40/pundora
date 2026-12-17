import { describe, expect, it, vi } from "vitest";
import { buildCards, stories, type PunEngine } from "../src/cards.js";
import { handleRequest } from "../src/index.js";
import { ImportError, parseAny, parseDocument, parseWhatsApp } from "../src/parse.js";
import { computeStats } from "../src/stats.js";
import { isNoGo } from "../src/gate.js";
import { DEFAULT_DIALS } from "../src/types.js";

/** An in-memory stand-in for R2. */
function fakeBucket(): R2Bucket {
  const m = new Map<string, string>();
  return {
    put: async (k: string, v: string) => void m.set(k, v),
    get: async (k: string) => (m.has(k) ? { json: async () => JSON.parse(m.get(k)!) } : null),
    delete: async (k: string) => void m.delete(k),
  } as unknown as R2Bucket;
}

const CHAT = [
  '12/11/2026, 09:00 - Messages and calls are end-to-end encrypted.',
  '12/11/2026, 09:01 - Priya created group "Flat 4B (fake)"',
  "12/11/2026, 09:02 - Priya: Right. Bins. Whose turn is it please everyone",
  "12/11/2026, 09:07 - Dougal: Not mine, I did them last Tuesday and the Tuesday before",
  "12/11/2026, 10:14 - Marguerite: You did the recycling, that is not the same as the bins",
  "13/11/2026, 11:28 - Tobias: <Media omitted>",
  "13/11/2026, 11:35 - Priya: Tobias that is a photo of a pigeon\nit is a very big pigeon",
  "14/11/2026, 02:10 - Tobias: He is the real landlord of this building",
  "14/11/2026, 03:49 - Tobias: Thinking about the pigeon again honestly",
  "14/11/2026, 03:50 - Dougal: haha",
  "15/11/2026, 18:49 - Marguerite: Quiz tonight, team name suggestions please",
  "16/11/2026, 18:50 - Dougal: Nobody wants the rubbish but someone has to refuse",
  "17/11/2026, 19:10 - Priya: We had a ball though even if we lost by one point",
].join("\n");

const BASE = "https://example.test/pundora/api/v1";
const call = (path: string, init: RequestInit = {}, env = {}) =>
  handleRequest(new Request(`https://example.test${path}`, init), env);
const post = (path: string, body: unknown, env = {}, headers: Record<string, string> = {}) =>
  call(path, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) }, env);

describe("parseWhatsApp", () => {
  it("parses Android lines, multi-line messages, media and the group name", () => {
    const p = parseWhatsApp(CHAT);
    expect(p.chatName).toBe("Flat 4B (fake)");
    expect(p.participants).toEqual(["Priya", "Dougal", "Marguerite", "Tobias"]);
    expect(p.messages.find((m) => m.media)?.speaker).toBe("Tobias");
    expect(p.messages.find((m) => m.speaker === "Priya" && m.text.includes("pigeon"))?.text).toContain("\nit is a very big pigeon");
  });
  it("parses iOS lines with seconds and brackets", () => {
    const ios = Array.from({ length: 9 }, (_, i) => `[12/11/2026, 21:0${i}:11] Ann: line ${i}`).join("\n");
    expect(parseWhatsApp(ios).messages).toHaveLength(9);
  });
  it("rejects short chats", () => {
    expect(() => parseWhatsApp("hello there\nthis is a recipe")).toThrow(ImportError);
    expect(() => parseWhatsApp("12/11/2026, 09:07 - A: hi\n12/11/2026, 09:08 - B: hi\n12/11/2026, 09:09 - A: hi")).toThrow(/Not enough/);
    expect(() => parseWhatsApp("   ")).toThrow(ImportError);
  });
});

const NOTION = `# Flat wiki

> Made up for testing.

## Bins

The bins go out on Tuesday night and the recycling goes out on Thursday. Nobody wants to take out the rubbish, but the rota says someone has to.

- [ ] Dougal: Tuesday
- [x] Priya: last Thursday

## Sourdough

The starter lives on the top shelf and is fed every morning. It has been proving for fourteen hours, which is longer than any of us has proved anything.
`;

const NOTES = `Standup notes, invented.

The deploy pipeline broke right before lunch again. Jo said the cache was the problem, and then said it was not, and then went to find a sandwich.

Marguerite will write up the retro. She has promised it will be short and has not promised it will be good. The dashboard is still red.

Next week: fix the cache, or at least stop blaming it.`;

describe("documents", () => {
  it("splits Markdown by headings and trims the furniture", () => {
    const d = parseDocument(NOTION);
    expect(d.kind).toBe("document");
    expect(d.participants).toEqual([]);
    expect(d.sections!.map((x) => x.title)).toEqual(["Flat wiki", "Bins", "Sourdough"]);
    expect(d.sections!.some((x) => x.title === "Bins")).toBe(true);
    expect(d.messages.every((m) => m.speaker === "")).toBe(true);
    expect(d.messages.find((m) => m.text.startsWith("Dougal: Tuesday Priya: last Thursday"))).toBeTruthy();
    expect(d.messages.some((m) => m.text.includes("[ ]") || m.text.includes("- "))).toBe(false);
  });
  it("splits plain text by paragraphs", () => {
    const d = parseAny(NOTES);
    expect(d.kind).toBe("document");
    expect(d.messages).toHaveLength(4);
  });
  it("keeps a WhatsApp export a chat", () => {
    expect(parseAny(CHAT).kind).toBe("chat");
  });
  it("keeps the empty, too short and too long errors", () => {
    expect(() => parseAny("  \n ")).toThrow(/Empty/);
    expect(() => parseAny("A few words only.")).toThrow(/Not enough/);
    expect(() => parseAny("word ".repeat(100_000))).toThrow(/Too much/);
  });

  const env = { ENGINE: "mock", RECAPS: fakeBucket() };
  it("makes a wrap from a document: text stats, real quotes, no persona", async () => {
    for (const text of [NOTION, NOTES, `# Garden club minutes\n\n${NOTES}\n\n# Seed swap\n\n${NOTION}`]) {
      const res = await post("/pundora/api/v1/generate", { text, chatName: "Notes" }, env);
      expect(res.status).toBe(200);
      const body = (await res.json()) as { cards: any[]; people: string[] };
      expect(body.people).toEqual([]);
      const kinds = body.cards.map((c) => c.kind);
      expect(kinds[0]).toBe("cover");
      expect(kinds).toContain("pun");
      expect(kinds).not.toContain("persona");
      expect(kinds.at(-1)).toBe("share");
      expect(body.cards[0].label).toBe("words");
      expect(body.cards.at(-1).tiles.map((t: any) => t.label)).toContain("topics");
      for (const c of body.cards.filter((c) => c.kind === "pun")) {
        expect(text).toContain(c.quote.text);
        expect(c.quote.speaker).toBe("");
      }
      for (let i = 1; i < body.cards.length; i++) expect(body.cards[i].colour).not.toBe(body.cards[i - 1].colour);
    }
  });
  it("answers an empty or tiny document with a code", async () => {
    const a = await post("/pundora/api/v1/generate", { text: "   " }, env);
    expect(((await a.json()) as { code: string }).code).toBe("empty");
    const b = await post("/pundora/api/v1/generate", { text: "Hello." }, env);
    expect(((await b.json()) as { code: string }).code).toBe("too_short");
  });
});

describe("the no-go gate", () => {
  it("stops grief and illness, lets bins through", () => {
    expect(isNoGo("after the funeral")).toBe(true);
    expect(isNoGo("his cancer scan")).toBe(true);
    expect(isNoGo("whose turn for the bins")).toBe(false);
  });
});

describe("wrap loop", () => {
  const env = { ENGINE: "mock", RECAPS: fakeBucket() };

  it("generates cover, pun, persona and share cards with a real quote and no stored chat", async () => {
    const res = await post("/pundora/api/v1/generate", { text: CHAT, dials: { cheek: 3 } }, env);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { cards: any[]; dials: any; engine: string; chatName: string };
    expect(body.engine).toBe("mock");
    expect(body.chatName).toBe("Flat 4B (fake)");
    expect(body.dials.cheek).toBe(3);
    const kinds = body.cards.map((c) => c.kind);
    expect(kinds[0]).toBe("cover");
    expect(kinds.at(-1)).toBe("share");
    expect(kinds).toContain("pun");
    expect(body.cards.find((c) => c.kind === "persona").persona.archetype).toBe("The Night Owl");
    for (let i = 1; i < body.cards.length; i++) expect(body.cards[i].colour).not.toBe(body.cards[i - 1].colour);
    for (const c of body.cards.filter((c) => c.kind === "pun")) {
      expect(CHAT).toContain(c.quote.text);
      expect(c.punchline.split(/\s+/).length).toBeLessThanOrEqual(12);
    }
  });

  it("returns import errors with a code (not enough to work with)", async () => {
    const res = await post("/pundora/api/v1/generate", { text: "not a chat at all" }, env);
    expect(res.status).toBe(400);
    expect(((await res.json()) as { code: string }).code).toBe("too_short");
  });

  it("503s without an engine", async () => {
    const res = await post("/pundora/api/v1/generate", { text: CHAT }, {});
    expect(res.status).toBe(503);
  });

  it("publishes, serves the viewer, takes the best groan once, and deletes", async () => {
    const gen = (await (await post("/pundora/api/v1/generate", { text: CHAT }, env)).json()) as { cards: any[] };
    const pub = await post("/pundora/api/v1/publish", { cards: gen.cards, chatName: "Flat 4B (fake)", path: "lucky", preset: "Hot", signals: { shareOpened: true } }, env);
    expect(pub.status).toBe(200);
    const { id, url, deleteToken } = (await pub.json()) as { id: string; url: string; deleteToken: string };
    expect(id.length).toBeGreaterThanOrEqual(20);
    expect(url).toBe(`${BASE}/r/${id}`);

    const page = await call(`/pundora/api/v1/r/${id}`, {}, env);
    expect(page.status).toBe(200);
    expect(page.headers.get("x-robots-tag")).toContain("noindex");
    const text = await page.text();
    expect(text).toContain("Keep unwrapping");
    expect(text).toContain("Wrap your own chat");
    expect(text).toContain("noindex");

    const pun = gen.cards.find((c) => c.kind === "pun");
    const noAuth = await post(`/pundora/api/v1/recaps/${id}/feedback`, { bestGroan: pun.id }, env);
    expect(noAuth.status).toBe(403);
    const fb = await post(`/pundora/api/v1/recaps/${id}/feedback`, { bestGroan: pun.id }, env, { "x-delete-token": deleteToken });
    expect(fb.status).toBe(200);

    const wrongDelete = await call(`/pundora/api/v1/recaps/${id}`, { method: "DELETE", headers: { "x-delete-token": "nope" } }, env);
    expect(wrongDelete.status).toBe(403);
    const del = await call(`/pundora/api/v1/recaps/${id}`, { method: "DELETE", headers: { "x-delete-token": deleteToken } }, env);
    expect(del.status).toBe(200);
    const gone = await call(`/pundora/api/v1/r/${id}`, {}, env);
    expect(gone.status).toBe(404);
    expect(await gone.text()).toContain("gone");
  });

  it("refuses cards that trip the gate or break the limits", async () => {
    const bad = [{ id: "pun1", kind: "pun", colour: "custard", punchline: "Sorry about the funeral jokes", alt: "x" }, { id: "share", kind: "share", colour: "paper", alt: "x" }];
    expect((await post("/pundora/api/v1/publish", { cards: bad }, env)).status).toBe(400);
  });

  it("says storage is missing instead of failing when there is no bucket", async () => {
    expect((await post("/pundora/api/v1/publish", { cards: [] }, { ENGINE: "mock" })).status).toBe(503);
  });
});

describe("stories and pun card resilience", () => {
  it("centers story excerpts around the chosen quote even when a window starts with a huge message", () => {
    const lines: string[] = [];
    // Window 0 starts with a >950-char pasted essay, then has normal chat + a good quote later.
    lines.push(`12/11/2026, 09:00 - Sam: ${"long pasted itinerary ".repeat(60)}`);
    for (let i = 1; i <= 40; i++) {
      lines.push(`12/11/2026, 09:${String(i % 60).padStart(2, "0")} - Alex: short msg ${i}`);
    }
    // Include a long URL (should be skipped in favour of a real conversational quote).
    lines.push(
      "12/11/2026, 10:00 - Sam: https://example.com/some/very/long/tracking/link/that/is/over/one/hundred/characters/long/xyz1234567890"
    );
    const realQuote = "Nobody told me the Sunday roast potatoes were a competitive sport in this house";
    lines.push(`12/11/2026, 10:01 - Priya: ${realQuote}`);
    for (let i = 1; i <= 40; i++) {
      lines.push(`13/11/2026, 11:${String(i % 60).padStart(2, "0")} - Alex: afternoon update ${i}`);
    }
    const chat = parseWhatsApp(lines.join("\n"));
    const picks = stories(chat);
    expect(picks.length).toBeGreaterThanOrEqual(2);
    for (const pick of picks) {
      expect(pick.text.length).toBeGreaterThan(0);
      expect(pick.text.length).toBeLessThanOrEqual(950);
      expect(pick.text).toContain(pick.quote.text);
    }
    expect(picks.some((p) => p.quote.text === realQuote)).toBe(true);
  });

  it("retries once with a 12-word nudge when a pun exceeds MAX_PUN_WORDS", async () => {
    const chat = parseWhatsApp(CHAT);
    const stats = computeStats(chat);
    const calls: Array<{ seed: number; context?: string }> = [];
    const engine: PunEngine = {
      async pun(_text, _dials, seed, context) {
        calls.push({ seed, context });
        if (!context) {
          // 15 words — over the 12-word brand limit
          return {
            pun: "Feeding an army with three kilos of spuds means Sunday lunch is basically a MASH.",
            meanings: ["Mashed potatoes", "MASH military hospital"],
            why: "Mash bridges potatoes and the sitcom.",
          };
        }
        // 8 words — within the 12-word brand limit
        return {
          pun: "Three kilos of spuds? Sunday lunch is MASH.",
          meanings: ["Mashed potatoes", "MASH military hospital"],
          why: "Mash bridges potatoes and the sitcom.",
        };
      },
    };

    const cards = await buildCards(chat, stats, "Flat 4B", DEFAULT_DIALS, engine);
    const punCards = cards.filter((c) => c.kind === "pun");
    expect(punCards.length).toBeGreaterThan(0);
    expect(calls.some((c) => c.context?.includes("12 words or fewer"))).toBe(true);
  });

  it("drops persistently over-length puns and logs diagnostics without chat content", async () => {
    const chat = parseWhatsApp(CHAT);
    const stats = computeStats(chat);
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const engine: PunEngine = {
        async pun() {
          return {
            pun: "This pun is deliberately way too long to fit inside twelve words on any card at all.",
            meanings: ["Meaning A", "Meaning B"],
            why: "Too long.",
          };
        },
      };
      const cards = await buildCards(chat, stats, "Flat 4B", DEFAULT_DIALS, engine);
      expect(cards.filter((c) => c.kind === "pun")).toHaveLength(0);
      expect(warnSpy).toHaveBeenCalled();
      const logged = warnSpy.mock.calls.map((c) => String(c[0])).join("\n");
      expect(logged).toContain("pun_story_dropped");
      expect(logged).toContain("too_long");
      // Never log chat content or pun text.
      expect(logged).not.toContain("pigeon");
      expect(logged).not.toContain("deliberately");
    } finally {
      warnSpy.mockRestore();
    }
  });
});
