import { DurableObject } from "cloudflare:workers";
import { FakeModel } from "./fake-model.ts";
import type { Ingested } from "./ingest.ts";
import { AnthropicModel, type ModelClient } from "./model.ts";
import { runPipeline } from "./pipeline.ts";
import { Trace, TracingModel, TracingPunClient, type TraceEvent } from "./trace.ts";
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

  /** Every recorded model call, in order. Empty unless the job ran with debug on. */
  async debugEvents(): Promise<TraceEvent[]> {
    const rows = await this.ctx.storage.list<TraceEvent>({ prefix: "trace:" });
    return [...rows.values()];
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
    let model = this.model();
    let puns = this.punClient(model);
    let trace: Trace | undefined;
    if (input.debug) {
      // Each call is saved as it finishes, so the debug page fills in while the job is still working.
      trace = new Trace((e) => this.ctx.storage.put(`trace:${String(e.n).padStart(4, "0")}`, e));
      model = new TracingModel(model, trace);
      // The fake engine writes puns through the model, so those calls are already traced.
      puns = this.env.RECAP_MODEL === "fake" ? this.punClient(model) : new TracingPunClient(this.punClient(model), trace);
    }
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
      if (trace) await Promise.all(trace.pending);
      const state = await this.ctx.storage.get<JobState>("state");
      if (!state) return;
      await this.save({ ...state, status: "done", stage: undefined, recap, stats });
      await this.ctx.storage.setAlarm(state.expiresAt);
    } catch (error) {
      console.error("recap failed", error instanceof Error ? error.message : error);
      if (trace) await Promise.all(trace.pending);
      const state = await this.ctx.storage.get<JobState>("state");
      if (!state) return;
      await this.save({ ...state, status: "failed", stage: undefined, error: DUD });
      await this.ctx.storage.setAlarm(state.expiresAt);
    }
  }

  private model(): ModelClient {
    return this.env.RECAP_MODEL === "fake" ? new FakeModel() : new AnthropicModel(this.env.ANTHROPIC_API_KEY ?? "");
  }

  private punClient(model: ModelClient): PunClient {
    if (this.env.RECAP_MODEL === "fake") {
      return new ClaudePunClient(model);
    }
    return new Card614PunClient({
      apiKey: this.env.ANTHROPIC_API_KEY ?? "",
      model: this.env.ANTHROPIC_MODEL,
    });
  }

  private save(state: JobState) {
    return this.ctx.storage.put("state", state);
  }
}
