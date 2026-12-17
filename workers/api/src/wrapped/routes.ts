import { ImportError } from "../parse.js";
import type { JobState } from "../recap/job.ts";
import type { ApiEnv } from "../types.js";
import { buildDemoDeck } from "./fixtures.js";
import { chatToWrappedInput } from "./from-chat.js";
import { recapToWrappedDeck } from "./from-recap.js";
import { createWrapped } from "./pipeline.js";
import {
  ClaudePunClient,
  HttpPunClient,
  MockEnginePunClient,
  StubPunClient,
  type PunClient,
} from "./pun-client.js";
import { renderNotFoundHtml, renderWrappedHtml } from "./renderer.js";
import { validateWrappedInput } from "./schema.js";
import {
  KvRecapStore,
  MemoryRecapStore,
  R2RecapStore,
  type KvStoreLike,
  type R2BucketLike,
  type RecapStore,
} from "./store.js";
import type { ChilliLevel } from "./types.js";

const WRAPPED_API_PATH = "/pundora/api/v1/wrapped";
const WRAPPED_FROM_CHAT_PATH = "/pundora/api/v1/wrapped/from-chat";
const WRAPPED_API_PREFIX = `${WRAPPED_API_PATH}/`;
const STORY_DEMO_PATH = "/pundora/s/demo";
const STORY_PREFIX = "/pundora/s/";
const MAX_CHAT_CHARS = 2_000_000;

const HTML_HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
};

const defaultMemoryStore = new MemoryRecapStore();

export interface RecapJobNamespaceLike {
  idFromName(name: string): DurableObjectId;
  get(id: DurableObjectId): { status(): Promise<JobState | null> };
}

export interface WrappedEnv extends Partial<Pick<ApiEnv, "ANTHROPIC_API_KEY" | "ANTHROPIC_MODEL" | "ENGINE" | "PUBLIC_BASE">> {
  RECAPS_KV?: KvStoreLike;
  RECAPS?: R2BucketLike;
  RECAP_JOB?: RecapJobNamespaceLike;
  PUN_API_URL?: string;
  PUBLIC_BASE_URL?: string;
}

export interface WrappedRouteDeps {
  store?: RecapStore;
  punClient?: PunClient;
  fetchImpl?: typeof fetch;
  ttlSeconds?: number;
  generateId?: () => string;
  now?: () => Date;
}

function methodNotAllowed(allow: string): Response {
  return Response.json(
    { error: "method_not_allowed" },
    { status: 405, headers: { Allow: allow } },
  );
}

function resolveStore(env: WrappedEnv, deps?: WrappedRouteDeps): RecapStore {
  if (deps?.store) return deps.store;
  if (env.RECAPS_KV) return new KvRecapStore(env.RECAPS_KV);
  if (env.RECAPS) return new R2RecapStore(env.RECAPS);
  return defaultMemoryStore;
}

function resolvePunClient(env: WrappedEnv, deps?: WrappedRouteDeps): PunClient {
  if (deps?.punClient) return deps.punClient;
  if (env.PUN_API_URL && env.PUN_API_URL.trim().length > 0) {
    return new HttpPunClient({
      url: env.PUN_API_URL.trim(),
      fetchImpl: deps?.fetchImpl,
    });
  }
  if (env.ENGINE === "mock") {
    return new MockEnginePunClient();
  }
  const apiKey = env.ANTHROPIC_API_KEY?.trim();
  if (apiKey) {
    return new ClaudePunClient({
      apiKey,
      model: env.ANTHROPIC_MODEL,
      fetchImpl: deps?.fetchImpl,
    });
  }
  return new StubPunClient();
}

function resolveBaseUrl(request: Request, env: WrappedEnv): string {
  if (env.PUBLIC_BASE_URL && env.PUBLIC_BASE_URL.trim().length > 0) {
    return env.PUBLIC_BASE_URL.trim().replace(/\/+$/, "");
  }
  if (env.PUBLIC_BASE && env.PUBLIC_BASE.trim().length > 0) {
    return env.PUBLIC_BASE.trim().replace(/\/pundora\/api\/v1\/?$/, "").replace(/\/+$/, "");
  }
  return new URL(request.url).origin;
}

function extractSingleSegmentId(pathname: string, prefix: string): string | null {
  if (!pathname.startsWith(prefix)) return null;
  const rest = pathname.slice(prefix.length);
  if (rest.length === 0 || rest.includes("/")) return null;
  try {
    return decodeURIComponent(rest);
  } catch {
    return null;
  }
}

const RECAP_JOB_ID_PATTERN = /^[A-Za-z0-9_-]{22}$/;

async function resolveDeck(id: string, store: RecapStore, env: WrappedEnv) {
  const stored = await store.get(id);
  if (stored) return stored;

  if (env.RECAP_JOB && RECAP_JOB_ID_PATTERN.test(id)) {
    const state = await env.RECAP_JOB.get(env.RECAP_JOB.idFromName(id)).status();
    if (state?.status === "done" && state.recap) {
      return recapToWrappedDeck(
        id,
        state.recap,
        state.stats,
        new Date(state.createdAt).toISOString(),
      );
    }
  }

  return null;
}

export async function handleWrappedRequest(
  request: Request,
  env: WrappedEnv,
  deps?: WrappedRouteDeps,
): Promise<Response | null> {
  const { pathname } = new URL(request.url);

  // POST /pundora/api/v1/wrapped
  if (pathname === WRAPPED_API_PATH) {
    if (request.method !== "POST") {
      return methodNotAllowed("POST");
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return Response.json(
        { error: "invalid_json", message: "Request body must be valid JSON" },
        { status: 400 },
      );
    }

    const validation = validateWrappedInput(body);
    if (!validation.ok) {
      return Response.json(
        { error: "validation_error", errors: validation.errors },
        { status: 400 },
      );
    }

    const store = resolveStore(env, deps);
    const punClient = resolvePunClient(env, deps);
    const baseUrl = resolveBaseUrl(request, env);

    const result = await createWrapped(validation.data, {
      punClient,
      store,
      baseUrl,
      ...(deps?.ttlSeconds !== undefined ? { ttlSeconds: deps.ttlSeconds } : {}),
      ...(deps?.generateId !== undefined ? { generateId: deps.generateId } : {}),
      ...(deps?.now !== undefined ? { now: deps.now } : {}),
    });

    return Response.json(result, { status: 201 });
  }

  // POST /pundora/api/v1/wrapped/from-chat
  if (pathname === WRAPPED_FROM_CHAT_PATH) {
    if (request.method !== "POST") {
      return methodNotAllowed("POST");
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return Response.json(
        { error: "invalid_json", message: "Request body must be valid JSON" },
        { status: 400 },
      );
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return Response.json(
        { error: "validation_error", message: "Request body must be a JSON object" },
        { status: 400 },
      );
    }

    const record = body as Record<string, unknown>;
    if (typeof record.text !== "string" || record.text.trim().length === 0) {
      return Response.json(
        { error: "validation_error", code: "empty", message: "'text' must be a non-empty string" },
        { status: 400 },
      );
    }
    if (record.text.length > MAX_CHAT_CHARS) {
      return Response.json(
        { error: "validation_error", code: "too_long", message: "Chat export is too large" },
        { status: 400 },
      );
    }

    let chilli: ChilliLevel = 1;
    if (record.chilli !== undefined) {
      if (
        typeof record.chilli !== "number" ||
        !Number.isInteger(record.chilli) ||
        record.chilli < 0 ||
        record.chilli > 3
      ) {
        return Response.json(
          { error: "validation_error", message: "'chilli' must be an integer between 0 and 3" },
          { status: 400 },
        );
      }
      chilli = record.chilli as ChilliLevel;
    }

    let wrappedInput;
    try {
      wrappedInput = chatToWrappedInput(record.text, {
        chatName: typeof record.chatName === "string" ? record.chatName : undefined,
        chilli,
        roomContext: typeof record.roomContext === "string" ? record.roomContext : undefined,
      });
    } catch (err) {
      if (err instanceof ImportError) {
        return Response.json({ error: err.message, code: err.code }, { status: 400 });
      }
      throw err;
    }

    const store = resolveStore(env, deps);
    const punClient = resolvePunClient(env, deps);
    const baseUrl = resolveBaseUrl(request, env);

    const result = await createWrapped(wrappedInput, {
      punClient,
      store,
      baseUrl,
      ...(deps?.ttlSeconds !== undefined ? { ttlSeconds: deps.ttlSeconds } : {}),
      ...(deps?.generateId !== undefined ? { generateId: deps.generateId } : {}),
      ...(deps?.now !== undefined ? { now: deps.now } : {}),
    });

    return Response.json(result, { status: 201 });
  }

  // GET /pundora/api/v1/wrapped/:id
  if (pathname.startsWith(WRAPPED_API_PREFIX)) {
    const id = extractSingleSegmentId(pathname, WRAPPED_API_PREFIX);
    if (id === null) return null;

    if (request.method !== "GET") {
      return methodNotAllowed("GET");
    }

    const store = resolveStore(env, deps);
    const deck = await resolveDeck(id, store, env);
    if (!deck) {
      return Response.json({ error: "not_found" }, { status: 404 });
    }

    return Response.json(deck, { status: 200 });
  }

  // GET /pundora/s/demo
  if (pathname === STORY_DEMO_PATH) {
    if (request.method !== "GET") {
      return methodNotAllowed("GET");
    }

    const demoUrl = env.PUBLIC_BASE_URL
      ? `${resolveBaseUrl(request, env)}${STORY_DEMO_PATH}`
      : request.url;
    const html = renderWrappedHtml(buildDemoDeck(), demoUrl);

    return new Response(html, {
      status: 200,
      headers: {
        ...HTML_HEADERS,
        "Cache-Control": "no-store",
      },
    });
  }

  // GET /pundora/s/:id
  if (pathname.startsWith(STORY_PREFIX)) {
    const id = extractSingleSegmentId(pathname, STORY_PREFIX);
    if (id === null) return null;

    if (request.method !== "GET") {
      return methodNotAllowed("GET");
    }

    const store = resolveStore(env, deps);
    const deck = await resolveDeck(id, store, env);
    if (!deck) {
      return new Response(renderNotFoundHtml(), {
        status: 404,
        headers: {
          ...HTML_HEADERS,
          "Cache-Control": "no-store",
        },
      });
    }

    const html = renderWrappedHtml(deck, request.url);
    return new Response(html, {
      status: 200,
      headers: {
        ...HTML_HEADERS,
        "Cache-Control": "private, max-age=300",
      },
    });
  }

  return null;
}
