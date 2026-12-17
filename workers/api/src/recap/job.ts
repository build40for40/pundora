import { DurableObject } from "cloudflare:workers";
import { FakeModel } from "./fake-model.ts";
import type { Ingested } from "./ingest.ts";
import { OpenAIModel, type ModelClient } from "./model.ts";
import { runPipeline } from "./pipeline.ts";
import { Card614PunClient, ClaudePunClient, type PunClient } from "./pun.ts";
import type { Licence, Stage, Stats, StoredRecap } from "./types.ts";

const DAY = 86_400_000;
export const RECAP_TTL_MS = 30 * DAY;
/** A job still working after this long has stalled: say so rather than leave the app waiting. */
export const STALL_MS = 15 * 60_000;

export type JobInput = { ingested: Ingested; groupName?: string; dials?: Partial<Licence>; debug?: boolean };

export type JobState = {
  status: "working" | "done" | "failed";
  stage?: Stage;
  recap?: StoredRecap;
  stats?: Stats;
  error?: string;
  createdAt: number;
  expiresAt: number;
};

export const DUD = "That one was a dud. Try pulling it again.";

/**
 * One recap job per id. It holds the status, the stage and, at the end, the finished recap.
 * The chat itself only ever lives in memory while the pipeline runs: nothing but the recap is stored.
 */
export class RecapJob extends DurableObject<Env> {
  async start(input: JobInput): Promise<void> {
    const now = Date.now();
    await this.save({ status: "working", stage: "counting", createdAt: now, expiresAt: now + RECAP_TTL_MS });
    await this.ctx.storage.setAlarm(now + STALL_MS);
    // Not awaited: the caller gets its 202 while this keeps running. The object stays alive while it has work in flight.
    this.ctx.waitUntil(this.run(input));
  }

  async status(): Promise<JobState | null> {
    const state = await this.ctx.storage.get<JobState>("state");
    if (!state) return null;
    if (Date.now() >= state.expiresAt) {
      await this.ctx.storage.deleteAll();
      return null;
    }
    return state;
  }

  async alarm(): Promise<void> {
    const state = await this.ctx.storage.get<JobState>("state");
    if (!state) return;
    if (Date.now() >= state.expiresAt) {
      await this.ctx.storage.deleteAll();
      return;
    }
    if (state.status === "working") await this.save({ ...state, status: "failed", stage: undefined, error: DUD });
    await this.ctx.storage.setAlarm(state.expiresAt);
  }

  private async run(input: JobInput): Promise<void> {
    const model = this.model();
    const puns = this.punClient(model);
    let stats: Stats | undefined;
    try {
      const recap = await runPipeline({
        ingested: input.ingested,
        groupName: input.groupName,
        dials: input.dials,
        debug: input.debug,
        model,
        puns,
        onStats: (computed) => {
          stats = computed;
        },
        onStage: async (stage) => {
          const state = await this.ctx.storage.get<JobState>("state");
          if (state?.status === "working") await this.save({ ...state, stage });
        },
      });
      const state = await this.ctx.storage.get<JobState>("state");
      if (!state) return;
      await this.save({ ...state, status: "done", stage: undefined, recap, stats });
      await this.ctx.storage.setAlarm(state.expiresAt);
    } catch (error) {
      console.error("recap failed", error instanceof Error ? error.message : error);
      const state = await this.ctx.storage.get<JobState>("state");
      if (!state) return;
      await this.save({ ...state, status: "failed", stage: undefined, error: DUD });
      await this.ctx.storage.setAlarm(state.expiresAt);
    }
  }

  private model(): ModelClient {
    return this.env.RECAP_MODEL === "fake"
      ? new FakeModel()
      : new OpenAIModel(this.env.OPENAI_API_KEY ?? "", this.env.OPENAI_MODEL);
  }

  private punClient(model: ModelClient): PunClient {
    if (this.env.RECAP_MODEL === "fake") {
      return new ClaudePunClient(model);
    }
    return new Card614PunClient({
      apiKey: this.env.OPENAI_API_KEY ?? "",
      model: this.env.OPENAI_MODEL,
    });
  }

  private save(state: JobState) {
    return this.ctx.storage.put("state", state);
  }
}
