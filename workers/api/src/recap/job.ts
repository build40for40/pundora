import { DurableObject } from "cloudflare:workers";
import { cleanEmail, emailConfigured, sendWrapEmail } from "./email.ts";
import { FakeModel } from "./fake-model.ts";
import type { Ingested } from "./ingest.ts";
import { AnthropicModel, type ModelClient } from "./model.ts";
import { runPipeline } from "./pipeline.ts";
import { numbersPreview, storiesPreview, vibePreview, type Preview } from "./preview.ts";
import { Trace, TracingModel, type TraceEvent } from "./trace.ts";
import type { Licence, Stage, Stats, StoredRecap } from "./types.ts";

const DAY = 86_400_000;
export const RECAP_TTL_MS = 30 * DAY;
/** A job still working after this long has stalled: say so rather than leave the app waiting. */
export const STALL_MS = 15 * 60_000;

export type JobInput = { ingested: Ingested; groupName?: string; dials?: Partial<Licence>; debug?: boolean };

export type JobState = {
  status: "working" | "done" | "failed";
  stage?: Stage;
  /** What it's reading, for the progress screen: the messages in the period, and the period's name. */
  reading?: { messages: number; label: string };
  /** What can be shown while it works: the numbers, then the read of the group. */
  preview?: Preview;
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
    const reading = { messages: input.ingested.chat.messages.length, label: input.ingested.period.label };
    await this.save({ status: "working", stage: "counting", reading, createdAt: now, expiresAt: now + RECAP_TTL_MS });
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

  /**
   * Leave an address to email the link to once the recap is ready. If it already is, it goes now.
   * The address is kept only until the email is sent.
   */
  async notify(address: string, link: string): Promise<"saved" | "sent" | "unavailable" | "gone" | "bad_email"> {
    const email = cleanEmail(address);
    if (!email) return "bad_email";
    if (!emailConfigured(this.env)) return "unavailable";
    const first = await this.status();
    if (!first || first.status === "failed") return "gone";
    // Hold it first, then look again: if the recap finished in between, it still goes out.
    await this.ctx.storage.put("notify", { email, link });
    const state = await this.status();
    if (state?.status === "done") {
      await this.deliver();
      return "sent";
    }
    return "saved";
  }

  /** Sends the held email, if there is one, and forgets the address first so it can never go twice. */
  private async deliver(): Promise<void> {
    const held = await this.ctx.storage.get<{ email: string; link: string }>("notify");
    if (!held) return;
    await this.ctx.storage.delete("notify");
    const state = await this.ctx.storage.get<JobState>("state");
    await sendWrapEmail(this.env, held.email, state?.recap?.group_name || state?.recap?.title || "", held.link);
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
    if (state.status === "working") {
      await this.save({ ...state, status: "failed", stage: undefined, error: DUD });
      await this.ctx.storage.delete("notify");
    }
    await this.ctx.storage.setAlarm(state.expiresAt);
  }

  private async run(input: JobInput): Promise<void> {
    let model = this.model();
    let trace: Trace | undefined;
    if (input.debug) {
      // Each call is saved as it finishes, so the debug page fills in while the job is still working.
      trace = new Trace((e) => this.ctx.storage.put(`trace:${String(e.n).padStart(4, "0")}`, e));
      model = new TracingModel(model, trace);
    }
    let stats: Stats | undefined;
    try {
      const recap = await runPipeline({
        ingested: input.ingested,
        groupName: input.groupName,
        dials: input.dials,
        debug: input.debug,
        model,
        onStats: async (computed) => {
          stats = computed;
          await this.preview({ numbers: numbersPreview(computed, input.ingested.removed) });
        },
        onProfile: (profile) => this.preview({ vibe: vibePreview(profile) }),
        onStories: (kept) => this.preview({ stories: storiesPreview(kept) }),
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
      await this.deliver();
    } catch (error) {
      console.error("recap failed", error instanceof Error ? error.message : error);
      if (trace) await Promise.all(trace.pending);
      const state = await this.ctx.storage.get<JobState>("state");
      if (!state) return;
      await this.save({ ...state, status: "failed", stage: undefined, error: DUD });
      await this.ctx.storage.setAlarm(state.expiresAt);
      await this.ctx.storage.delete("notify");
    }
  }

  /** Adds to what the progress screen can show, as long as the job is still working. */
  private async preview(part: Preview): Promise<void> {
    const state = await this.ctx.storage.get<JobState>("state");
    if (state?.status === "working") await this.save({ ...state, preview: { ...state.preview, ...part } });
  }

  private model(): ModelClient {
    return this.env.RECAP_MODEL === "fake" ? new FakeModel() : new AnthropicModel(this.env.ANTHROPIC_API_KEY ?? "");
  }

  private save(state: JobState) {
    return this.ctx.storage.put("state", state);
  }
}
