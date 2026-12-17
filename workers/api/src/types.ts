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
  OPENAI_API_KEY?: string;
  OPENAI_MODEL?: string;
  /** "mock" swaps the model for canned puns. Local dev only. */
  ENGINE?: string;
  /** Where share links point, when the request URL is not the public one (the local rig). */
  PUBLIC_BASE?: string;
  /** The recap store. Missing in production until the bucket exists. */
  RECAPS?: R2Bucket;
  /** The viewer's pictures, logos and fonts (workers/api/public). */
  ASSETS?: Fetcher;
}

export const MAX_TEXT_LENGTH = 1000;
export const MAX_CONTEXT_LENGTH = 300;
export const DEFAULT_CHILLI: ChilliLevel = 1;
export const DEFAULT_OPENAI_MODEL = "gpt-6.2-sol";
export const DEFAULT_ANTHROPIC_MODEL = DEFAULT_OPENAI_MODEL;

export interface Dials {
  appetite: number;
  cheek: number;
  innuendo: number;
  groan: number;
  reach: number;
}

export const DEFAULT_DIALS: Dials = { appetite: 2, cheek: 1, innuendo: 0, groan: 2, reach: 2 };

export type CardColour = "baize" | "custard" | "violet" | "port" | "paper";

export interface Card {
  id: string;
  kind: "cover" | "pun" | "persona" | "share" | "story" | "toast" | "poem";
  colour: CardColour;
  image?: string;
  kicker?: string;
  title?: string;
  number?: string;
  label?: string;
  body?: string;
  people?: string[];
  verses?: string[];
  toasts?: { title: string; body: string }[];
  setup?: string;
  punchline?: string;
  reveal?: { a: string; b: string };
  quote?: { speaker: string; text: string; when: string };
  persona?: { archetype: string; person: string; story: string; toast: string; figures: { label: string; value: string }[] };
  tiles?: { label: string; value: string }[];
  alt: string;
}
