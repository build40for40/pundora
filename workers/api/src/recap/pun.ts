import punPrompt from "../prompts/pun.md";
import judgePrompt from "../prompts/pun-judge.md";
import { callJson, type ModelClient } from "./model.ts";
import { type Licence, PunJudgement, PunResult } from "./types.ts";

/** Seam B in docs/architecture.md: the engine only knows this interface. */
export interface PunRequest {
  text: string;
  chilli: 0 | 1 | 2 | 3;
  context?: string;
  /** The full dials, when the pun engine can take them (Nic's Room Card input). */
  licence?: Licence;
  quotes?: string[];
}

export interface PunResponse {
  pun: string;
  meanings: [string, string];
  why: string;
}

export interface PunClient {
  generatePun(req: PunRequest): Promise<PunResponse | null>;
}

/**
 * Writes puns with the local prompt in src/prompts/pun.md, until Card 614's POST /pun is live.
 * Then swap in an HttpPunClient with the same interface.
 */
export class ClaudePunClient implements PunClient {
  private readonly model: ModelClient;
  constructor(model: ModelClient) {
    this.model = model;
  }

  async generatePun(req: PunRequest): Promise<PunResponse | null> {
    const out = await callJson(this.model, {
      stage: "pun",
      system: punPrompt,
      effort: "medium",
      schema: PunResult,
      input: {
        story: req.text,
        quotes: req.quotes ?? [],
        room: req.context ?? "",
        dials: req.licence ?? { appetite: 2, cheek: req.chilli, innuendo: Math.min(req.chilli, 1), groan: 2, reach: 2 },
        chilli: req.chilli,
      },
    });
    if (!out.pun.trim()) return null;
    return { pun: out.pun.trim(), meanings: [out.meanings[0] ?? "", out.meanings[1] ?? ""], why: out.why };
  }
}

/** One judge call for every pun. The judge never writes a pun, it only scores them 1 to 5. */
export async function judgePuns(model: ModelClient, items: { id: string; story: string; pun: string; why: string }[]): Promise<Map<string, number>> {
  if (!items.length) return new Map();
  const out = await callJson(model, { stage: "pun_judge", system: judgePrompt, effort: "low", schema: PunJudgement, input: { puns: items } });
  return new Map(out.scores.map((s) => [s.id, s.score]));
}

/** Runs `fn` over `items` with at most `limit` in flight. */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<PromiseSettledResult<R>[]> {
  const results: PromiseSettledResult<R>[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      try {
        results[i] = { status: "fulfilled", value: await fn(items[i]) };
      } catch (reason) {
        results[i] = { status: "rejected", reason };
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}
