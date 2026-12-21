import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

const call = (path: string, init?: RequestInit) => exports.default.fetch(`https://wrapsody.lol${path}`, init);

describe("recap", async () => {
  const { buildFixtures } = await import("../evals/recap/fixtures/chats.ts");
  const fixture = buildFixtures()[3];
  const upload = (content: string | Blob, name = "chat.txt", extra: Record<string, string> = {}) => {
    const form = new FormData();
    form.set("file", typeof content === "string" ? new File([content], name) : content, name);
    for (const [k, v] of Object.entries(extra)) form.set(k, v);
    return call("/api/v1/recap", { method: "POST", body: form });
  };
  const poll = async (id: string) => {
    for (let i = 0; i < 100; i++) {
      const body = (await (await call(`/api/v1/recap/${id}`)).json()) as {
        status: string;
        stage?: string;
        reading?: { messages: number; label: string };
        recap?: Record<string, unknown>;
        url?: string;
      };
      if (body.status !== "working") return body;
      await new Promise((r) => setTimeout(r, 20));
    }
    throw new Error("still working");
  };

  it("takes an export, answers 202 with an id, finishes the recap, and renders it at /s/:id", async () => {
    const response = await upload(fixture.content, "football.txt", { group_name: "Thursday Five", dials: '{"cheek":1}', debug: "1" });
    expect(response.status).toBe(202);
    const { id } = (await response.json()) as { id: string };
    expect(id).toMatch(/^[A-Za-z0-9_-]{22}$/);
    const done = await poll(id);
    expect(done.status).toBe("done");
    expect(done.url).toBe(`https://wrapsody.lol/api/v1/recap/${id}/view`);
    expect(done.reading).toEqual({ messages: expect.any(Number), label: "the last eight weeks" });
    expect(done.reading?.messages).toBeGreaterThan(100);
    expect(done.recap).toMatchObject({ group_name: "Thursday Five", period: { label: "the last eight weeks" } });
    expect((done.recap?.diagnostics as { licence: { cheek: number } }).licence.cheek).toBe(1);

    // Converged seam: the finished RecapJob renders directly in the Card 615 9:16 story player & JSON API
    const deckRes = await call(`/api/v1/wrapped/${id}`);
    expect(deckRes.status).toBe(200);
    const deck = (await deckRes.json()) as { id: string; meta: { chatTitle: string }; cards: Array<{ type: string }> };
    expect(deck.id).toBe(id);
    expect(deck.meta.chatTitle).toBe("Thursday Five");
    expect(deck.cards.some((c) => c.type === "top_talkers")).toBe(true);
    expect(deck.cards.some((c) => c.type === "story")).toBe(true);

    const storyRes = await call(`/s/${id}`);
    expect(storyRes.status).toBe(200);
    expect(storyRes.headers.get("content-type")).toContain("text/html");
    const html = await storyRes.text();
    expect(html).toContain("Thursday Five");
    expect(html).toContain("<svg");
    const preview = await call(`/api/v1/recap/${id}/view`);
    expect(preview.status).toBe(200);
    const previewHtml = await preview.text();
    expect(previewHtml).toContain("Mute music");
    expect(previewHtml).toContain("wrapsody-jingle.mp3");
    expect(previewHtml).toContain("story-deck");
  });

  it("hands the finished recap to the app as cards, and they publish", async () => {
    const { id } = (await (await upload(fixture.content, "football.txt", { group_name: "Thursday Five" })).json()) as { id: string };
    const early = await call(`/api/v1/recap/${id}/cards`);
    expect([409, 200]).toContain(early.status);
    await poll(id);
    const res = await call(`/api/v1/recap/${id}/cards`);
    expect(res.status).toBe(200);
    const g = (await res.json()) as { chatName: string; engine: string; promptVersion: string; cards: { kind: string; id: string }[] };
    expect(g.chatName).toBe("Thursday Five");
    expect(g.promptVersion).toBe("story-engine-v2");
    expect(g.cards[0]!.kind).toBe("story");
    expect(g.cards.at(-1)!.kind).toBe("poem");
    expect(g.cards.length).toBeGreaterThan(4);
    expect(g.cards.length).toBeLessThanOrEqual(10);
    expect(g.cards.some((card) => card.kind === "pun")).toBe(false);
    const pub = await call("/api/v1/publish", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ cards: g.cards, chatName: g.chatName }),
    });
    // Storage is not bound in this test environment, so a 503 is the other honest answer.
    expect([200, 503]).toContain(pub.status);
    if (pub.status === 400) throw new Error("the app's cards did not pass the publish check");
    expect((await call("/api/v1/recap/AAAAAAAAAAAAAAAAAAAAAA/cards")).status).toBe(404);
  });

  it("records every stage for the debugger, and keeps nothing for a job that wasn't started with debug", async () => {
    const { id } = (await (await upload(fixture.content, "football.txt", { debug: "1" })).json()) as { id: string };
    await poll(id);
    const res = await call(`/api/v1/recap/${id}/trace`);
    expect(res.status).toBe(200);
    const t = (await res.json()) as { status: string; events: { n: number; kind: string; stage: string; ms: number; input: unknown; output?: unknown }[] };
    expect(t.status).toBe("done");
    const stages = new Set(t.events.map((e) => e.stage));
    expect([...stages]).toEqual(["room_profile", "story_miner", "composer", "safety"]);
    expect(t.events.every((e) => typeof e.ms === "number" && e.input !== undefined && e.output !== undefined)).toBe(true);
    expect(t.events.map((e) => e.n)).toEqual([...t.events.map((e) => e.n)].sort((a, b) => a - b));

    const page = await call(`/api/v1/recap/${id}/debug`);
    expect(page.status).toBe(200);
    expect(page.headers.get("content-type")).toContain("text/html");
    const html = await page.text();
    expect(html).toContain("Engine debugger");
    expect(html).toContain("Reading the room");
    expect(html).toContain("The app keeps up to ten cards and pairs toasts.");
    expect(html).not.toContain('http-equiv="refresh"');

    const plain = (await (await upload(fixture.content, "football.txt")).json()) as { id: string };
    await poll(plain.id);
    const none = (await (await call(`/api/v1/recap/${plain.id}/trace`)).json()) as { events: unknown[] };
    expect(none.events).toEqual([]);
  });

  it("hides the debugger when RECAP_DEBUG is not on", async () => {
    const worker = (await import("../src/index.ts")).default;
    const { env } = await import("cloudflare:workers");
    const response = await worker.fetch(new Request("https://wrapsody.lol/api/v1/recap/AAAAAAAAAAAAAAAAAAAAAA/debug") as never, { ...env, RECAP_DEBUG: "false" });
    expect(response.status).toBe(404);
  });

  it("rejects a file that isn't a chat, bad dials and a missing file", async () => {
    expect((await upload("shopping list: eggs")).status).toBe(400);
    expect((await upload(fixture.content, "chat.txt", { dials: '{"spice":3}' })).status).toBe(400);
    expect((await call("/api/v1/recap", { method: "POST", body: new FormData() })).status).toBe(400);
  });

  it("refuses exports over 20 MB", async () => {
    const big = new Blob([new Uint8Array(20 * 1024 * 1024 + 1)]);
    expect((await upload(big, "big.txt")).status).toBe(413);
  });

  it("404s an unknown or malformed id and only allows the right methods", async () => {
    expect((await call("/api/v1/recap/AAAAAAAAAAAAAAAAAAAAAA")).status).toBe(404);
    expect((await call("/api/v1/recap/nope")).status).toBe(404);
    expect((await call("/api/v1/recap")).status).toBe(405);
  });

  it("answers 503 while the Anthropic key is missing", async () => {
    const worker = (await import("../src/index.ts")).default;
    const { env } = await import("cloudflare:workers");
    const form = new FormData();
    form.set("file", new File([fixture.content], "chat.txt"));
    const request = new Request("https://wrapsody.lol/api/v1/recap", { method: "POST", body: form });
    const response = await worker.fetch(request as never, { ...env, ANTHROPIC_API_KEY: "", RECAP_MODEL: "claude" });
    expect(response.status).toBe(503);
  });
});

describe("recap preview", () => {
  it("shows the numbers and the read of the group on the status, from the engine's own early output", async () => {
    const { buildFixtures } = await import("../evals/recap/fixtures/chats.ts");
    const form = new FormData();
    form.set("file", new File([buildFixtures()[3].content], "chat.txt"), "chat.txt");
    const { id } = (await (await exports.default.fetch("https://wrapsody.lol/api/v1/recap", { method: "POST", body: form })).json()) as { id: string };
    let body: { status: string; preview?: { numbers?: { messages: number; topTalkers: { name: string }[]; busiestHour: number }; vibe?: { line: string }; stories?: { text: string; quote?: string }[] } } = { status: "working" };
    for (let i = 0; i < 100 && body.status === "working"; i++) {
      body = await (await exports.default.fetch(`https://wrapsody.lol/api/v1/recap/${id}`)).json();
      await new Promise((r) => setTimeout(r, 20));
    }
    expect(body.status).toBe("done");
    expect(body.preview?.numbers?.messages).toBeGreaterThan(100);
    expect(body.preview?.numbers?.topTalkers.length).toBeGreaterThan(0);
    expect(body.preview?.numbers?.busiestHour).toBeGreaterThanOrEqual(0);
    expect(body.preview?.vibe?.line).toBeTruthy();
    expect(body.preview?.stories?.length).toBeGreaterThan(0);
    expect(body.preview?.stories?.[0]?.text).toBeTruthy();
  });
});
