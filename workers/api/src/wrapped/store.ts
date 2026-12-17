import type { WrappedDeck } from "./types.js";

export const DEFAULT_RECAP_TTL_SECONDS = 2_592_000; // 30 days
export const RECAP_KEY_PREFIX = "recap:";

export interface RecapStore {
  put(id: string, deck: WrappedDeck, ttlSeconds: number): Promise<void>;
  get(id: string): Promise<WrappedDeck | null>;
}

export type KvStoreLike = Pick<KVNamespace, "get" | "put">;

export class KvRecapStore implements RecapStore {
  private readonly kv: KvStoreLike;

  constructor(kv: KvStoreLike) {
    this.kv = kv;
  }

  async put(id: string, deck: WrappedDeck, ttlSeconds: number): Promise<void> {
    await this.kv.put(`${RECAP_KEY_PREFIX}${id}`, JSON.stringify(deck), {
      expirationTtl: ttlSeconds,
    });
  }

  async get(id: string): Promise<WrappedDeck | null> {
    const raw = await this.kv.get(`${RECAP_KEY_PREFIX}${id}`);
    if (raw === null) return null;
    try {
      return JSON.parse(raw) as WrappedDeck;
    } catch {
      return null;
    }
  }
}

interface MemoryEntry {
  raw: string;
  expiresAt: number;
}

export class MemoryRecapStore implements RecapStore {
  private readonly entries = new Map<string, MemoryEntry>();
  private readonly now: () => number;

  constructor(now: () => number = () => Date.now()) {
    this.now = now;
  }

  async put(id: string, deck: WrappedDeck, ttlSeconds: number): Promise<void> {
    const expiresAt = this.now() + ttlSeconds * 1000;
    this.entries.set(`${RECAP_KEY_PREFIX}${id}`, {
      raw: JSON.stringify(deck),
      expiresAt,
    });
  }

  async get(id: string): Promise<WrappedDeck | null> {
    const key = `${RECAP_KEY_PREFIX}${id}`;
    const entry = this.entries.get(key);
    if (!entry) return null;
    if (this.now() >= entry.expiresAt) {
      this.entries.delete(key);
      return null;
    }
    return JSON.parse(entry.raw) as WrappedDeck;
  }
}
