import type { PunEngine } from "./cards.js";
import { generatePunWithClaude } from "./claude.js";
import { mockPun } from "./mock.js";
import { PROMPT_VERSION } from "./prompt.js";
import { DEFAULT_ANTHROPIC_MODEL, type ApiEnv, type ChilliLevel, type Dials } from "./types.js";

/** The old single chilli level, from the five dials, until Nic's v0.2 prompt takes the dials as they are. */
export function chilliFromDials(d: Dials): ChilliLevel {
  return Math.max(0, Math.min(3, Math.round(((d.appetite + d.cheek + d.innuendo) / 3) * 0.75))) as ChilliLevel;
}

export interface EngineChoice {
  name: "mock" | "claude";
  promptVersion: string;
  engine: PunEngine;
}

export function pickEngine(env: ApiEnv, fetchImpl?: typeof fetch): EngineChoice | null {
  if (env.ENGINE === "mock") {
    return {
      name: "mock",
      promptVersion: "mock",
      engine: {
        pun: async (text, dials, seed, context) =>
          mockPun({ text, chilli: chilliFromDials(dials), context }, seed),
      },
    };
  }
  const apiKey = env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) return null;
  return {
    name: "claude",
    promptVersion: PROMPT_VERSION,
    engine: {
      pun: (text, dials, _seed, context) =>
        generatePunWithClaude({
          apiKey,
          model: env.ANTHROPIC_MODEL?.trim() || DEFAULT_ANTHROPIC_MODEL,
          request: { text, chilli: chilliFromDials(dials), context },
          fetchImpl,
        }),
    },
  };
}
