import { describe, expect, it, vi } from "vitest";
import { handleRequest } from "../index.js";
import type { ApiEnv } from "../types.js";
import { R2RecapStore, type R2BucketLike } from "./store.js";
import { buildDemoDeck } from "./fixtures.js";

function createMockR2Bucket(): R2BucketLike & { objects: Map<string, string> } {
  const objects = new Map<string, string>();
  return {
    objects,
    async put(key: string, value: string) {
      objects.set(key, value);
    },
    async get(key: string) {
      const value = objects.get(key);
      if (value === undefined) return null;
      return {
        async text() {
          return value;
        },
      };
    },
  };
}

const SAMPLE_WHATSAPP_CHAT = [
  "12/11/2026, 00:15 - Sam Smith: Anyone still awake shipping builds? 🔥",
  "12/11/2026, 00:17 - Sam Smith: I accidentally deployed to prod before coffee 😂",
  "12/11/2026, 09:01 - Priya Patel: haha classic Sam, did it pass CI at least?",
  "12/11/2026, 09:05 - Alex Jones: <Media omitted>",
  "12/11/2026, 09:10 - Sam Smith: Every single green tick, pure magic 🔥",
  "12/11/2026, 14:22 - Priya Patel: Let us book Thursday pints this week for real",
  "12/11/2026, 14:24 - Alex Jones: lol we have said that fourteen Thursdays in a row 😂",
  "12/11/2026, 18:45 - Sam Smith: Also sorry to hear about Dave's funeral last week",
  "12/11/2026, 21:10 - Priya Patel: Shipped the new onboarding flow and hit 100 signups! 🚀",
  "12/11/2026, 21:12 - Alex Jones: Huge win, drinks are definitely on us tonight 🔥",
].join("\n");

describe("Wrapped end-to-end integration (Card 616 ingest + Card 614 pun engine + R2 + Card 615 renderer)", () => {
  it("wires POST /wrapped directly to Card 614 ClaudePunClient and persists to R2 RECAPS", async () => {
    const r2 = createMockR2Bucket();
    const openaiFetch = vi.fn<typeof fetch>().mockImplementation(async (input) => {
      expect(String(input)).toBe("https://api.openai.com/v1/chat/completions");
      return Response.json({
        choices: [
          {
            message: {
              content: JSON.stringify({
                pun: "We shipped so fast we left the dock in our wake.",
                meanings: ["Shipping software", "Launching a boat from a dock"],
                why: "Plays on 'shipped' as both software deployment and sailing.",
              }),
            },
          },
        ],
      });
    });

    const env: ApiEnv = {
      OPENAI_API_KEY: "test-key",
      RECAPS: r2 as unknown as R2Bucket,
      PUBLIC_BASE: "https://build40for40.com/pundora/api/v1",
    };

    const postRes = await handleRequest(
      new Request("https://internal.test/pundora/api/v1/wrapped", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          meta: {
            chatTitle: "Launch Crew",
            dateRange: "Nov 2026",
            chilli: 2,
            roomContext: "Founders group",
            titlePun: null,
          },
          stories: [
            {
              id: "s1",
              beat: "moments",
              story: "Priya shipped the onboarding flow and hit 100 signups.",
              pun: null,
            },
          ],
        }),
      }),
      env,
      { fetchImpl: openaiFetch },
    );

    expect(postRes.status).toBe(201);
    const created = (await postRes.json()) as {
      id: string;
      url: string;
      punStats: { requested: number; succeeded: number; fallback: number };
    };
    expect(created.url).toBe(`https://build40for40.com/pundora/s/${created.id}`);
    expect(created.punStats.requested).toBe(2);
    expect(created.punStats.succeeded).toBe(2);
    expect(created.punStats.fallback).toBe(0);
    expect(openaiFetch).toHaveBeenCalledTimes(2);
    expect(r2.objects.has(`wrapped/${created.id}.json`)).toBe(true);

    // Fetch the rendered 9:16 story player from R2
    const htmlRes = await handleRequest(
      new Request(`https://build40for40.com/pundora/s/${created.id}`),
      env,
      { fetchImpl: openaiFetch },
    );
    expect(htmlRes.status).toBe(200);
    const html = await htmlRes.text();
    expect(html).toContain("Launch Crew");
    expect(html).toContain("We shipped so fast we left the dock in our wake.");
  });

  it("wires POST /wrapped/from-chat end-to-end: WhatsApp parse -> gate -> Card 614 mock engine -> R2 -> /pundora/s/:id", async () => {
    const r2 = createMockR2Bucket();
    const env: ApiEnv = {
      ENGINE: "mock",
      RECAPS: r2 as unknown as R2Bucket,
    };

    const postRes = await handleRequest(
      new Request("https://build40for40.com/pundora/api/v1/wrapped/from-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: SAMPLE_WHATSAPP_CHAT,
          chatName: "Builders Night Shift",
          chilli: 2,
          roomContext: "Close mates building apps",
        }),
      }),
      env,
    );

    expect(postRes.status).toBe(201);
    const created = (await postRes.json()) as {
      id: string;
      url: string;
      cardCount: number;
      punStats: { requested: number; succeeded: number; fallback: number };
      deck: { cards: Array<{ type: string; story?: string }> };
    };

    expect(created.url).toBe(`https://build40for40.com/pundora/s/${created.id}`);
    expect(created.punStats.requested).toBeGreaterThanOrEqual(2);
    expect(created.punStats.succeeded).toBe(created.punStats.requested);
    expect(created.punStats.fallback).toBe(0);

    // Verify no-go content ("funeral") and surnames ("Smith", "Patel", "Jones") were scrubbed
    const serializedDeck = JSON.stringify(created.deck);
    expect(serializedDeck).not.toContain("funeral");
    expect(serializedDeck).not.toContain("Smith");
    expect(serializedDeck).not.toContain("Patel");
    expect(serializedDeck).not.toContain("Jones");

    // Verify rendered HTML includes charts, first names, and puns
    const htmlRes = await handleRequest(
      new Request(`https://build40for40.com/pundora/s/${created.id}`),
      env,
    );
    expect(htmlRes.status).toBe(200);
    const html = await htmlRes.text();
    expect(html).toContain("Builders Night Shift");
    expect(html).toContain("<svg");
    expect(html).toContain("Sam");
    expect(html).not.toContain("funeral");
  });

  it("enforces TTL expiration in R2RecapStore", async () => {
    const r2 = createMockR2Bucket();
    let now = 1_700_000_000_000;
    const store = new R2RecapStore(r2, () => now);
    const deck = buildDemoDeck();

    await store.put("ttl-test", deck, 60);
    expect(await store.get("ttl-test")).not.toBeNull();

    now += 61_000;
    expect(await store.get("ttl-test")).toBeNull();
  });
});
