/**
 * Default settings store for extension contexts, backed by WXT's storage
 * API (typed wrapper around browser.storage with sync/local areas).
 */
import { storage } from 'wxt/utils/storage';
import {
  DEFAULT_LOCAL_SETTINGS,
  DEFAULT_SETTINGS,
  sanitizeLocalSettings,
  sanitizeSettings,
  type LocalSettings,
  type Settings,
} from './schema';
import type { SettingsStore } from './store';

const settingsItem = storage.defineItem<Settings>('sync:settings', {
  fallback: DEFAULT_SETTINGS,
});
const localItem = storage.defineItem<LocalSettings>('local:localSettings', {
  fallback: DEFAULT_LOCAL_SETTINGS,
});

let updateQueue: Promise<unknown> = Promise.resolve();
function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const run = updateQueue.then(task, task);
  updateQueue = run.catch(() => undefined);
  return run;
}

export const settingsStore: SettingsStore = {
  async getSettings() {
    return sanitizeSettings(await settingsItem.getValue());
  },
  updateSettings(patch) {
    return enqueue(async () => {
      const next = sanitizeSettings({ ...(await this.getSettings()), ...patch });
      await settingsItem.setValue(next);
      return next;
    });
  },
  async getLocalSettings() {
    return sanitizeLocalSettings(await localItem.getValue());
  },
  updateLocalSettings(patch) {
    return enqueue(async () => {
      const current = await this.getLocalSettings();
      const next = sanitizeLocalSettings({
        ...current,
        ...patch,
        server: { ...current.server, ...(patch.server ?? {}) },
        ai: { ...current.ai, ...(patch.ai ?? {}) },
        instances: { ...current.instances, ...(patch.instances ?? {}) },
      });
      await localItem.setValue(next);
      return next;
    });
  },
  onSettingsChanged(cb) {
    return settingsItem.watch((newValue) => cb(sanitizeSettings(newValue)));
  },
  onLocalSettingsChanged(cb) {
    return localItem.watch((newValue) => cb(sanitizeLocalSettings(newValue)));
  },
};
