import { buildCards, checkCards } from "./cards.js";
import { pickEngine } from "./engine.js";
import { ImportError, parseWhatsApp } from "./parse.js";
import { computeStats } from "./stats.js";
import { randomToken, sha256, Store, type FeedbackRecord } from "./store.js";
import { DEFAULT_DIALS, type ApiEnv, type Card, type Dials } from "./types.js";
import { gonePage, viewerPage } from "./viewer.js";

export const MAX_CHAT_CHARS = 2_000_000;

type Json = (body: unknown, status: number, headers?: Record<string, string>) => Response;
export interface WrapDeps {
  json: Json;
  baseUrl: string; // e.g. https://host/pundora/api/v1
  fetchImpl?: typeof fetch;
}

function readDials(v: unknown): Dials {
  const d = { ...DEFAULT_DIALS };
  if (v && typeof v === "object") {
    for (const k of Object.keys(d) as (keyof Dials)[]) {
      const n = (v as Record<string, unknown>)[k];
      if (typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= 4) d[k] = n;
    }
  }
  return d;
}

const html = (body: string, status: number) =>
  new Response(body, {
    status,
    headers: { "content-type": "text/html; charset=utf-8", "x-robots-tag": "noindex, nofollow", "cache-control": "no-store" },
  });

async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const b = await request.json();
    return b && typeof b === "object" && !Array.isArray(b) ? (b as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Returns a response if the path is one of ours, otherwise null. */
/** Share links live at /pundora/s/:id, next to the story player. The API base is that path plus /api/v1. */
export function siteBase(apiBase: string): string {
  return apiBase.replace(/\/api\/v1\/?$/, "");
}

/**
 * GET /pundora/s/:id for a published recap. Returns null when the id is not one
 * of ours (or there is no store), so the story player can try it next.
 */
export async function serveSharedRecap(request: Request, path: string, env: ApiEnv): Promise<Response | null> {
  const m = /^\/pundora\/s\/([\w-]{10,64})$/.exec(path);
  if (!m || request.method !== "GET" || !env.RECAPS) return null;
  const rec = await new Store(env.RECAPS).getRecap(m[1]!);
  if (!rec) return null;
  return html(viewerPage(rec.chatName, rec.cards), 200);
}

export async function handleWraps(
  request: Request,
  path: string,
  base: string,
  env: ApiEnv,
  deps: WrapDeps
): Promise<Response | null> {
  const rel = path.startsWith(base) ? path.slice(base.length) : null;
  if (rel === null) return null;
  const { json } = deps;

  if (rel === "/generate") {
    if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405, { Allow: "POST" });
    const body = await readJson(request);
    if (!body) return json({ error: "Invalid JSON body." }, 400);
    if (typeof body.text !== "string") return json({ error: "'text' must be a string.", code: "empty" }, 400);
    if (body.text.length > MAX_CHAT_CHARS) return json({ error: "Too much chat.", code: "too_long" }, 400);
    const engine = pickEngine(env, deps.fetchImpl);
    if (!engine) return json({ error: "Pun engine is not configured yet (ANTHROPIC_API_KEY secret is not set)." }, 503);
    let chat;
    try {
      chat = parseWhatsApp(body.text);
    } catch (e) {
      if (e instanceof ImportError) return json({ error: e.message, code: e.code }, 400);
      throw e;
    }
    // The chat itself is never stored or logged: it lives only in this request.
    const dials = readDials(body.dials);
    const stats = computeStats(chat);
    const chatName =
      (typeof body.chatName === "string" && body.chatName.trim().slice(0, 80)) || chat.chatName || "Your chat";
    const cards = await buildCards(chat, stats, chatName, dials, engine.engine);
    return json({ chatName, dials, promptVersion: engine.promptVersion, engine: engine.name, people: chat.participants, cards }, 200);
  }

  // The viewer's own pictures, logos and fonts, so the page needs nothing from outside.
  const asset = /^\/viewer\/((?:img|fonts)\/[\w.-]+)$/.exec(rel);
  if (asset) {
    if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405, { Allow: "GET" });
    if (!env.ASSETS) return json({ error: "not_found" }, 404);
    const res = await env.ASSETS.fetch(new Request(new URL(`/${asset[1]}`, request.url)));
    if (!res.ok) return json({ error: "not_found" }, 404);
    const headers = new Headers(res.headers);
    headers.set("Cache-Control", "public, max-age=86400");
    return new Response(res.body, { status: 200, headers });
  }

  const store = env.RECAPS ? new Store(env.RECAPS) : null;
  const needsStore = rel === "/publish" || rel.startsWith("/r/") || rel.startsWith("/recaps/");
  if (!needsStore) return null;
  if (!store) return json({ error: "Recap storage is not set up yet." }, 503);

  if (rel === "/publish") {
    if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405, { Allow: "POST" });
    const body = await readJson(request);
    if (!body) return json({ error: "Invalid JSON body." }, 400);
    const cards = checkCards(body.cards);
    if (!cards) return json({ error: "Those cards do not check out." }, 400);
    const chatName = typeof body.chatName === "string" ? body.chatName.slice(0, 80) : "Your chat";
    const id = randomToken(16);
    const deleteToken = randomToken(24);
    const createdAt = new Date().toISOString();
    await store.putRecap({ id, createdAt, deleteHash: await sha256(deleteToken), chatName, cards });
    const signals = body.signals && typeof body.signals === "object" ? (body.signals as Record<string, unknown>) : {};
    const fb: FeedbackRecord = {
      id,
      createdAt,
      promptVersion: typeof body.promptVersion === "string" ? body.promptVersion : "unknown",
      engine: typeof body.engine === "string" ? body.engine : "unknown",
      path: body.path === "edit" ? "edit" : "lucky",
      preset: typeof body.preset === "string" ? body.preset.slice(0, 20) : "Custom",
      dials: readDials(body.dials),
      signals,
      cards: cards.filter((c) => c.kind === "pun").map((c) => ({ id: c.id, kind: c.kind, punchline: c.punchline })),
      cardCount: cards.length,
    };
    await store.putFeedback(fb);
    return json({ id, url: `${siteBase(deps.baseUrl)}/s/${id}`, deleteToken }, 200);
  }

  const view = /^\/r\/([\w-]{10,64})$/.exec(rel);
  if (view) {
    if (request.method !== "GET") return json({ error: "method_not_allowed" }, 405, { Allow: "GET" });
    const rec = await store.getRecap(view[1]!);
    return rec ? html(viewerPage(rec.chatName, rec.cards), 200) : html(gonePage(), 404);
  }

  const recap = /^\/recaps\/([\w-]{10,64})(\/feedback)?$/.exec(rel);
  if (recap) {
    const id = recap[1]!;
    const rec = await store.getRecap(id);
    const token = request.headers.get("x-delete-token") ?? "";
    const authed = !!rec && !!token && (await sha256(token)) === rec.deleteHash;

    if (!recap[2]) {
      if (request.method !== "DELETE") return json({ error: "method_not_allowed" }, 405, { Allow: "DELETE" });
      // A recap that is already gone counts as deleted, so a repeat is harmless.
      if (!rec) return json({ ok: true }, 200);
      if (!authed) return json({ error: "forbidden" }, 403);
      await store.deleteRecap(id);
      const fb = await store.getFeedback(id);
      if (fb) {
        // Keep counts only: strip the card text.
        delete fb.cards;
        fb.deleted = true;
        await store.putFeedback(fb);
      }
      return json({ ok: true }, 200);
    }

    if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405, { Allow: "POST" });
    if (!rec) return json({ error: "gone" }, 404);
    if (!authed) return json({ error: "forbidden" }, 403);
    const body = await readJson(request);
    if (!body) return json({ error: "Invalid JSON body." }, 400);
    const fb = await store.getFeedback(id);
    if (!fb) return json({ error: "gone" }, 404);
    if (fb.bestGroanAnswered) return json({ ok: true }, 200); // Once per recap.
    const pick = typeof body.bestGroan === "string" ? body.bestGroan : null;
    const valid = rec.cards.some((c: Card) => c.id === pick && c.kind === "pun");
    fb.bestGroan = valid ? pick : null; // None, skip and back all write the same record.
    fb.bestGroanAnswered = true;
    if (body.signals && typeof body.signals === "object") Object.assign(fb.signals, body.signals);
    await store.putFeedback(fb);
    return json({ ok: true }, 200);
  }

  return null;
}
