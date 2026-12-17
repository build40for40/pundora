import type { WrappedDeck } from "./types.js";

export const DEFAULT_RECAP_TTL_SECONDS = 2_592_000; // 30 days
export const RECAP_KEY_PREFIX = "recap:";

export interface RecapStore {
  put(id: string, deck: WrappedDeck, ttlSeconds: number): Promise<void>;
  get(id: string): Promise<WrappedDeck | null>;
}

export type KvStoreLike = Pick<KVNamespace, "get" | "put">;

export interface R2ObjectLike {
  text(): Promise<string>;
}

export interface R2BucketLike {
  get(key: string): Promise<R2ObjectLike | null>;
  put(key: string, value: string): Promise<unknown>;
}

export const R2_WRAPPED_PREFIX = "wrapped/";

interface R2WrappedRecord {
  deck: WrappedDeck;
  expiresAt: number;
}

export class R2RecapStore implements RecapStore {
  private readonly bucket: R2BucketLike;
  private readonly now: () => number;

  constructor(bucket: R2BucketLike, now: () => number = () => Date.now()) {
    this.bucket = bucket;
    this.now = now;
  }

  async put(id: string, deck: WrappedDeck, ttlSeconds: number): Promise<void> {
    const record: R2WrappedRecord = {
      deck,
      expiresAt: this.now() + ttlSeconds * 1000,
    };
    await this.bucket.put(`${R2_WRAPPED_PREFIX}${id}.json`, JSON.stringify(record));
  }

  async get(id: string): Promise<WrappedDeck | null> {
    const obj = await this.bucket.get(`${R2_WRAPPED_PREFIX}${id}.json`);
    if (!obj) return null;
    try {
      const parsed = JSON.parse(await obj.text()) as R2WrappedRecord;
      if (typeof parsed.expiresAt === "number" && this.now() >= parsed.expiresAt) {
        return null;
      }
      return parsed.deck ?? null;
    } catch {
      return null;
    }
  }
}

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
