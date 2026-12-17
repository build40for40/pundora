import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

const call = (path: string, init?: RequestInit) => exports.default.fetch(`https://build40for40.com${path}`, init);

describe("recap", async () => {
  const { buildFixtures } = await import("../evals/recap/fixtures/chats.ts");
  const fixture = buildFixtures()[3];
  const upload = (content: string | Blob, name = "chat.txt", extra: Record<string, string> = {}) => {
    const form = new FormData();
    form.set("file", typeof content === "string" ? new File([content], name) : content, name);
    for (const [k, v] of Object.entries(extra)) form.set(k, v);
    return call("/pundora/api/v1/recap", { method: "POST", body: form });
  };
  const poll = async (id: string) => {
    for (let i = 0; i < 100; i++) {
      const body = (await (await call(`/pundora/api/v1/recap/${id}`)).json()) as { status: string; stage?: string; recap?: Record<string, unknown> };
      if (body.status !== "working") return body;
      await new Promise((r) => setTimeout(r, 20));
    }
    throw new Error("still working");
  };

  it("takes an export, answers 202 with an id, and finishes the recap", async () => {
    const response = await upload(fixture.content, "football.txt", { group_name: "Thursday Five", dials: '{"cheek":1}', debug: "1" });
    expect(response.status).toBe(202);
    const { id } = (await response.json()) as { id: string };
    expect(id).toMatch(/^[A-Za-z0-9_-]{22}$/);
    const done = await poll(id);
    expect(done.status).toBe("done");
    expect(done.recap).toMatchObject({ group_name: "Thursday Five", period: { label: "the last eight weeks" } });
    expect((done.recap?.diagnostics as { licence: { cheek: number } }).licence.cheek).toBe(1);
  });

  it("rejects a file that isn't a chat, bad dials and a missing file", async () => {
    expect((await upload("shopping list: eggs")).status).toBe(400);
    expect((await upload(fixture.content, "chat.txt", { dials: '{"spice":3}' })).status).toBe(400);
    expect((await call("/pundora/api/v1/recap", { method: "POST", body: new FormData() })).status).toBe(400);
  });

  it("refuses exports over 20 MB", async () => {
    const big = new Blob([new Uint8Array(20 * 1024 * 1024 + 1)]);
    expect((await upload(big, "big.txt")).status).toBe(413);
  });

  it("404s an unknown or malformed id and only allows the right methods", async () => {
    expect((await call("/pundora/api/v1/recap/AAAAAAAAAAAAAAAAAAAAAA")).status).toBe(404);
    expect((await call("/pundora/api/v1/recap/nope")).status).toBe(404);
    expect((await call("/pundora/api/v1/recap")).status).toBe(405);
  });

  it("answers 503 while the Anthropic key is missing", async () => {
    const worker = (await import("../src/index.ts")).default;
    const { env } = await import("cloudflare:workers");
    const form = new FormData();
    form.set("file", new File([fixture.content], "chat.txt"));
    const request = new Request("https://build40for40.com/pundora/api/v1/recap", { method: "POST", body: form });
    const response = await worker.fetch(request as never, { ...env, ANTHROPIC_API_KEY: "", RECAP_MODEL: "claude" });
    expect(response.status).toBe(503);
  });
});
