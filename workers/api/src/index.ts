import { generatePunWithClaude, ModelUpstreamError } from "./claude.js";
import { mockPun } from "./mock.js";
import { handleWraps } from "./wraps.js";
import { handleRecap } from "./recap/routes.ts";
import { handleWrappedRequest, type WrappedEnv } from "./wrapped/routes.js";
import { PROMPT_VERSION } from "./prompt.js";
import {
  DEFAULT_ANTHROPIC_MODEL,
  DEFAULT_CHILLI,
  MAX_CONTEXT_LENGTH,
  MAX_TEXT_LENGTH,
  type ApiEnv,
  type ChilliLevel,
  type PunRequest,
} from "./types.js";

const BASE_PATH = "/pundora/api/v1";

const CORS_HEADERS: Record<string, string> = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, DELETE, OPTIONS",
  "access-control-allow-headers": "content-type, x-delete-token",
};

function jsonResponse(
  body: unknown,
  status: number,
  extraHeaders?: Record<string, string>
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      ...CORS_HEADERS,
      ...extraHeaders,
    },
  });
}

function validatePunRequest(
  body: unknown
): { ok: true; data: PunRequest } | { ok: false; error: string } {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "Request body must be a JSON object." };
  }

  const record = body as Record<string, unknown>;

  if (typeof record.text !== "string") {
    return { ok: false, error: "'text' must be a string." };
  }

  const trimmedText = record.text.trim();
  if (trimmedText.length === 0) {
    return { ok: false, error: "'text' must not be empty." };
  }

  if (trimmedText.length > MAX_TEXT_LENGTH) {
    return {
      ok: false,
      error: `'text' must be at most ${MAX_TEXT_LENGTH} characters (received ${trimmedText.length}).`,
    };
  }

  let chilli: ChilliLevel = DEFAULT_CHILLI;
  if (record.chilli !== undefined) {
    if (
      typeof record.chilli !== "number" ||
      !Number.isInteger(record.chilli) ||
      record.chilli < 0 ||
      record.chilli > 3
    ) {
      return {
        ok: false,
        error: "'chilli' must be an integer between 0 and 3.",
      };
    }
    chilli = record.chilli as ChilliLevel;
  }

  let context: string | undefined;
  if (record.context !== undefined) {
    if (typeof record.context !== "string") {
      return { ok: false, error: "'context' must be a string when provided." };
    }
    const trimmedContext = record.context.trim();
    if (trimmedContext.length > MAX_CONTEXT_LENGTH) {
      return {
        ok: false,
        error: `'context' must be at most ${MAX_CONTEXT_LENGTH} characters.`,
      };
    }
    if (trimmedContext.length > 0) {
      context = trimmedContext;
    }
  }

  return {
    ok: true,
    data: { text: trimmedText, chilli, context },
  };
}

export interface HandlerDeps {
  fetchImpl?: typeof fetch;
}

export async function handleRequest(
  request: Request,
  env: ApiEnv,
  deps: HandlerDeps = {}
): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  const wraps = await handleWraps(request, path, BASE_PATH, env, {
    json: jsonResponse,
    baseUrl: env.PUBLIC_BASE?.replace(/\/+$/, "") || `${url.origin}${BASE_PATH}`,
    fetchImpl: deps.fetchImpl,
  });
  if (wraps) return wraps;

  if (path === `${BASE_PATH}/greeting`) {
    if (request.method !== "GET") {
      return jsonResponse({ error: "method_not_allowed" }, 405, {
        Allow: "GET",
      });
    }
    return jsonResponse({ message: "The Worker says hi" }, 200);
  }

  if (path === `${BASE_PATH}/health`) {
    if (request.method !== "GET") {
      return jsonResponse({ error: "method_not_allowed" }, 405, {
        Allow: "GET",
      });
    }
    return jsonResponse(
      {
        ok: true,
        service: "pundora-api",
        promptVersion: PROMPT_VERSION,
        configured: Boolean(env.ANTHROPIC_API_KEY?.trim()),
        engine: env.ENGINE === "mock" ? "mock" : "claude",
      },
      200
    );
  }

  if (path === `${BASE_PATH}/pun`) {
    if (request.method !== "POST") {
      return jsonResponse({ error: "Method not allowed. Use POST." }, 405, {
        Allow: "POST",
      });
    }

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return jsonResponse({ error: "Invalid JSON body." }, 400);
    }

    const validation = validatePunRequest(rawBody);
    if (!validation.ok) {
      return jsonResponse({ error: validation.error }, 400);
    }

    if (env.ENGINE === "mock") {
      return jsonResponse(mockPun(validation.data), 200, {
        "x-pundora-prompt-version": "mock",
      });
    }

    const apiKey = env.ANTHROPIC_API_KEY?.trim();
    if (!apiKey) {
      console.log(
        JSON.stringify({
          event: "pun_unavailable",
          reason: "missing_anthropic_api_key",
        })
      );
      return jsonResponse(
        {
          error:
            "Pun engine is not configured yet (ANTHROPIC_API_KEY secret is not set).",
        },
        503
      );
    }

    const model = env.ANTHROPIC_MODEL?.trim() || DEFAULT_ANTHROPIC_MODEL;
    const startedAt = Date.now();

    try {
      const result = await generatePunWithClaude({
        apiKey,
        model,
        request: validation.data,
        fetchImpl: deps.fetchImpl,
      });

      console.log(
        JSON.stringify({
          event: "pun_generated",
          chilli: validation.data.chilli,
          textLength: validation.data.text.length,
          hasContext: Boolean(validation.data.context),
          promptVersion: PROMPT_VERSION,
          model,
          durationMs: Date.now() - startedAt,
        })
      );

      return jsonResponse(result, 200, {
        "x-pundora-prompt-version": PROMPT_VERSION,
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Unexpected error generating pun.";
      const status = err instanceof ModelUpstreamError ? err.status : 500;

      console.error(
        JSON.stringify({
          event: "pun_error",
          status,
          message,
          durationMs: Date.now() - startedAt,
        })
      );

      return jsonResponse({ error: message }, status);
    }
  }

  const wrappedResponse = await handleWrappedRequest(
    request,
    env as ApiEnv & WrappedEnv,
    { fetchImpl: deps.fetchImpl }
  );
  if (wrappedResponse) return wrappedResponse;

  return jsonResponse({ error: "not_found" }, 404);
}

export { RecapJob } from "./recap/job.ts";

export default {
  async fetch(request, env): Promise<Response> {
    const path = new URL(request.url).pathname.replace(/\/+$/, "") || "/";
    // OPTIONS falls through to handleRequest, which answers every preflight.
    const recap = request.method === "OPTIONS" ? null : await handleRecap(request, path, BASE_PATH, env);
    if (recap) {
      // The web version on the landing page calls the recap from preview links and localhost too.
      const res = new Response(recap.body, recap);
      for (const [k, v] of Object.entries(CORS_HEADERS)) res.headers.set(k, v);
      return res;
    }
    return handleRequest(request, env);
  },
} satisfies ExportedHandler<Env>;
