import type { ModelClient, ModelRequest } from "./model.ts";
import type { PunClient, PunRequest, PunResponse } from "./pun.ts";

/**
 * Debug tracing: what every model call was asked, what it answered and how long it took.
 * Only used when a job runs with debug on (RECAP_DEBUG=true and `debug` in the request), because it keeps chat text.
 */
export type TraceEvent = {
  n: number;
  at: string;
  kind: "model" | "pun";
  stage: string;
  effort?: string;
  ms: number;
  /** True for the second try after the first answer failed validation. */
  retry?: boolean;
  system?: string;
  input: unknown;
  output?: unknown;
  error?: string;
};

const CAP = 400_000;

/** Keeps one huge input (the messages the story miner reads) from filling a storage row. */
export function cap(value: unknown): unknown {
  const text = typeof value === "string" ? value : JSON.stringify(value);
  if (text === undefined || text.length <= CAP) return value;
  return { truncated: true, length: text.length, preview: text.slice(0, CAP) };
}

export class Trace {
  private count = 0;
  private readonly sink: (event: TraceEvent) => Promise<void> | void;
  readonly pending: Promise<void>[] = [];
  constructor(sink: (event: TraceEvent) => Promise<void> | void) {
    this.sink = sink;
  }
  add(event: Omit<TraceEvent, "n" | "at">): void {
    const full: TraceEvent = { n: ++this.count, at: new Date().toISOString(), ...event };
    this.pending.push(Promise.resolve(this.sink(full)).catch(() => {}));
  }
}

export class TracingModel implements ModelClient {
  private readonly inner: ModelClient;
  private readonly trace: Trace;
  constructor(inner: ModelClient, trace: Trace) {
    this.inner = inner;
    this.trace = trace;
  }
  async complete(req: ModelRequest): Promise<string> {
    const start = Date.now();
    const base = { kind: "model" as const, stage: req.stage, effort: req.effort, retry: req.previousError ? true : undefined, system: req.system };
    try {
      const output = await this.inner.complete(req);
      this.trace.add({ ...base, ms: Date.now() - start, input: cap(req.input), output: cap(output), error: req.previousError });
      return output;
    } catch (e) {
      this.trace.add({ ...base, ms: Date.now() - start, input: cap(req.input), error: e instanceof Error ? e.message : String(e) });
      throw e;
    }
  }
}

export class TracingPunClient implements PunClient {
  private readonly inner: PunClient;
  private readonly trace: Trace;
  constructor(inner: PunClient, trace: Trace) {
    this.inner = inner;
    this.trace = trace;
  }
  async generatePun(req: PunRequest): Promise<PunResponse | null> {
    const start = Date.now();
    try {
      const output = await this.inner.generatePun(req);
      this.trace.add({ kind: "pun", stage: "pun", ms: Date.now() - start, input: req, output });
      return output;
    } catch (e) {
      this.trace.add({ kind: "pun", stage: "pun", ms: Date.now() - start, input: req, error: e instanceof Error ? e.message : String(e) });
      throw e;
    }
  }
}
