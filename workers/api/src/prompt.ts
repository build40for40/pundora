import {
  buildSinglePunSystemPrompt,
  PROMPT_V03_VERSION,
} from "./prompt-v03.js";
import type { ChilliLevel, PunRequest } from "./types.js";

/** Single canonical pun prompt version, sourced from `prompt-v03.ts` (`PUN_CORE_V03`). */
export const PROMPT_VERSION = PROMPT_V03_VERSION;

export const CHILLI_PROFILES: Record<
  ChilliLevel,
  { label: string; guidance: string }
> = {
  0: {
    label: "0 - Clean",
    guidance: "Fine in front of a client. No teasing people.",
  },
  1: {
    label: "1 - Dad Joke",
    guidance: "Warm, daft, shameless. Tease things and situations, not people. No innuendo.",
  },
  2: {
    label: "2 - Playful & Cheeky",
    guidance: "Playful teasing of the people in the room about something they said or did, or a pun that nearly swears.",
  },
  3: {
    label: "3 - Maximum Spice",
    guidance: "Bold teasing of people who are up for it, and a knowing wink. The rude meaning is implied, never described.",
  },
};

export function buildPunSystemPrompt(): string {
  return buildSinglePunSystemPrompt();
}

export function buildPunUserPrompt(request: PunRequest): string {
  const chilliProfile = CHILLI_PROFILES[request.chilli];
  const parts = [
    `<chilli_level>${chilliProfile.label}: ${chilliProfile.guidance}</chilli_level>`,
  ];

  if (request.context && request.context.trim().length > 0) {
    parts.push(`<room_context>${request.context.trim()}</room_context>`);
  }

  parts.push(`<input_text>${request.text.trim()}</input_text>`);
  parts.push(
    "Generate one pun (12 words or fewer) for <input_text> following the pun core and chilli level. Return strict JSON only."
  );

  return parts.join("\n\n");
}
