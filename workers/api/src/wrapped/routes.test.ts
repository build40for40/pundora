import { describe, expect, it } from "vitest";
import { handleRequest } from "../index.js";
import { handleWrappedRequest } from "./routes.js";
import type { KvStoreLike } from "./store.js";
import type { CreateWrappedResult, WrappedDeck, WrappedInput } from "./types.js";

const call = (path: string, init?: RequestInit) =>
  handleRequest(new Request(`https://build40for40.com${path}`, init), {});

function sampleInput(): WrappedInput {
  return {
    meta: {
      chatTitle: "Thursday Shippers",
      dateRange: "Oct–Dec 2026",
      windowNote: "8 weeks of chat",
      chilli: 2,
      roomContext: "Playful builders with dry humour",
      titlePun: null,
    },
    stats: {
      totalMessages: 1420,
      memberCount: 18,
      busiestDay: "Fri 13 Nov",
      topTalkers: [
        { name: "Sam", count: 394 },
        { name: "Alex", count: 281 },
        { name: "Priya", count: 219 },
      ],
      hourlyCounts: [
        4, 2, 1, 0, 0, 2, 12, 48, 95, 160, 145, 120, 110, 105, 130, 150, 180, 140, 90, 75, 85, 92,
        55, 19,
      ],
      topEmoji: [
        { emoji: "🔥", count: 91 },
        { emoji: "😂", count: 78 },
        { emoji: "🙌", count: 64 },
      ],
    },
    stories: [
      {
        id: "s1",
        beat: "moments",
        signal: "spike",
        headlineStat: "Fri 13 Nov — busiest day",
        story:
          "Microsoft went down across Europe and half the group suddenly discovered the outdoors.",
        people: [{ name: "Sam", archetype: "The Instigator" }],
        quotes: ["Anyone else actually looking out a window today?"],
        pun: null,
        emoji: "🪟",
        mood: "electric",
      },
      {
        id: "s2",
        beat: "big_picture",
        headlineStat: "1,420 messages",
        story: "Eight weeks of late-night prototypes and surprisingly civil debates.",
        pun: {
          text: "Ship happens — mostly on Fridays at 4:59pm.",
          meanings: ["Deploying code releases", "Everyday chaos"],
          why: "Plays on software shipping and a classic phrase.",
        },
        emoji: "🚢",
        mood: "playful",
      },
    ],
    toasts: {
      individual: [
        {
          name: "Priya",
          archetype: "The Strategist",
          toast: "Priya, turning 60-message spirals into three crisp bullets.",
        },
      ],
      group: "To shipping ugly v1s before lunch.",
    },
    verse: {
      title: "Eight Weeks in the Chat",
      stanzas: [
        {
          lines: [
            "When **Windows** went dark on a Friday in fall,",
            "We stepped from the screen and discovered it all.",
          ],
        },
      ],
    },
  };
}

describe("wrapped routes", () => {
  it("creates a wrapped deck, retrieves it via JSON API, and renders the 9:16 HTML player", async () => {
    const createRes = await call("/pundora/api/v1/wrapped", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(sampleInput()),
    });

    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as CreateWrappedResult;

    expect(created.id).toBeTruthy();
    expect(created.url).toBe(`https://build40for40.com/pundora/s/${created.id}`);
    expect(created.cardCount).toBe(created.deck.cards.length);
    expect(created.punStats.prefilled).toBe(1);
    expect(created.punStats.requested).toBe(2);
    expect(created.punStats.succeeded).toBe(2);
    expect(created.punStats.fallback).toBe(0);

    // Retrieve stored deck JSON
    const getApiRes = await call(`/pundora/api/v1/wrapped/${created.id}`);
    expect(getApiRes.status).toBe(200);
    const fetchedDeck = (await getApiRes.json()) as WrappedDeck;
    expect(fetchedDeck).toEqual(created.deck);

    // Render shareable 9:16 HTML player
    const htmlRes = await call(`/pundora/s/${created.id}`);
    expect(htmlRes.status).toBe(200);
    expect(htmlRes.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
    expect(htmlRes.headers.get("Cache-Control")).toBe("private, max-age=300");

    const html = await htmlRes.text();
    expect(html).toContain("<!DOCTYPE html>");
    expect(html).toContain("Thursday Shippers");
    expect(html).toContain("<svg");
    expect(html).toContain("Top talkers");
    expect(html).toContain("Peak chat hour");
    expect(html).toContain("Ship happens — mostly on Fridays at 4:59pm.");
    expect(html).toContain("When Microsoft crashed, everyone finally opened a real Window.");
  });

  it("returns 400 on malformed JSON", async () => {
    const res = await call("/pundora/api/v1/wrapped", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{not valid json",
    });

    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("invalid_json");
  });

  it("returns 400 with structured field errors on invalid schema", async () => {
    const res = await call("/pundora/api/v1/wrapped", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        meta: { chatTitle: "", dateRange: "2026", chilli: 9 },
        stories: [],
      }),
    });

    expect(res.status).toBe(400);
    const body = (await res.json()) as {
      error: string;
      errors: { path: string; message: string }[];
    };
    expect(body.error).toBe("validation_error");
    expect(Array.isArray(body.errors)).toBe(true);
    expect(body.errors.length).toBeGreaterThan(0);
    expect(body.errors.some((e) => e.path === "meta.chatTitle")).toBe(true);
    expect(body.errors.some((e) => e.path === "stories")).toBe(true);
  });

  it("returns 404 JSON for missing wrapped API id and 404 HTML for missing story id", async () => {
    const apiRes = await call("/pundora/api/v1/wrapped/does-not-exist");
    expect(apiRes.status).toBe(404);
    expect(await apiRes.json()).toEqual({ error: "not_found" });

    const htmlRes = await call("/pundora/s/does-not-exist");
    expect(htmlRes.status).toBe(404);
    expect(htmlRes.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
    const html = await htmlRes.text();
    expect(html).toContain("<!DOCTYPE html>");
    expect(html).toContain("Story not found");
  });

  it("renders the Product Builders demo deck on GET /pundora/s/demo", async () => {
    const res = await call("/pundora/s/demo");
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
    expect(res.headers.get("Cache-Control")).toBe("no-store");

    const html = await res.text();
    expect(html).toContain("<!DOCTYPE html>");
    expect(html).toContain("Product Builders");
    expect(html).toContain("<svg");
    expect(html).toContain(
      "Eight weeks of constructive chaos — and not a single roadmap survived.",
    );
  });

  it("returns 405 Method Not Allowed with Allow headers on wrapped routes", async () => {
    const postOnly = await call("/pundora/api/v1/wrapped", { method: "GET" });
    expect(postOnly.status).toBe(405);
    expect(postOnly.headers.get("Allow")).toBe("POST");

    const getApiOnly = await call("/pundora/api/v1/wrapped/abc123", { method: "POST" });
    expect(getApiOnly.status).toBe(405);
    expect(getApiOnly.headers.get("Allow")).toBe("GET");

    const getDemoOnly = await call("/pundora/s/demo", { method: "POST" });
    expect(getDemoOnly.status).toBe(405);
    expect(getDemoOnly.headers.get("Allow")).toBe("GET");

    const getStoryOnly = await call("/pundora/s/abc123", { method: "DELETE" });
    expect(getStoryOnly.status).toBe(405);
    expect(getStoryOnly.headers.get("Allow")).toBe("GET");
  });

  it("keeps existing GET /pundora/api/v1/greeting working", async () => {
    const res = await call("/pundora/api/v1/greeting");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ message: "The Worker says hi" });
  });

  it("uses RECAPS_KV and PUBLIC_BASE_URL when bound on env", async () => {
    const backing = new Map<string, string>();
    const kv: KvStoreLike = {
      get: (async (key: string) => backing.get(key) ?? null) as KvStoreLike["get"],
      put: (async (key: string, value: string) => {
        backing.set(key, value);
      }) as KvStoreLike["put"],
    };

    const env = {
      RECAPS_KV: kv,
      PUBLIC_BASE_URL: "https://example.test/",
    };

    const postRes = await handleWrappedRequest(
      new Request("http://localhost:8787/pundora/api/v1/wrapped", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sampleInput()),
      }),
      env,
      { generateId: () => "kv-test-id" },
    );

    expect(postRes?.status).toBe(201);
    const created = (await postRes!.json()) as CreateWrappedResult;
    expect(created.id).toBe("kv-test-id");
    expect(created.url).toBe("https://example.test/pundora/s/kv-test-id");
    expect(backing.has("recap:kv-test-id")).toBe(true);

    const getRes = await handleWrappedRequest(
      new Request("http://localhost:8787/pundora/api/v1/wrapped/kv-test-id"),
      env,
    );
    expect(getRes?.status).toBe(200);
    expect(await getRes!.json()).toEqual(created.deck);
  });
});
