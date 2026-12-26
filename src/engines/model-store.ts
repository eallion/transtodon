/**
 * Storage for downloaded bergamot language packs (PLAN §1.1, stage 4).
 *
 * Primary backend is Cache Storage (the same backend Firefox Translations
 * uses); IndexedDB is the fallback where Cache Storage is unavailable, and
 * an in-memory store backs unit tests. The backend is
 * injectable so the download/management logic is fully testable without
 * real model files.
 *
 * Note: Cache Storage / IndexedDB are origin-scoped. In an extension page
 * or background context the origin is the extension, so packs downloaded
 * from the options page are visible there; a content script sees the
 * page origin instead. Hosting the bergamot runtime in the background
 * (see README 待确认清单) is what makes options-page downloads usable
 * from content scripts.
 */

export interface ModelPackMeta {
  /** e.g. "en-zh" (bergamot codes, see normalizeBergamotCode). */
  pair: string;
  source: string;
  target: string;
  architecture?: string;
  /** File roles stored for this pack, e.g. ["model", "lexicalShortlist", "vocab"]. */
  fileRoles: string[];
  /** Sum of stored (decompressed) file sizes. */
  totalBytes: number;
  downloadedAt: number;
}

export interface StoredModelPack {
  meta: ModelPackMeta;
  files: Record<string, ArrayBuffer>;
}

export interface ModelStore {
  list(): Promise<ModelPackMeta[]>;
  get(pair: string): Promise<StoredModelPack | null>;
  has(pair: string): Promise<boolean>;
  put(pack: StoredModelPack): Promise<void>;
  delete(pair: string): Promise<void>;
}

export class MemoryModelStore implements ModelStore {
  private readonly packs = new Map<string, StoredModelPack>();

  async list(): Promise<ModelPackMeta[]> {
    return [...this.packs.values()]
      .map((pack) => pack.meta)
      .sort((a, b) => a.pair.localeCompare(b.pair));
  }

  async get(pair: string): Promise<StoredModelPack | null> {
    return this.packs.get(pair) ?? null;
  }

  async has(pair: string): Promise<boolean> {
    return this.packs.has(pair);
  }

  async put(pack: StoredModelPack): Promise<void> {
    this.packs.set(pack.meta.pair, pack);
  }

  async delete(pair: string): Promise<void> {
    this.packs.delete(pair);
  }
}

/* ------------------------------------------------------------------ */
/* Cache Storage backend                                               */
/* ------------------------------------------------------------------ */

const CACHE_NAME = 'transtodon-bergamot-v1';
const KEY_PREFIX = 'https://transtodon.invalid/bergamot/';

function metaKey(pair: string): string {
  return `${KEY_PREFIX}${encodeURIComponent(pair)}/meta.json`;
}

function fileKey(pair: string, role: string): string {
  return `${KEY_PREFIX}${encodeURIComponent(pair)}/${encodeURIComponent(role)}.bin`;
}

export class CacheStorageModelStore implements ModelStore {
  constructor(private readonly cachesLike: CacheStorage) {}

  private cache(): Promise<Cache> {
    return this.cachesLike.open(CACHE_NAME);
  }

  async list(): Promise<ModelPackMeta[]> {
    const cache = await this.cache();
    const metas: ModelPackMeta[] = [];
    for (const request of await cache.keys()) {
      if (!request.url.endsWith('/meta.json')) continue;
      const response = await cache.match(request);
      if (!response) continue;
      try {
        metas.push((await response.json()) as ModelPackMeta);
      } catch {
        // Skip a corrupt meta entry rather than failing the whole list.
      }
    }
    return metas.sort((a, b) => a.pair.localeCompare(b.pair));
  }

  async get(pair: string): Promise<StoredModelPack | null> {
    const cache = await this.cache();
    const metaResponse = await cache.match(metaKey(pair));
    if (!metaResponse) return null;
    const meta = (await metaResponse.json()) as ModelPackMeta;
    const files: Record<string, ArrayBuffer> = {};
    for (const role of meta.fileRoles) {
      const response = await cache.match(fileKey(pair, role));
      if (!response) return null; // incomplete pack: treat as not downloaded
      files[role] = await response.arrayBuffer();
    }
    return { meta, files };
  }

  async has(pair: string): Promise<boolean> {
    const cache = await this.cache();
    return (await cache.match(metaKey(pair))) !== undefined;
  }

  async put(pack: StoredModelPack): Promise<void> {
    const cache = await this.cache();
    for (const [role, buffer] of Object.entries(pack.files)) {
      await cache.put(
        fileKey(pack.meta.pair, role),
        new Response(buffer, { headers: { 'content-type': 'application/octet-stream' } }),
      );
    }
    // Meta last: its presence marks the pack as completely downloaded.
    await cache.put(
      metaKey(pack.meta.pair),
      new Response(JSON.stringify(pack.meta), {
        headers: { 'content-type': 'application/json' },
      }),
    );
  }

  async delete(pair: string): Promise<void> {
    const cache = await this.cache();
    const metaResponse = await cache.match(metaKey(pair));
    if (metaResponse) {
      try {
        const meta = (await metaResponse.json()) as ModelPackMeta;
        for (const role of meta.fileRoles) await cache.delete(fileKey(pair, role));
      } catch {
        // Fall through and still remove the meta entry.
      }
    }
    await cache.delete(metaKey(pair));
  }
}

/* ------------------------------------------------------------------ */
/* IndexedDB backend                                                   */
/* ------------------------------------------------------------------ */

const IDB_NAME = 'transtodon-bergamot';
const IDB_STORE = 'packs';

function idbRequest<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'));
  });
}

export class IndexedDbModelStore implements ModelStore {
  private dbPromise: Promise<IDBDatabase> | null = null;

  constructor(private readonly factory: IDBFactory) {}

  private db(): Promise<IDBDatabase> {
    if (!this.dbPromise) {
      this.dbPromise = new Promise((resolve, reject) => {
        const open = this.factory.open(IDB_NAME, 1);
        open.onupgradeneeded = () => {
          open.result.createObjectStore(IDB_STORE, { keyPath: 'meta.pair' });
        };
        open.onsuccess = () => resolve(open.result);
        open.onerror = () => reject(open.error ?? new Error('IndexedDB open failed'));
      });
    }
    return this.dbPromise;
  }

  private async store(mode: IDBTransactionMode): Promise<IDBObjectStore> {
    const db = await this.db();
    return db.transaction(IDB_STORE, mode).objectStore(IDB_STORE);
  }

  async list(): Promise<ModelPackMeta[]> {
    const packs = await idbRequest(
      (await this.store('readonly')).getAll() as IDBRequest<StoredModelPack[]>,
    );
    return packs.map((pack) => pack.meta).sort((a, b) => a.pair.localeCompare(b.pair));
  }

  async get(pair: string): Promise<StoredModelPack | null> {
    const pack = await idbRequest(
      (await this.store('readonly')).get(pair) as IDBRequest<StoredModelPack | undefined>,
    );
    return pack ?? null;
  }

  async has(pair: string): Promise<boolean> {
    return (await this.get(pair)) !== null;
  }

  async put(pack: StoredModelPack): Promise<void> {
    await idbRequest((await this.store('readwrite')).put(pack));
  }

  async delete(pair: string): Promise<void> {
    await idbRequest((await this.store('readwrite')).delete(pair));
  }
}

/** Cache Storage first, IndexedDB fallback, memory last (tests/SSR). */
export function createDefaultModelStore(): ModelStore {
  const g = globalThis as Record<string, unknown>;
  if (g.caches && typeof (g.caches as CacheStorage).open === 'function') {
    return new CacheStorageModelStore(g.caches as CacheStorage);
  }
  if (g.indexedDB) return new IndexedDbModelStore(g.indexedDB as IDBFactory);
  return new MemoryModelStore();
}
