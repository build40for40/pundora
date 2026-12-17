import { buildDemoDeck } from "./fixtures.js";
import { createWrapped } from "./pipeline.js";
import { HttpPunClient, StubPunClient, type PunClient } from "./pun-client.js";
import { renderNotFoundHtml, renderWrappedHtml } from "./renderer.js";
import { validateWrappedInput } from "./schema.js";
import { KvRecapStore, MemoryRecapStore, type KvStoreLike, type RecapStore } from "./store.js";

const WRAPPED_API_PATH = "/pundora/api/v1/wrapped";
const WRAPPED_API_PREFIX = `${WRAPPED_API_PATH}/`;
const STORY_DEMO_PATH = "/pundora/s/demo";
const STORY_PREFIX = "/pundora/s/";

const HTML_HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
};

const defaultMemoryStore = new MemoryRecapStore();

export interface WrappedEnv {
  RECAPS_KV?: KvStoreLike;
  PUN_API_URL?: string;
  PUBLIC_BASE_URL?: string;
}

export interface WrappedRouteDeps {
  store?: RecapStore;
  punClient?: PunClient;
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
  return defaultMemoryStore;
}

function resolvePunClient(env: WrappedEnv, deps?: WrappedRouteDeps): PunClient {
  if (deps?.punClient) return deps.punClient;
  if (env.PUN_API_URL && env.PUN_API_URL.trim().length > 0) {
    return new HttpPunClient({ url: env.PUN_API_URL.trim() });
  }
  return new StubPunClient();
}

function resolveBaseUrl(request: Request, env: WrappedEnv): string {
  if (env.PUBLIC_BASE_URL && env.PUBLIC_BASE_URL.trim().length > 0) {
    return env.PUBLIC_BASE_URL.trim().replace(/\/+$/, "");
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

  // GET /pundora/api/v1/wrapped/:id
  if (pathname.startsWith(WRAPPED_API_PREFIX)) {
    const id = extractSingleSegmentId(pathname, WRAPPED_API_PREFIX);
    if (id === null) return null;

    if (request.method !== "GET") {
      return methodNotAllowed("GET");
    }

    const store = resolveStore(env, deps);
    const deck = await store.get(id);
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
    const deck = await store.get(id);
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
