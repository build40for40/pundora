import { describe, expect, it, vi } from "vitest";
import { HttpPunClient, StubPunClient } from "./pun-client.js";

describe("HttpPunClient", () => {
  it("POSTs { text, chilli, context } and parses valid pun response", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json({
        pun: "  When Microsoft crashed, we opened a real Window.  ",
        meanings: ["Windows OS", "Glass window"],
        why: "Double meaning on Window.",
      }),
    );

    const client = new HttpPunClient({
      url: "https://example.test/pundora/api/v1/pun",
      timeoutMs: 5000,
      fetchImpl: fetchMock,
      headers: { "X-Test": "1" },
    });

    const res = await client.generatePun({
      text: "Microsoft went down across Europe",
      chilli: 2,
      context: "Product builders chat",
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://example.test/pundora/api/v1/pun");
    expect(init?.method).toBe("POST");
    expect(init?.headers).toMatchObject({
      "Content-Type": "application/json",
      "X-Test": "1",
    });
    expect(JSON.parse(init?.body as string)).toEqual({
      text: "Microsoft went down across Europe",
      chilli: 2,
      context: "Product builders chat",
    });
    expect(init?.signal).toBeInstanceOf(AbortSignal);

    expect(res).toEqual({
      pun: "When Microsoft crashed, we opened a real Window.",
      meanings: ["Windows OS", "Glass window"],
      why: "Double meaning on Window.",
    });
  });

  it("throws on non-2xx HTTP status", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response("upstream error", { status: 502 }),
    );

    const client = new HttpPunClient({
      url: "https://example.test/pundora/api/v1/pun",
      fetchImpl: fetchMock,
    });

    await expect(client.generatePun({ text: "hello", chilli: 1 })).rejects.toThrow("HTTP 502");
  });

  it("throws on malformed JSON payload", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json({ pun: "Only text, missing meanings" }),
    );

    const client = new HttpPunClient({
      url: "https://example.test/pundora/api/v1/pun",
      fetchImpl: fetchMock,
    });

    await expect(client.generatePun({ text: "hello", chilli: 1 })).rejects.toThrow(
      "invalid response payload",
    );
  });

  it("propagates caller AbortSignal", async () => {
    const controller = new AbortController();
    controller.abort(new Error("cancelled by caller"));

    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (_input, init) => {
      if (init?.signal?.aborted) {
        throw init.signal.reason ?? new Error("aborted");
      }
      return Response.json({ pun: "ok", meanings: ["a", "b"], why: "c" });
    });

    const client = new HttpPunClient({
      url: "https://example.test/pundora/api/v1/pun",
      fetchImpl: fetchMock,
    });

    await expect(
      client.generatePun({ text: "hello", chilli: 1 }, controller.signal),
    ).rejects.toThrow("cancelled by caller");
  });

  it("does not bind `this` to the HttpPunClient instance when invoking fetchImpl (avoids workerd Illegal invocation)", async () => {
    let observedThis: unknown = "unset";
    async function strictFetch(this: unknown): Promise<Response> {
      observedThis = this;
      return Response.json({ pun: "ok", meanings: ["a", "b"], why: "c" });
    }

    const client = new HttpPunClient({
      url: "https://example.test/pundora/api/v1/pun",
      fetchImpl: strictFetch as unknown as typeof fetch,
    });

    await client.generatePun({ text: "hello", chilli: 1 });
    expect(observedThis).toBeUndefined();
  });
});

describe("StubPunClient", () => {
  it("is deterministic for identical inputs", async () => {
    const client = new StubPunClient();
    const first = await client.generatePun({ text: "Random Tuesday lunch debate", chilli: 2 });
    const second = await client.generatePun({ text: "Random Tuesday lunch debate", chilli: 2 });
    expect(first).toEqual(second);
    expect(first.pun.length).toBeGreaterThan(0);
    expect(first.meanings).toHaveLength(2);
    expect(first.why.length).toBeGreaterThan(0);
  });

  it("matches curated keywords like Microsoft outage", async () => {
    const client = new StubPunClient();
    const res = await client.generatePun({
      text: "Microsoft went down across Europe",
      chilli: 2,
    });
    expect(res.pun).toContain("Window");
    expect(res.meanings).toHaveLength(2);
  });

  it("rejects immediately when passed an already-aborted signal", async () => {
    const client = new StubPunClient();
    const controller = new AbortController();
    controller.abort(new Error("stop"));

    await expect(
      client.generatePun({ text: "hello", chilli: 1 }, controller.signal),
    ).rejects.toThrow("stop");
  });
});
