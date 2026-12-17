import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import * as z from "zod/v4";

/** The one place the engine names its model. */
export const MODEL = "claude-opus-5-5";
const ACCESS_FALLBACK_MODEL = "claude-opus-5";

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

/** Claude through the Anthropic SDK. Streams, because the composer's output is long. */
export class AnthropicModel implements ModelClient {
  private readonly client: Anthropic;
  private model = MODEL;

  constructor(apiKey: string) {
    this.client = new Anthropic({ apiKey, maxRetries: 2 });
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
    const stream = this.client.beta.messages.stream({
      model,
      max_tokens: 64_000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      thinking: { type: "adaptive" },
      output_config: { effort: req.effort, format: zodOutputFormat(req.schema) },
      system: req.system,
      messages: [{ role: "user", content: user }],
    });
    const message = await stream.finalMessage();
    if (message.stop_reason === "refusal") throw new ModelOutputError(req.stage, "the model declined");
    if (message.stop_reason === "max_tokens") throw new ModelOutputError(req.stage, "ran out of tokens");
    return message.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  }
}
