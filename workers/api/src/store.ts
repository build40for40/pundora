import type { Card, Dials } from "./types.js";

export interface RecapRecord {
  id: string;
  createdAt: string;
  deleteHash: string;
  chatName: string;
  cards: Card[];
}

export interface FeedbackRecord {
  id: string;
  createdAt: string;
  promptVersion: string;
  engine: string;
  path: "lucky" | "edit";
  preset: string;
  dials: Dials;
  signals: Record<string, unknown>;
  bestGroan?: string | null;
  bestGroanAnswered?: boolean;
  /** Card text. Stripped when the recap is deleted, leaving only counts. */
  cards?: { id: string; kind: string; punchline?: string }[];
  cardCount: number;
  deleted?: boolean;
}

/** The recap store over R2. No raw chat is ever written here. */
export class Store {
  constructor(private readonly bucket: R2Bucket) {}

  async putRecap(r: RecapRecord): Promise<void> {
    await this.bucket.put(`recaps/${r.id}.json`, JSON.stringify(r));
  }
  async getRecap(id: string): Promise<RecapRecord | null> {
    const o = await this.bucket.get(`recaps/${id}.json`);
    return o ? ((await o.json()) as RecapRecord) : null;
  }
  async deleteRecap(id: string): Promise<void> {
    await this.bucket.delete(`recaps/${id}.json`);
  }
  async putFeedback(f: FeedbackRecord): Promise<void> {
    await this.bucket.put(`feedback/${f.id}.json`, JSON.stringify(f));
  }
  async getFeedback(id: string): Promise<FeedbackRecord | null> {
    const o = await this.bucket.get(`feedback/${id}.json`);
    return o ? ((await o.json()) as FeedbackRecord) : null;
  }
}

const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const randomToken = (n: number) => b64url(crypto.getRandomValues(new Uint8Array(n)));
export async function sha256(s: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return b64url(new Uint8Array(d));
}
