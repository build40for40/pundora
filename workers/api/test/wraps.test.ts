import { describe, expect, it } from "vitest";
import { handleRequest } from "../src/index.js";
import { ImportError, parseWhatsApp } from "../src/parse.js";
import { isNoGo } from "../src/gate.js";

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
  it("rejects non exports and short chats", () => {
    expect(() => parseWhatsApp("hello there\nthis is a recipe")).toThrow(ImportError);
    expect(() => parseWhatsApp("12/11/2026, 09:07 - A: hi\n12/11/2026, 09:08 - B: hi\n12/11/2026, 09:09 - A: hi")).toThrow(/Not enough/);
    expect(() => parseWhatsApp("   ")).toThrow(ImportError);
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

  it("returns import errors with a code", async () => {
    const res = await post("/pundora/api/v1/generate", { text: "not a chat at all" }, env);
    expect(res.status).toBe(400);
    expect(((await res.json()) as { code: string }).code).toBe("not_whatsapp");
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
    expect(url).toBe(`${BASE.replace(/\/api\/v1$/, "")}/s/${id}`);

    // The share link and the old /r/ link serve the same page.
    const shared = await call(`/pundora/s/${id}`, {}, env);
    expect(shared.status).toBe(200);
    expect(await shared.text()).toContain("Keep unwrapping");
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
    // Once deleted, the share link falls through to the story player, which does not know it either.
    expect((await call(`/pundora/s/${id}`, {}, env)).status).toBe(404);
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
