/**
 * Translation cache: in-memory LRU (`lru-cache`) + persistent KV storage.
 * Key = hash of (target language, source language, engine namespace, post
 * text), so the same text translated to the same target by the same engine
 * configuration is never sent to an engine twice.
 * Entries expire after 7 days.
 */
import { LRUCache } from 'lru-cache';

export interface CachedTranslation {
  text: string;
  provider: string;
  detectedSource: string | null;
  createdAt: number;
}

export const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const CACHE_MAX_ENTRIES = 500;

export interface CacheKv {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<void>;
}

export class MemoryCacheKv implements CacheKv {
  private readonly map = new Map<string, unknown>();
  async get(key: string): Promise<unknown> {
    return this.map.get(key);
  }
  async set(key: string, value: unknown): Promise<void> {
    this.map.set(key, value);
  }
  async delete(key: string): Promise<void> {
    this.map.delete(key);
  }
}

export interface TranslationCache {
  get(key: string): Promise<CachedTranslation | null>;
  set(key: string, entry: Omit<CachedTranslation, 'createdAt'>): Promise<void>;
  delete(key: string): Promise<void>;
}

function isCachedTranslation(value: unknown): value is CachedTranslation {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.text === 'string' &&
    typeof v.provider === 'string' &&
    typeof v.createdAt === 'number' &&
    (v.detectedSource === null || typeof v.detectedSource === 'string')
  );
}

export interface TranslationCacheOptions {
  max?: number;
  ttlMs?: number;
  now?: () => number;
}

export function createTranslationCache(
  kv: CacheKv,
  options: TranslationCacheOptions = {},
): TranslationCache {
  const now = options.now ?? (() => Date.now());
  const ttlMs = options.ttlMs ?? CACHE_TTL_MS;
  const lru = new LRUCache<string, CachedTranslation>({
    max: options.max ?? CACHE_MAX_ENTRIES,
    ttl: ttlMs,
  });

  return {
    async get(key) {
      const inMemory = lru.get(key);
      if (inMemory) return inMemory;
      let raw: unknown;
      try {
        raw = await kv.get(key);
      } catch {
        return null; // cache is best-effort, never block translation
      }
      if (!isCachedTranslation(raw)) return null;
      if (raw.createdAt + ttlMs <= now()) {
        void kv.delete(key).catch(() => undefined);
        return null;
      }
      lru.set(key, raw);
      return raw;
    },
    async set(key, entry) {
      const record: CachedTranslation = { ...entry, createdAt: now() };
      lru.set(key, record);
      try {
        await kv.set(key, record);
      } catch {
        // best-effort: quota/private-mode failures must not break translation
      }
    },
    async delete(key) {
      lru.delete(key);
      try {
        await kv.delete(key);
      } catch {
        // ignore
      }
    },
  };
}

/** Stable cache key: SHA-256 of target + source + engine namespace + text. */
export async function translationCacheKey(
  text: string,
  source: string,
  target: string,
  namespace = '',
): Promise<string> {
  const payload = `${target}\n${source}\n${namespace}\n${text}`;
  const subtle = globalThis.crypto?.subtle;
  if (subtle) {
    const digest = await subtle.digest('SHA-256', new TextEncoder().encode(payload));
    return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  // FNV-1a fallback for environments without WebCrypto.
  let hash = 0x811c9dc5;
  for (let i = 0; i < payload.length; i += 1) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `fnv-${(hash >>> 0).toString(16)}-${payload.length}`;
}
