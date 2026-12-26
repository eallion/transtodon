/**
 * Default translation cache for extension contexts: lru-cache in memory,
 * persisted to browser local storage via WXT storage.
 */
import { storage } from 'wxt/utils/storage';
import { createTranslationCache, type CacheKv, type TranslationCache } from './cache';

const kv: CacheKv = {
  async get(key) {
    return storage.getItem(`local:cache:${key}`);
  },
  async set(key, value) {
    await storage.setItem(`local:cache:${key}`, value);
  },
  async delete(key) {
    await storage.removeItem(`local:cache:${key}`);
  },
};

export function createDefaultTranslationCache(): TranslationCache {
  return createTranslationCache(kv);
}
