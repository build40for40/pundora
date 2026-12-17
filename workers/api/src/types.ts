export type ChilliLevel = 0 | 1 | 2 | 3;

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

export interface ApiEnv {
  ANTHROPIC_API_KEY?: string;
  ANTHROPIC_MODEL?: string;
  /** "mock" swaps the model for canned puns. Local dev only. */
  ENGINE?: string;
}

export const MAX_TEXT_LENGTH = 1000;
export const MAX_CONTEXT_LENGTH = 300;
export const DEFAULT_CHILLI: ChilliLevel = 1;
export const DEFAULT_ANTHROPIC_MODEL = "claude-sonnet-5-5";
