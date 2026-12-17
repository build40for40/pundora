import { describe, expect, it, vi } from "vitest";
import { parsePunJson } from "../src/claude.js";
import { handleRequest } from "../src/index.js";
import { buildPunSystemPrompt, buildPunUserPrompt, PROMPT_VERSION } from "../src/prompt.js";
import { PROMPT_V03_VERSION, PUN_CORE_V03 } from "../src/prompt-v03.js";
import { MAX_TEXT_LENGTH } from "../src/types.js";

function makeRequest(
  path: string,
  options: { method?: string; body?: unknown; rawBody?: string } = {}
): Request {
  const method = options.method ?? "POST";
  const init: RequestInit = {
    method,
    headers: { "content-type": "application/json" },
  };
  if (options.rawBody !== undefined) {
    init.body = options.rawBody;
  } else if (options.body !== undefined) {
    init.body = JSON.stringify(options.body);
  }
  return new Request(`https://build40for40.com${path}`, init);
}

describe("pundora-api prompt", () => {
  it("uses the single shared PUN_CORE_V03 prompt with the 12-word cap", () => {
    const system = buildPunSystemPrompt();
    expect(PROMPT_VERSION).toBe(PROMPT_V03_VERSION);
    expect(system.startsWith(PUN_CORE_V03)).toBe(true);
    expect(system).toContain("One word, two meanings, two clues.");
    expect(system).toContain("12 words or fewer");
    expect(system).toContain("Return ONLY valid JSON");
  });

  it("includes chilli level, optional context, 12-word cap, and input text in user prompt", () => {
    const prompt = buildPunUserPrompt({
      text: "Jo spent all morning on her sourdough starter while we argued over shipping the release.",
      chilli: 2,
      context: "Work Slack with close teammates",
    });
    expect(prompt).toContain("2 - Playful & Cheeky");
    expect(prompt).toContain("Work Slack with close teammates");
    expect(prompt).toContain("sourdough starter");
    expect(prompt).toContain("12 words or fewer");
  });
});

describe("parsePunJson", () => {
  it("parses raw JSON and strips markdown code fences", () => {
    const fenced = [
      "```json",
      JSON.stringify({
        pun: "Maybe give the release another night to prove itself.",
        meanings: [
          "Bread dough resting and rising before baking",
          "Software demonstrating readiness before launch",
        ],
        why: "'Prove' bridges sourdough baking and convincing a sceptical team.",
      }),
      "```",
    ].join("\n");

    const parsed = parsePunJson(fenced);
    expect(parsed.pun).toBe(
      "Maybe give the release another night to prove itself."
    );
    expect(parsed.meanings).toHaveLength(2);
    expect(parsed.why).toContain("Prove");
  });

  it("strips trailing commentary after a JSON object", () => {
    const trailing =
      JSON.stringify({
        pun: "Give the release another night to prove itself.",
        meanings: ["Bread dough resting", "Software demonstrating readiness"],
        why: "'Prove' bridges baking and software.",
      }) + "\n\nHope this lands!";
    const parsed = parsePunJson(trailing);
    expect(parsed.pun).toBe("Give the release another night to prove itself.");
  });

  it("rejects malformed payloads or wrong meanings count", () => {
    expect(() => parsePunJson("not json")).toThrow("invalid JSON");
    expect(() =>
      parsePunJson(JSON.stringify({ pun: "hi", meanings: ["only one"], why: "x" }))
    ).toThrow("exactly two");
  });
});

describe("POST /pundora/api/v1/pun", () => {
  it("returns 204 on OPTIONS preflight", async () => {
    const res = await handleRequest(
      makeRequest("/pundora/api/v1/pun", { method: "OPTIONS" }),
      {}
    );
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
  });

  it("returns health status on GET /pundora/api/v1/health", async () => {
    const res = await handleRequest(
      makeRequest("/pundora/api/v1/health", { method: "GET" }),
      { OPENAI_API_KEY: "test-key" }
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.ok).toBe(true);
    expect(body.configured).toBe(true);
  });

  it("returns 405 for non-POST on /pundora/api/v1/pun", async () => {
    const res = await handleRequest(
      makeRequest("/pundora/api/v1/pun", { method: "GET" }),
      { OPENAI_API_KEY: "test-key" }
    );
    expect(res.status).toBe(405);
  });

  it("returns 404 for unknown routes", async () => {
    const res = await handleRequest(
      makeRequest("/pundora/api/v1/nope", { method: "GET" }),
      {}
    );
    expect(res.status).toBe(404);
  });

  it("rejects invalid JSON, empty text, over-length text, and bad chilli with 400", async () => {
    const env = { OPENAI_API_KEY: "test-key" };

    const badJson = await handleRequest(
      makeRequest("/pundora/api/v1/pun", { rawBody: "{broken" }),
      env
    );
    expect(badJson.status).toBe(400);

    const emptyText = await handleRequest(
      makeRequest("/pundora/api/v1/pun", { body: { text: "   ", chilli: 1 } }),
      env
    );
    expect(emptyText.status).toBe(400);

    const tooLong = await handleRequest(
      makeRequest("/pundora/api/v1/pun", {
        body: { text: "a".repeat(MAX_TEXT_LENGTH + 1), chilli: 1 },
      }),
      env
    );
    expect(tooLong.status).toBe(400);

    const badChilli = await handleRequest(
      makeRequest("/pundora/api/v1/pun", {
        body: { text: "We need more coffee.", chilli: 4 },
      }),
      env
    );
    expect(badChilli.status).toBe(400);
  });

  it("returns a canned pun from the mock engine with no key", async () => {
    const res = await handleRequest(
      makeRequest("/pundora/api/v1/pun", {
        body: { text: "Our deploy pipeline broke right before lunch.", chilli: 1 },
      }),
      { ENGINE: "mock" }
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { pun: string; meanings: string[] };
    expect(body.pun.length).toBeGreaterThan(0);
    expect(body.meanings).toHaveLength(2);
  });

  it("returns 503 when OPENAI_API_KEY is not configured", async () => {
    const res = await handleRequest(
      makeRequest("/pundora/api/v1/pun", {
        body: { text: "Our deploy pipeline broke right before lunch.", chilli: 1 },
      }),
      {}
    );
    expect(res.status).toBe(503);
    const body = (await res.json()) as { error: string };
    expect(body.error).toContain("OPENAI_API_KEY");
  });

  it("calls OpenAI and returns { pun, meanings, why } on valid input", async () => {
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  pun: "Sounds like your sprint backlog is really piling up—time to clear the deck.",
                  meanings: [
                    "Clearing software work items from a sprint board",
                    "Clearing a ship's deck before rough seas",
                  ],
                  why: "'Clear the deck' bridges naval preparation with trimming an overloaded backlog.",
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      )
    );

    const res = await handleRequest(
      makeRequest("/pundora/api/v1/pun", {
        body: {
          text: "Our sprint backlog has 47 tickets and nobody wants to triage before Friday.",
          chilli: 1,
          context: "Engineering standup",
        },
      }),
      { OPENAI_API_KEY: "sk-openai-mock", OPENAI_MODEL: "gpt-6.3-astra" },
      { fetchImpl: mockFetch }
    );

    expect(res.status).toBe(200);
    expect(mockFetch).toHaveBeenCalledTimes(1);

    const [calledUrl, calledInit] = mockFetch.mock.calls[0]!;
    expect(calledUrl).toBe("https://api.openai.com/v1/chat/completions");
    const sentPayload = JSON.parse(String(calledInit?.body)) as {
      model: string;
      messages: Array<{ role: string; content: string }>;
    };
    expect(sentPayload.model).toBe("gpt-6.3-astra");
    expect(sentPayload.messages[0]?.role).toBe("system");
    expect(sentPayload.messages[0]?.content.startsWith(PUN_CORE_V03)).toBe(true);
    expect(sentPayload.messages[1]?.role).toBe("user");
    expect(sentPayload.messages[1]?.content).toContain("Engineering standup");

    const body = (await res.json()) as {
      pun: string;
      meanings: [string, string];
      why: string;
    };
    expect(body.pun).toContain("clear the deck");
    expect(body.meanings).toHaveLength(2);
    expect(body.why).toBeTruthy();
  });

  it("returns 502 when OpenAI returns an upstream error", async () => {
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({ error: { message: "Overloaded" } }),
        { status: 529, headers: { "content-type": "application/json" } }
      )
    );

    const res = await handleRequest(
      makeRequest("/pundora/api/v1/pun", {
        body: { text: "The kettle broke in the office kitchen.", chilli: 0 },
      }),
      { OPENAI_API_KEY: "sk-openai-mock" },
      { fetchImpl: mockFetch }
    );

    expect(res.status).toBe(502);
    const body = (await res.json()) as { error: string };
    expect(body.error).toContain("Overloaded");
  });
});
