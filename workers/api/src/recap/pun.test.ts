import { describe, expect, it, vi } from "vitest";
import { DEFAULT_OPENAI_MODEL, MAX_CONTEXT_LENGTH, MAX_TEXT_LENGTH } from "../types.js";
import { Card614PunClient, MockCard614PunClient } from "./pun.ts";

function extractTag(content: string, tag: string): string | null {
  const match = content.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`));
  return match ? match[1] : null;
}

describe("Card614PunClient", () => {
  it("calls OpenAI via generatePunWithOpenAI and returns { pun, meanings, why }", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  pun: "Everyone argued about the bins, so Sam had to refuse.",
                  meanings: [
                    "Refuse: household rubbish",
                    "Refuse: to decline to take the bins out",
                  ],
                  why: "'Refuse' bridges both the bin waste and Sam declining the chore.",
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );

    const client = new Card614PunClient({
      apiKey: "test-key",
      fetchImpl: fetchMock,
    });

    const res = await client.generatePun({
      text: "Nobody in the flat took the bins out for three weeks.",
      chilli: 2,
      context: "Housemates group chat.",
      quotes: ["Not my turn", "I did it in March"],
    });

    expect(res).toEqual({
      pun: "Everyone argued about the bins, so Sam had to refuse.",
      meanings: [
        "Refuse: household rubbish",
        "Refuse: to decline to take the bins out",
      ],
      why: "'Refuse' bridges both the bin waste and Sam declining the chore.",
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://api.openai.com/v1/chat/completions");
    expect(init?.method).toBe("POST");
    expect((init?.headers as Record<string, string>).authorization).toBe("Bearer test-key");

    const body = JSON.parse(String(init?.body)) as {
      model: string;
      messages: Array<{ role: string; content: string }>;
    };
    expect(body.model).toBe(DEFAULT_OPENAI_MODEL);
    const userPrompt = body.messages[1]!.content;
    expect(extractTag(userPrompt, "chilli_level")).toContain("2 - Playful & Cheeky");
    expect(extractTag(userPrompt, "room_context")).toBe("Housemates group chat.");
    const inputText = extractTag(userPrompt, "input_text");
    expect(inputText).toContain("Nobody in the flat took the bins out for three weeks.");
    expect(inputText).toContain('"Not my turn"');
    expect(inputText).toContain('"I did it in March"');
  });

  it("uses custom model when provided and omits empty context", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  pun: "The sourdough debate had a lot of dough to prove.",
                  meanings: ["Prove: bread rising", "Prove: win an argument"],
                  why: "'Prove' works for both baking and arguing.",
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );

    const client = new Card614PunClient({
      apiKey: "test-key",
      model: "gpt-custom-test",
      fetchImpl: fetchMock,
    });

    await client.generatePun({
      text: "Ben spent four hours arguing about sourdough.",
      chilli: 1,
      context: "   ",
    });

    const [, init] = fetchMock.mock.calls[0]!;
    const body = JSON.parse(String(init?.body)) as {
      model: string;
      messages: Array<{ role: string; content: string }>;
    };
    expect(body.model).toBe("gpt-custom-test");
    expect(extractTag(body.messages[1]!.content, "room_context")).toBeNull();
  });

  it("truncates long text, quotes, and context safely to MAX_TEXT_LENGTH and MAX_CONTEXT_LENGTH", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  pun: "Long story short, it was a tall tale.",
                  meanings: ["Tall: physically high", "Tall tale: exaggerated story"],
                  why: "'Tall' plays on both length and exaggeration.",
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );

    const client = new Card614PunClient({
      apiKey: "test-key",
      fetchImpl: fetchMock,
    });

    const longText = "a".repeat(MAX_TEXT_LENGTH + 400);
    const longContext = "b".repeat(MAX_CONTEXT_LENGTH + 200);
    const res = await client.generatePun({
      text: longText,
      chilli: 0,
      context: longContext,
      quotes: ["q".repeat(500)],
    });

    expect(res).not.toBeNull();
    const [, init] = fetchMock.mock.calls[0]!;
    const body = JSON.parse(String(init?.body)) as {
      messages: Array<{ role: string; content: string }>;
    };
    const userPrompt = body.messages[1]!.content;
    const sentText = extractTag(userPrompt, "input_text");
    const sentContext = extractTag(userPrompt, "room_context");

    expect(sentText).not.toBeNull();
    expect(sentContext).not.toBeNull();
    expect(sentText!.length).toBeLessThanOrEqual(MAX_TEXT_LENGTH);
    expect(sentContext!.length).toBeLessThanOrEqual(MAX_CONTEXT_LENGTH);
    expect(sentText!.endsWith("…")).toBe(true);
    expect(sentContext!.endsWith("…")).toBe(true);
  });

  it("returns null without calling fetch when text is blank", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    const client = new Card614PunClient({
      apiKey: "test-key",
      fetchImpl: fetchMock,
    });

    const res = await client.generatePun({ text: "   ", chilli: 1 });
    expect(res).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("MockCard614PunClient", () => {
  it("returns valid puns deterministically", async () => {
    const client = new MockCard614PunClient();
    const req = {
      text: "Everyone skipped Tuesday pub quiz again.",
      chilli: 1 as const,
      context: "Workmates chat",
      quotes: ["Next week for sure"],
    };

    const first = await client.generatePun(req);
    const second = await client.generatePun(req);

    expect(first).not.toBeNull();
    expect(first).toEqual(second);
    expect(first!.pun.trim().length).toBeGreaterThan(0);
    expect(first!.meanings).toHaveLength(2);
    expect(first!.meanings[0].length).toBeGreaterThan(0);
    expect(first!.meanings[1].length).toBeGreaterThan(0);
    expect(first!.why.trim().length).toBeGreaterThan(0);
  });

  it("respects the optional seed deterministically", async () => {
    const req = { text: "Same story text", chilli: 2 as const };
    const a = await new MockCard614PunClient(0).generatePun(req);
    const b = await new MockCard614PunClient(1).generatePun(req);
    const aAgain = await new MockCard614PunClient(0).generatePun(req);

    expect(a).toEqual(aAgain);
    expect(a).not.toEqual(b);
  });
});
