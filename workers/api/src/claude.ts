import { buildPunSystemPrompt, buildPunUserPrompt } from "./prompt.js";
import type { PunRequest, PunResponse } from "./types.js";

const OPENAI_API_URL = "https://api.openai.com/v1/chat/completions";

export class ModelUpstreamError extends Error {
  readonly status: number;

  constructor(message: string, status = 502) {
    super(message);
    this.name = "ModelUpstreamError";
    this.status = status;
  }
}

interface OpenAIChatCompletionBody {
  choices?: Array<{
    message?: { content?: string | null };
    finish_reason?: string | null;
  }>;
  error?: { message?: string };
}

export function parsePunJson(rawText: string): PunResponse {
  const trimmed = rawText.trim();
  const withoutFences = trimmed
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  let jsonCandidate = withoutFences;
  if (!jsonCandidate.startsWith("{") || !jsonCandidate.endsWith("}")) {
    const start = jsonCandidate.indexOf("{");
    const end = jsonCandidate.lastIndexOf("}");
    if (start !== -1 && end !== -1 && end > start) {
      jsonCandidate = jsonCandidate.slice(start, end + 1);
    }
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonCandidate);
  } catch {
    throw new ModelUpstreamError("Model returned invalid JSON");
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new ModelUpstreamError("Model returned a non-object JSON payload");
  }

  const record = parsed as Record<string, unknown>;
  const pun = typeof record.pun === "string" ? record.pun.trim() : "";
  const why = typeof record.why === "string" ? record.why.trim() : "";
  const meaningsRaw = record.meanings;

  if (!pun) {
    throw new ModelUpstreamError("Model response missing non-empty 'pun'");
  }
  if (!why) {
    throw new ModelUpstreamError("Model response missing non-empty 'why'");
  }
  if (
    !Array.isArray(meaningsRaw) ||
    meaningsRaw.length !== 2 ||
    typeof meaningsRaw[0] !== "string" ||
    typeof meaningsRaw[1] !== "string" ||
    !meaningsRaw[0].trim() ||
    !meaningsRaw[1].trim()
  ) {
    throw new ModelUpstreamError(
      "Model response must include exactly two non-empty 'meanings'"
    );
  }

  return {
    pun,
    meanings: [meaningsRaw[0].trim(), meaningsRaw[1].trim()],
    why,
  };
}

export async function generatePunWithOpenAI(options: {
  apiKey: string;
  model: string;
  request: PunRequest;
  fetchImpl?: typeof fetch;
}): Promise<PunResponse> {
  const fetchFn = options.fetchImpl ?? fetch;

  const response = await fetchFn(OPENAI_API_URL, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${options.apiKey}`,
    },
    body: JSON.stringify({
      model: options.model,
      max_completion_tokens: 2048,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: buildPunSystemPrompt(),
        },
        {
          role: "user",
          content: buildPunUserPrompt(options.request),
        },
      ],
    }),
  });

  if (!response.ok) {
    let detail = `OpenAI API returned ${response.status}`;
    try {
      const errBody = (await response.json()) as OpenAIChatCompletionBody;
      if (errBody.error?.message) {
        detail = `OpenAI API error (${response.status}): ${errBody.error.message}`;
      }
    } catch {
      // Ignore error body parse failures
    }
    throw new ModelUpstreamError(detail, 502);
  }

  const data = (await response.json()) as OpenAIChatCompletionBody;
  const content = data.choices?.[0]?.message?.content;

  if (!content) {
    throw new ModelUpstreamError("OpenAI response contained no message content");
  }

  return parsePunJson(content);
}

/** Backwards-compatible alias for callers still importing `generatePunWithClaude`. */
export const generatePunWithClaude = generatePunWithOpenAI;
