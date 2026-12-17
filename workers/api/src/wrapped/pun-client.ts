import { generatePunWithClaude } from "../claude.js";
import { mockPun } from "../mock.js";
import { DEFAULT_ANTHROPIC_MODEL } from "../types.js";
import type { ChilliLevel } from "./types.js";

export interface PunRequest {
  text: string;
  chilli: ChilliLevel;
  context?: string;
}

export interface PunResponse {
  pun: string;
  meanings: [string, string];
  why: string;
}

export interface PunClient {
  generatePun(req: PunRequest, signal?: AbortSignal): Promise<PunResponse>;
}

export interface HttpPunClientOptions {
  url: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  headers?: Record<string, string>;
}

const DEFAULT_TIMEOUT_MS = 8_000;

function isValidPunResponse(value: unknown): value is PunResponse {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.pun === "string" &&
    record.pun.trim().length > 0 &&
    Array.isArray(record.meanings) &&
    record.meanings.length === 2 &&
    typeof record.meanings[0] === "string" &&
    typeof record.meanings[1] === "string" &&
    typeof record.why === "string"
  );
}

export class HttpPunClient implements PunClient {
  private readonly url: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;
  private readonly headers: Record<string, string>;

  constructor(options: HttpPunClientOptions) {
    this.url = options.url;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.fetchImpl = options.fetchImpl ?? ((input, init) => fetch(input, init));
    this.headers = options.headers ?? {};
  }

  async generatePun(req: PunRequest, signal?: AbortSignal): Promise<PunResponse> {
    const timeoutSignal = AbortSignal.timeout(this.timeoutMs);
    const combinedSignal = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;

    const payload: Record<string, unknown> = {
      text: req.text,
      chilli: req.chilli,
    };
    if (req.context !== undefined) {
      payload.context = req.context;
    }

    const fetchFn = this.fetchImpl;
    const response = await fetchFn(this.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...this.headers,
      },
      body: JSON.stringify(payload),
      signal: combinedSignal,
    });

    if (!response.ok) {
      throw new Error(`Pun engine returned HTTP ${response.status}`);
    }

    const data: unknown = await response.json();
    if (!isValidPunResponse(data)) {
      throw new Error("Pun engine returned an invalid response payload");
    }

    return {
      pun: data.pun.trim(),
      meanings: [data.meanings[0].trim(), data.meanings[1].trim()],
      why: data.why.trim(),
    };
  }
}

interface StubRule {
  pattern: RegExp;
  response: PunResponse;
}

const STUB_RULES: readonly StubRule[] = [
  {
    pattern: /\b(microsoft|outage|window|windows)\b/i,
    response: {
      pun: "When Microsoft crashed, everyone finally opened a real Window.",
      meanings: ["Microsoft Windows operating system", "An actual glass window to the outdoors"],
      why: "Pairs the Microsoft Windows outage with people literally looking outside.",
    },
  },
  {
    pattern: /\b(morning|mo+rning|coffee|awake)\b/i,
    response: {
      pun: "That greeting had so many O's it practically came with a dawn chorus.",
      meanings: ["The letter O stretched across MOOOOOOOORNING", "A circle of sunrise / early-morning routine"],
      why: "Plays on the stretched-out morning greeting turning into a daily ritual.",
    },
  },
  {
    pattern: /\b(linkedin|ban|feed|scroll)\b/i,
    response: {
      pun: "We tried to quit LinkedIn, but we stayed professionally attached.",
      meanings: ["Linked/connected on LinkedIn", "Emotionally unable to let go of the habit"],
      why: "Turns the unhappened LinkedIn ban into a play on being linked in.",
    },
  },
  {
    pattern: /\b(firework|fireworks|spark|rocket)\b/i,
    response: {
      pun: "Everyone had a blast — mostly from a sensible safety perimeter.",
      meanings: ["Having a great time", "An actual firework explosion"],
      why: "Double-loads 'blast' for both good fun and pyrotechnic distance.",
    },
  },
  {
    pattern: /\b(builder|builders|ship|product)\b/i,
    response: {
      pun: "Constructive criticism, delivered by people who never stop shipping.",
      meanings: ["Helpful feedback", "Literally constructing/building products"],
      why: "Hinges on 'constructive' for both building products and lively group banter.",
    },
  },
];

const FALLBACK_TEMPLATES: readonly ((spice: string) => PunResponse)[] = [
  (spice) => ({
    pun: `A chat with serious plot twists — we really knew how to keep the thread hanging${spice}`,
    meanings: ["A messaging thread", "A cliffhanger / sewing thread"],
    why: "Plays on 'thread' as both a chat conversation and a literal string.",
  }),
  (spice) => ({
    pun: `No notes, just pure main-character energy — this group always delivers on cue${spice}`,
    meanings: ["On time / right on schedule", "A theatrical stage cue"],
    why: "Treats the group chat's comedic timing like a rehearsed performance.",
  }),
  (spice) => ({
    pun: `Peak signal-to-noise ratio — we really made waves without rocking the boat${spice}`,
    meanings: ["Causing a stir / making an impact", "Actual ripples on water"],
    why: "Combines radio/chat 'signal' with nautical 'waves'.",
  }),
  (spice) => ({
    pun: `Unfiltered, unhinged, and somehow still on brand — talk about a group effort${spice}`,
    meanings: ["A collaborative project", "A group chat putting in work"],
    why: "Doubles 'group' as both teamwork and a group chat.",
  }),
];

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export interface ClaudePunClientOptions {
  apiKey: string;
  model?: string;
  fetchImpl?: typeof fetch;
}

/** In-process adapter to Card 614's Claude pun engine (`workers/api/src/claude.ts`). */
export class ClaudePunClient implements PunClient {
  private readonly apiKey: string;
  private readonly model: string;
  private readonly fetchImpl?: typeof fetch;

  constructor(options: ClaudePunClientOptions) {
    this.apiKey = options.apiKey;
    this.model = options.model?.trim() || DEFAULT_ANTHROPIC_MODEL;
    this.fetchImpl = options.fetchImpl;
  }

  async generatePun(req: PunRequest, signal?: AbortSignal): Promise<PunResponse> {
    if (signal?.aborted) {
      throw signal.reason ?? new DOMException("The operation was aborted.", "AbortError");
    }
    return generatePunWithClaude({
      apiKey: this.apiKey,
      model: this.model,
      request: {
        text: req.text,
        chilli: req.chilli,
        ...(req.context !== undefined ? { context: req.context } : {}),
      },
      fetchImpl: this.fetchImpl,
    });
  }
}

/** In-process adapter to Card 614's mock pun engine (`workers/api/src/mock.ts`). */
export class MockEnginePunClient implements PunClient {
  private seed = 0;

  async generatePun(req: PunRequest, signal?: AbortSignal): Promise<PunResponse> {
    if (signal?.aborted) {
      throw signal.reason ?? new DOMException("The operation was aborted.", "AbortError");
    }
    return mockPun(
      {
        text: req.text,
        chilli: req.chilli,
        ...(req.context !== undefined ? { context: req.context } : {}),
      },
      this.seed++,
    );
  }
}

export class StubPunClient implements PunClient {
  async generatePun(req: PunRequest, signal?: AbortSignal): Promise<PunResponse> {
    if (signal?.aborted) {
      throw signal.reason ?? new DOMException("The operation was aborted.", "AbortError");
    }

    for (const rule of STUB_RULES) {
      if (rule.pattern.test(req.text)) {
        return {
          pun: rule.response.pun,
          meanings: [rule.response.meanings[0], rule.response.meanings[1]],
          why: rule.response.why,
        };
      }
    }

    const spiceSuffix = req.chilli >= 3 ? "!" : req.chilli === 0 ? "." : ".";
    const index = hashString(`${req.text}|${req.chilli}`) % FALLBACK_TEMPLATES.length;
    return FALLBACK_TEMPLATES[index](spiceSuffix);
  }
}
