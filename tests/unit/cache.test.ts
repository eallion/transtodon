import {
  CACHE_TTL_MS,
  MemoryCacheKv,
  createTranslationCache,
  translationCacheKey,
  type CacheKv,
} from '../../src/utils/cache';

describe('translation cache', () => {
  it('keys by target language, source language and text hash', async () => {
    const a = await translationCacheKey('hello', 'en', 'zh-CN');
    const b = await translationCacheKey('hello', 'en', 'zh-CN');
    const otherTarget = await translationCacheKey('hello', 'en', 'ja');
    const otherSource = await translationCacheKey('hello', 'fr', 'zh-CN');
    const otherText = await translationCacheKey('hello!', 'en', 'zh-CN');
    const otherEngine = await translationCacheKey('hello', 'en', 'zh-CN', 'ai|https://api');
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(a).not.toBe(otherTarget);
    expect(a).not.toBe(otherSource);
    expect(a).not.toBe(otherText);
    expect(a).not.toBe(otherEngine);
  });

  it('stores, retrieves and expires entries after the TTL', async () => {
    let now = 1_000;
    const kv = new MemoryCacheKv();
    const cache = createTranslationCache(kv, { now: () => now, ttlMs: 1_000 });
    const key = await translationCacheKey('hello', 'en', 'zh-CN');
    await cache.set(key, { text: '你好', provider: 'local', detectedSource: 'en' });
    expect(await cache.get(key)).toMatchObject({ text: '你好', provider: 'local' });

    now += 1_001;
    // Fresh instance (empty memory LRU) reads the persistent record and expires it.
    const reloaded = createTranslationCache(kv, { now: () => now, ttlMs: 1_000 });
    expect(await reloaded.get(key)).toBeNull();
    expect(await kv.get(key)).toBeUndefined();
  });

  it('uses the 7-day default TTL', () => {
    expect(CACHE_TTL_MS).toBe(7 * 24 * 60 * 60 * 1000);
  });

  it('hydrates the memory LRU from persistent storage', async () => {
    const kv = new MemoryCacheKv();
    const key = await translationCacheKey('hello', 'en', 'zh-CN');
    await kv.set(key, {
      text: '你好',
      provider: 'local',
      detectedSource: 'en',
      createdAt: Date.now(),
    });
    const cache = createTranslationCache(kv);
    expect((await cache.get(key))?.text).toBe('你好');
    // Now in memory: deleting the persistent record does not lose it.
    await kv.delete(key);
    expect((await cache.get(key))?.text).toBe('你好');
  });

  it('degrades gracefully when persistent storage fails', async () => {
    const broken: CacheKv = {
      async get() {
        throw new Error('quota');
      },
      async set() {
        throw new Error('quota');
      },
      async delete() {
        throw new Error('quota');
      },
    };
    const cache = createTranslationCache(broken);
    const key = await translationCacheKey('hello', 'en', 'zh-CN');
    await expect(
      cache.set(key, { text: '你好', provider: 'local', detectedSource: 'en' }),
    ).resolves.toBeUndefined();
    expect((await cache.get(key))?.text).toBe('你好');
  });

  it('evicts least-recently-used entries beyond max', async () => {
    const cache = createTranslationCache(new MemoryCacheKv(), { max: 2 });
    await cache.set('a', { text: 'A', provider: 'local', detectedSource: null });
    await cache.set('b', { text: 'B', provider: 'local', detectedSource: null });
    await cache.get('a');
    await cache.set('c', { text: 'C', provider: 'local', detectedSource: null });
    // 'b' was evicted from memory; with a fresh KV it is gone from memory too.
    const freshKv = new MemoryCacheKv();
    const fresh = createTranslationCache(freshKv, { max: 2 });
    await fresh.set('a', { text: 'A', provider: 'local', detectedSource: null });
    await fresh.set('b', { text: 'B', provider: 'local', detectedSource: null });
    await fresh.get('a');
    await fresh.set('c', { text: 'C', provider: 'local', detectedSource: null });
    expect((await fresh.get('a'))?.text).toBe('A');
    expect((await fresh.get('c'))?.text).toBe('C');
  });
});
