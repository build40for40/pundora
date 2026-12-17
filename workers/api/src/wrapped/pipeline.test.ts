import { describe, expect, it, vi } from "vitest";
import { buildDemoDeck } from "./fixtures.js";
import { createWrapped, DEFAULT_TTL_SECONDS, generateRecapId } from "./pipeline.js";
import { StubPunClient, type PunClient } from "./pun-client.js";
import { KvRecapStore, MemoryRecapStore, RECAP_KEY_PREFIX } from "./store.js";
import type { StoryCard, WrappedInput } from "./types.js";

describe("generateRecapId", () => {
  it("produces 128-bit URL-safe 22-char IDs", () => {
    const a = generateRecapId();
    const b = generateRecapId();
    expect(a).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(b).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(a).not.toBe(b);
  });
});

describe("RecapStore implementations", () => {
  it("MemoryRecapStore stores, retrieves, and expires decks after TTL", async () => {
    let nowMs = 1_000_000;
    const store = new MemoryRecapStore(() => nowMs);
    const deck = buildDemoDeck();

    await store.put("abc", deck, 60);
    expect(await store.get("abc")).toEqual(deck);

    nowMs += 59_999;
    expect(await store.get("abc")).toEqual(deck);

    nowMs += 1;
    expect(await store.get("abc")).toBeNull();
  });

  it("KvRecapStore uses recap: prefix and expirationTtl", async () => {
    const kvData = new Map<string, { value: string; ttl?: number }>();
    const mockKv = {
      put: vi.fn(async (key: string, value: string, opts?: { expirationTtl?: number }) => {
        kvData.set(key, { value, ttl: opts?.expirationTtl });
      }),
      get: vi.fn(async (key: string) => kvData.get(key)?.value ?? null),
    };

    const store = new KvRecapStore(mockKv as unknown as Pick<KVNamespace, "get" | "put">);
    const deck = buildDemoDeck();

    await store.put("xyz", deck, 120);
    expect(mockKv.put).toHaveBeenCalledWith(
      `${RECAP_KEY_PREFIX}xyz`,
      JSON.stringify(deck),
      { expirationTtl: 120 },
    );

    const loaded = await store.get("xyz");
    expect(loaded).toEqual(deck);
    expect(await store.get("missing")).toBeNull();

    // Corrupt JSON returns null instead of throwing
    kvData.set(`${RECAP_KEY_PREFIX}corrupt`, { value: "{not-json" });
    expect(await store.get("corrupt")).toBeNull();
  });
});

describe("createWrapped pipeline", () => {
  it("enriches unpunned items in parallel, orders stories by 5-beat arc, and persists deck", async () => {
    const store = new MemoryRecapStore();
    const punClient = new StubPunClient();
    const spy = vi.spyOn(punClient, "generatePun");

    const input: WrappedInput = {
      meta: {
        chatTitle: "Product Builders",
        dateRange: "Oct–Dec 2026",
        chilli: 2,
        roomContext: "Builders with dry humour",
        titlePun: null,
      },
      stats: {
        totalMessages: 500,
        memberCount: 25,
        busiestDay: "Fri 13 Nov",
        topTalkers: [
          { name: "Sam", count: 120 },
          { name: "Alex", count: 80 },
        ],
        hourlyCounts: [
          1, 0, 0, 0, 0, 0, 2, 10, 25, 40, 35, 30, 20, 18, 22, 28, 55, 48, 30, 20, 15, 12, 8, 4,
        ],
        topEmoji: [{ emoji: "🔥", count: 42 }],
      },
      stories: [
        {
          id: "look-1",
          beat: "look_ahead",
          story: "The LinkedIn ban we promised for next year.",
        },
        {
          id: "turn-1",
          beat: "turn",
          story: "A genuinely heartfelt goodbye to a teammate.",
          skipPun: true,
        },
        {
          id: "moments-1",
          beat: "moments",
          story: "Microsoft went down across Europe.",
          pun: {
            text: "Prefilled Window pun.",
            meanings: ["Windows OS", "Glass window"],
            why: "Already scored upstream.",
          },
        },
        {
          id: "big-1",
          beat: "big_picture",
          story: "Eight weeks of shipping.",
        },
        {
          id: "moments-2",
          beat: "moments",
          story: "Second moments story to verify stable ordering.",
        },
        {
          id: "people-1",
          beat: "people",
          story: "MOOOOOOOORNING every day at 8am.",
        },
      ],
      toasts: {
        individual: [{ name: "Sam", toast: "Cheers Sam!" }],
        group: "To 2027!",
      },
      verse: {
        title: "Recap Rhyme",
        stanzas: [{ lines: ["With **Windows** shut tight."] }],
      },
    };

    const fixedNow = new Date("2026-12-17T12:00:00.000Z");
    const result = await createWrapped(input, {
      punClient,
      store,
      baseUrl: "https://build40for40.com/",
      generateId: () => "fixed-id-123",
      now: () => fixedNow,
    });

    expect(result.id).toBe("fixed-id-123");
    expect(result.url).toBe("https://build40for40.com/pundora/s/fixed-id-123");
    expect(result.deck.createdAt).toBe("2026-12-17T12:00:00.000Z");

    // 1 titlePun + 4 unpunned stories (look-1, big-1, moments-2, people-1) = 5 requested
    // 1 prefilled (moments-1), 1 skipped (turn-1)
    expect(spy).toHaveBeenCalledTimes(5);
    expect(result.punStats).toEqual({
      requested: 5,
      succeeded: 5,
      fallback: 0,
      prefilled: 1,
    });

    // Card sequence: intro, top_talkers, busiest_hour, emoji_podium, 6 stories, toasts, verse = 12
    expect(result.cardCount).toBe(12);
    expect(result.deck.cards.map((c) => c.type)).toEqual([
      "intro",
      "top_talkers",
      "busiest_hour",
      "emoji_podium",
      "story",
      "story",
      "story",
      "story",
      "story",
      "story",
      "toasts",
      "verse",
    ]);

    // Verify busiest_hour peak calculation (hour 16 has 55)
    const busiestCard = result.deck.cards[2];
    expect(busiestCard.type).toBe("busiest_hour");
    if (busiestCard.type === "busiest_hour") {
      expect(busiestCard.peakHour).toBe(16);
      expect(busiestCard.peakCount).toBe(55);
    }

    // Verify 5-beat ordering and relative order preserved within "moments"
    const storyCards = result.deck.cards.filter((c): c is StoryCard => c.type === "story");
    expect(storyCards.map((s) => s.id)).toEqual([
      "big-1",
      "moments-1",
      "moments-2",
      "people-1",
      "turn-1",
      "look-1",
    ]);

    // Prefilled pun preserved, skipPun story stays null
    expect(storyCards.find((s) => s.id === "moments-1")?.pun?.text).toBe("Prefilled Window pun.");
    expect(storyCards.find((s) => s.id === "turn-1")?.pun).toBeNull();
    expect(result.deck.meta.titlePun?.text).toBeTruthy();

    // Persisted in store
    expect(await store.get("fixed-id-123")).toEqual(result.deck);
  });

  it("falls back gracefully when PunClient rejects (story first, pun second)", async () => {
    const store = new MemoryRecapStore();
    let callCount = 0;
    const flakyClient: PunClient = {
      async generatePun(req) {
        callCount++;
        if (req.text.includes("fails")) {
          throw new Error("Pun engine timeout");
        }
        return {
          pun: `Pun for ${req.text}`,
          meanings: ["Meaning A", "Meaning B"],
          why: "Works both ways.",
        };
      },
    };

    const input: WrappedInput = {
      meta: {
        chatTitle: "Flaky Test",
        dateRange: "2026",
        titlePun: { text: "Prefilled title pun" },
      },
      stories: [
        { id: "ok-story", beat: "moments", story: "This story succeeds." },
        { id: "fail-story", beat: "people", story: "This story fails." },
      ],
    };

    const result = await createWrapped(input, {
      punClient: flakyClient,
      store,
      baseUrl: "https://build40for40.com",
    });

    expect(callCount).toBe(2);
    expect(result.punStats).toEqual({
      requested: 2,
      succeeded: 1,
      fallback: 1,
      prefilled: 1,
    });

    // Only intro + 2 story cards (no optional stats, toasts, verse)
    expect(result.deck.cards.map((c) => c.type)).toEqual(["intro", "story", "story"]);

    const storyCards = result.deck.cards.filter((c): c is StoryCard => c.type === "story");
    expect(storyCards[0].pun?.text).toBe("Pun for This story succeeds.");
    expect(storyCards[1].pun).toBeNull();
  });

  it("passes default 30-day TTL when ttlSeconds is omitted", async () => {
    const putSpy = vi.fn(async () => {});
    const store = { put: putSpy, get: async () => null };

    await createWrapped(
      {
        meta: { chatTitle: "TTL Check", dateRange: "2026", titlePun: { text: "Hi" } },
        stories: [{ id: "s1", beat: "moments", story: "Test", skipPun: true }],
      },
      {
        punClient: new StubPunClient(),
        store,
        baseUrl: "https://build40for40.com",
        generateId: () => "ttl-id",
      },
    );

    expect(putSpy).toHaveBeenCalledWith("ttl-id", expect.any(Object), DEFAULT_TTL_SECONDS);
  });

  it("buildDemoDeck returns a complete 11-card demo deck", () => {
    const deck = buildDemoDeck();
    expect(deck.id).toBe("demo");
    expect(deck.meta.chatTitle).toBe("Product Builders");
    expect(deck.cards.map((c) => c.type)).toEqual([
      "intro",
      "top_talkers",
      "busiest_hour",
      "emoji_podium",
      "story",
      "story",
      "story",
      "story",
      "story",
      "toasts",
      "verse",
    ]);
  });
});
