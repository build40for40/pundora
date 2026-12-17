import { buildPunSystemPrompt, buildPunUserPrompt } from "./prompt.js";
import type { PunRequest, PunResponse } from "./types.js";

const ANTHROPIC_API_URL = "https://api.anthropic.com/v1/messages";
const ANTHROPIC_VERSION = "2023-06-01";

export class ModelUpstreamError extends Error {
  readonly status: number;

  constructor(message: string, status = 502) {
    super(message);
    this.name = "ModelUpstreamError";
    this.status = status;
  }
}

interface AnthropicResponseBody {
  content?: Array<{ type: string; text?: string }>;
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

export async function generatePunWithClaude(options: {
  apiKey: string;
  model: string;
  request: PunRequest;
  fetchImpl?: typeof fetch;
}): Promise<PunResponse> {
  const fetchFn = options.fetchImpl ?? fetch;

  const response = await fetchFn(ANTHROPIC_API_URL, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": options.apiKey,
      "anthropic-version": ANTHROPIC_VERSION,
    },
    body: JSON.stringify({
      model: options.model,
      max_tokens: 2048,
      system: buildPunSystemPrompt(),
      messages: [
        {
          role: "user",
          content: buildPunUserPrompt(options.request),
        },
      ],
    }),
  });

  if (!response.ok) {
    let detail = `Anthropic API returned ${response.status}`;
    try {
      const errBody = (await response.json()) as AnthropicResponseBody;
      if (errBody.error?.message) {
        detail = `Anthropic API error (${response.status}): ${errBody.error.message}`;
      }
    } catch {
      // Ignore error body parse failures
    }
    throw new ModelUpstreamError(detail, 502);
  }

  const data = (await response.json()) as AnthropicResponseBody;
  const textBlock = data.content?.find(
    (block) => block.type === "text" && typeof block.text === "string"
  );

  if (!textBlock?.text) {
    throw new ModelUpstreamError("Anthropic response contained no text block");
  }

  return parsePunJson(textBlock.text);
}
