import * as z from "zod/v4";

/** The one place the engine names its model. */
export const MODEL = "gpt-6.2-sol";

export type Effort = "low" | "medium" | "high" | "xhigh" | "max";

export type ModelStage = "room_profile" | "story_miner" | "pun" | "pun_judge" | "composer" | "safety";

export type ModelRequest = {
  stage: ModelStage;
  system: string;
  /** Labelled inputs. The real model gets them as tagged JSON; the fake engine reads them directly. */
  input: Record<string, unknown>;
  schema: z.ZodType;
  effort: Effort;
  /** Set on the retry: what was wrong with the last answer. */
  previousError?: string;
};

/** Returns the model's raw text. Parsing and validation happen in `callJson`, the same for every client. */
export interface ModelClient {
  complete(req: ModelRequest): Promise<string>;
}

export class ModelOutputError extends Error {
  readonly stage: ModelStage;
  constructor(stage: ModelStage, message: string) {
    super(`${stage}: ${message}`);
    this.stage = stage;
  }
}

/** Asks for JSON, validates it with zod, and retries once with the validation error attached. */
export async function callJson<S extends z.ZodType>(
  model: ModelClient,
  req: Omit<ModelRequest, "schema" | "previousError"> & { schema: S },
): Promise<z.infer<S>> {
  let previousError: string | undefined;
  for (let attempt = 0; attempt < 2; attempt++) {
    const text = await model.complete({ ...req, previousError });
    const result = parseJson(text, req.schema);
    if (result.ok) return result.value;
    previousError = result.error;
  }
  throw new ModelOutputError(req.stage, previousError ?? "invalid output");
}

export function parseJson<S extends z.ZodType>(text: string, schema: S): { ok: true; value: z.infer<S> } | { ok: false; error: string } {
  let value: unknown;
  try {
    value = JSON.parse(extractJson(text));
  } catch (e) {
    return { ok: false, error: `Not valid JSON: ${(e as Error).message}` };
  }
  const parsed = schema.safeParse(value);
  if (parsed.success) return { ok: true, value: parsed.data };
  return { ok: false, error: z.prettifyError(parsed.error).slice(0, 2000) };
}

/** Structured outputs return bare JSON; this also copes with a fenced block, just in case. */
function extractJson(text: string): string {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fenced) return fenced[1];
  const start = text.search(/[[{]/);
  return start > 0 ? text.slice(start) : text;
}

export function renderInput(input: Record<string, unknown>): string {
  return Object.entries(input)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `<${k}>\n${typeof v === "string" ? v : JSON.stringify(v)}\n</${k}>`)
    .join("\n\n");
}

const OPENAI_API_URL = "https://api.openai.com/v1/chat/completions";

interface OpenAIChatResponse {
  choices?: Array<{
    message?: { content?: string | null; refusal?: string | null };
    finish_reason?: string | null;
  }>;
  error?: { message?: string };
}

/** OpenAI Chat Completions client for the recap pipeline. */
export class OpenAIModel implements ModelClient {
  private readonly apiKey: string;
  private readonly model: string;

  constructor(apiKey: string, model?: string) {
    this.apiKey = apiKey;
    this.model = model?.trim() || MODEL;
  }

  async complete(req: ModelRequest): Promise<string> {
    try {
      return await this.completeWith(req, this.model);
    } catch (error) {
      if (this.model !== MODEL || !(error instanceof Anthropic.PermissionDeniedError) || !/model/i.test(error.message)) throw error;
      // A key without access to the preferred model can still finish this recap.
      this.model = ACCESS_FALLBACK_MODEL;
      return this.completeWith(req, this.model);
    }
  }

  private async completeWith(req: ModelRequest, model: string): Promise<string> {
    let user = renderInput(req.input);
    if (req.previousError) {
      user += `\n\nYour last answer failed validation:\n${req.previousError}\nReturn corrected JSON only.`;
    }
    const effort = req.effort === "max" ? "xhigh" : req.effort;
    const response = await fetch(OPENAI_API_URL, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        max_completion_tokens: 16_384,
        reasoning_effort: effort,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: req.system },
          { role: "user", content: user },
        ],
      }),
    });
    if (!response.ok) {
      let detail = `OpenAI API returned ${response.status}`;
      try {
        const err = (await response.json()) as OpenAIChatResponse;
        if (err.error?.message) detail = `OpenAI API error (${response.status}): ${err.error.message}`;
      } catch {
        // Ignore parse failures
      }
      throw new ModelOutputError(req.stage, detail);
    }
    const data = (await response.json()) as OpenAIChatResponse;
    const choice = data.choices?.[0];
    if (choice?.message?.refusal || choice?.finish_reason === "content_filter") {
      throw new ModelOutputError(req.stage, "the model declined");
    }
    if (choice?.finish_reason === "length") {
      throw new ModelOutputError(req.stage, "ran out of tokens");
    }
    const content = choice?.message?.content;
    if (!content) throw new ModelOutputError(req.stage, "empty response");
    return content;
  }
}

/** Backwards-compatible alias. */
export const AnthropicModel = OpenAIModel;
