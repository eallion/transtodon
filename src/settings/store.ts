/**
 * Settings store abstraction with sync/local layering.
 *
 * The storage backend is injectable so unit tests can run against an
 * in-memory fake. In the extension the default singleton lives in
 * `wxt-store.ts` and is backed by WXT's storage API (browser.storage).
 */
import {
  sanitizeLocalSettings,
  sanitizeSettings,
  type LocalSettings,
  type Settings,
} from './schema';

export const SYNC_KEY = 'settings';
export const LOCAL_KEY = 'localSettings';

export interface StorageAreaLike {
  get(keys: string[]): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
}

export interface StorageChangeLike {
  oldValue?: unknown;
  newValue?: unknown;
}

export interface StorageLike {
  sync: StorageAreaLike;
  local: StorageAreaLike;
  onChanged?: {
    addListener(cb: (changes: Record<string, StorageChangeLike>, areaName: string) => void): void;
    removeListener(
      cb: (changes: Record<string, StorageChangeLike>, areaName: string) => void,
    ): void;
  };
}

export interface SettingsStore {
  getSettings(): Promise<Settings>;
  updateSettings(patch: Partial<Settings>): Promise<Settings>;
  getLocalSettings(): Promise<LocalSettings>;
  updateLocalSettings(patch: Partial<LocalSettings>): Promise<LocalSettings>;
  /** Fires when sync settings change (any context). Returns unsubscribe. */
  onSettingsChanged(cb: (settings: Settings) => void): () => void;
  onLocalSettingsChanged(cb: (settings: LocalSettings) => void): () => void;
}

export class MemoryArea implements StorageAreaLike {
  private data = new Map<string, unknown>();
  async get(keys: string[]): Promise<Record<string, unknown>> {
    const out: Record<string, unknown> = {};
    for (const key of keys) {
      if (this.data.has(key)) out[key] = structuredClone(this.data.get(key));
    }
    return out;
  }
  async set(items: Record<string, unknown>): Promise<void> {
    for (const [key, value] of Object.entries(items)) {
      this.data.set(key, structuredClone(value));
    }
  }
}

export function createSettingsStore(storage?: StorageLike): SettingsStore {
  const backend: StorageLike = storage ?? {
    sync: new MemoryArea(),
    local: new MemoryArea(),
  };

  async function getSettings(): Promise<Settings> {
    const raw = await backend.sync.get([SYNC_KEY]);
    return sanitizeSettings(raw[SYNC_KEY]);
  }

  async function getLocalSettings(): Promise<LocalSettings> {
    const raw = await backend.local.get([LOCAL_KEY]);
    return sanitizeLocalSettings(raw[LOCAL_KEY]);
  }

  // Serialize read-modify-write updates so concurrent field edits (e.g.
  // several options-page inputs blurring together) never lose a patch.
  let updateQueue: Promise<unknown> = Promise.resolve();
  function enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = updateQueue.then(task, task);
    updateQueue = run.catch(() => undefined);
    return run;
  }

  return {
    getSettings,
    updateSettings(patch) {
      return enqueue(async () => {
        const next = sanitizeSettings({ ...(await getSettings()), ...patch });
        await backend.sync.set({ [SYNC_KEY]: next });
        return next;
      });
    },
    getLocalSettings,
    updateLocalSettings(patch) {
      return enqueue(async () => {
        const current = await getLocalSettings();
        const next = sanitizeLocalSettings({
          ...current,
          ...patch,
          server: { ...current.server, ...(patch.server ?? {}) },
          ai: { ...current.ai, ...(patch.ai ?? {}) },
          instances: { ...current.instances, ...(patch.instances ?? {}) },
        });
        await backend.local.set({ [LOCAL_KEY]: next });
        return next;
      });
    },
    onSettingsChanged(cb) {
      if (!backend.onChanged) return () => {};
      const listener = (changes: Record<string, StorageChangeLike>, areaName: string) => {
        if (areaName === 'sync' && changes[SYNC_KEY]) {
          cb(sanitizeSettings(changes[SYNC_KEY].newValue));
        }
      };
      backend.onChanged.addListener(listener);
      return () => backend.onChanged?.removeListener(listener);
    },
    onLocalSettingsChanged(cb) {
      if (!backend.onChanged) return () => {};
      const listener = (changes: Record<string, StorageChangeLike>, areaName: string) => {
        if (areaName === 'local' && changes[LOCAL_KEY]) {
          cb(sanitizeLocalSettings(changes[LOCAL_KEY].newValue));
        }
      };
      backend.onChanged.addListener(listener);
      return () => backend.onChanged?.removeListener(listener);
    },
  };
}
