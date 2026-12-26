import {
  BUTTON_POSITIONS,
  DEFAULT_LOCAL_SETTINGS,
  DEFAULT_SETTINGS,
  UI_LOCALES,
  sanitizeLocalSettings,
  sanitizeSettings,
} from '../../src/settings/schema';
import {
  createSettingsStore,
  type StorageChangeLike,
  type StorageLike,
} from '../../src/settings/store';

function fakeStorage(): StorageLike & {
  syncData: Map<string, unknown>;
  localData: Map<string, unknown>;
  emit(changes: Record<string, StorageChangeLike>, area: string): void;
} {
  const syncData = new Map<string, unknown>();
  const localData = new Map<string, unknown>();
  const listeners = new Set<
    (changes: Record<string, StorageChangeLike>, areaName: string) => void
  >();
  const area = (data: Map<string, unknown>) => ({
    async get(keys: string[]) {
      const out: Record<string, unknown> = {};
      for (const k of keys) if (data.has(k)) out[k] = structuredClone(data.get(k));
      return out;
    },
    async set(items: Record<string, unknown>) {
      for (const [k, v] of Object.entries(items)) data.set(k, structuredClone(v));
    },
  });
  return {
    sync: area(syncData),
    local: area(localData),
    syncData,
    localData,
    onChanged: {
      addListener: (cb) => listeners.add(cb),
      removeListener: (cb) => listeners.delete(cb),
    },
    emit(changes, areaName) {
      for (const cb of listeners) cb(changes, areaName);
    },
  };
}

describe('sanitizeSettings', () => {
  it('returns defaults for empty/garbage input', () => {
    expect(sanitizeSettings(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(sanitizeSettings('nope')).toEqual(DEFAULT_SETTINGS);
    expect(sanitizeSettings(null)).toEqual(DEFAULT_SETTINGS);
  });

  it('orders button positions below then above and defaults to below/replace', () => {
    expect(BUTTON_POSITIONS).toEqual(['below', 'above']);
    expect(DEFAULT_SETTINGS.buttonPosition).toBe('below');
    expect(DEFAULT_SETTINGS.presentationMode).toBe('replace');
    expect(DEFAULT_SETTINGS.buttonVisibility).toBe('language');
    expect(DEFAULT_SETTINGS.forcePluginTranslation).toBe(false);
    expect(DEFAULT_SETTINGS.translateProfileBio).toBe(true);
    expect(DEFAULT_SETTINGS.translateAboutPage).toBe(true);
    expect(UI_LOCALES).toEqual(['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'de', 'fr', 'es', 'pt', 'ru']);
    expect(sanitizeSettings({ uiLanguage: 'ja' }).uiLanguage).toBe('ja');
    expect(sanitizeSettings({ uiLanguage: 'xx' }).uiLanguage).toBe('auto');
  });

  it('keeps valid values and drops invalid ones', () => {
    const s = sanitizeSettings({
      buttonPosition: 'below',
      presentationMode: 'sideways',
      targetLanguage: 'ja',
      knownLanguages: ['en', 'en', '', 42, 'zh-CN'],
      autoTranslateConcurrency: 99,
      autoTranslate: 'yes',
    });
    expect(s.buttonPosition).toBe('below');
    expect(s.presentationMode).toBe('replace');
    expect(s.targetLanguage).toBe('ja');
    expect(s.knownLanguages).toEqual(['en', 'zh-CN']);
    expect(s.autoTranslateConcurrency).toBe(8);
    expect(s.autoTranslate).toBe(false);
    expect(s.buttonVisibility).toBe('language');
    expect(s.forcePluginTranslation).toBe(false);
    expect(s.translateProfileBio).toBe(true);
    expect(s.translateAboutPage).toBe(true);
  });

  it('sanitizes button visibility and page-content toggles', () => {
    expect(sanitizeSettings({ buttonVisibility: 'always' }).buttonVisibility).toBe('always');
    expect(sanitizeSettings({ buttonVisibility: 'sometimes' }).buttonVisibility).toBe('language');
    expect(sanitizeSettings({ forcePluginTranslation: true }).forcePluginTranslation).toBe(true);
    expect(sanitizeSettings({ forcePluginTranslation: 'yes' }).forcePluginTranslation).toBe(false);
    expect(sanitizeSettings({ translateProfileBio: false }).translateProfileBio).toBe(false);
    expect(sanitizeSettings({ translateAboutPage: false }).translateAboutPage).toBe(false);
    expect(sanitizeSettings({ translateProfileBio: 'no' }).translateProfileBio).toBe(true);
    expect(sanitizeSettings({ translateAboutPage: 0 }).translateAboutPage).toBe(true);
  });

  it('maps removed corner positions to below', () => {
    for (const legacy of ['top-left', 'top-right', 'bottom-right', 'action-bar']) {
      expect(sanitizeSettings({ buttonPosition: legacy }).buttonPosition).toBe('below');
    }
    expect(sanitizeSettings({ buttonPosition: 'above' }).buttonPosition).toBe('above');
  });

  it('drops unknown keys so secrets cannot enter the sync layer', () => {
    const s = sanitizeSettings({ apiKey: 'secret', server: { apiKey: 'x' } }) as unknown as Record<
      string,
      unknown
    >;
    expect(s.apiKey).toBeUndefined();
    expect(s.server).toBeUndefined();
  });

  it('normalises engine order to contain every engine once', () => {
    expect(sanitizeSettings({ engineOrder: ['ai', 'ai'] }).engineOrder).toEqual([
      'ai',
      'local',
      'server',
    ]);
    expect(sanitizeSettings({ engineOrder: 'local' }).engineOrder).toEqual([
      'local',
      'server',
      'ai',
    ]);
  });
});

describe('sanitizeLocalSettings', () => {
  it('returns defaults for garbage and keeps secrets in local shape', () => {
    expect(sanitizeLocalSettings(undefined)).toEqual(DEFAULT_LOCAL_SETTINGS);
    const local = sanitizeLocalSettings({
      sites: ['https://mastodon.social', 'https://mastodon.social'],
      ai: { apiKey: 'sk-test', model: 'm' },
      server: { protocol: 'bogus', baseUrl: 'https://example.com' },
    });
    expect(local.sites).toEqual(['https://mastodon.social']);
    expect(local.ai.apiKey).toBe('sk-test');
    expect(local.server.protocol).toBe('libretranslate');
    expect(local.server.baseUrl).toBe('https://example.com');
  });

  it('sanitises cached NodeInfo instance records', () => {
    const local = sanitizeLocalSettings({
      instances: {
        'https://mastodon.social': {
          software: 'mastodon',
          version: '5.0.4',
          isFediverse: true,
          checkedAt: 123,
          extra: 'dropped',
        },
        bad: 'nope',
      },
    });
    expect(local.instances['https://mastodon.social']).toEqual({
      origin: 'https://mastodon.social',
      software: 'mastodon',
      version: '5.0.4',
      isFediverse: true,
      checkedAt: 123,
    });
    expect(local.instances.bad).toBeUndefined();
  });
});

describe('settings store layering', () => {
  it('writes sync settings to sync area and local settings to local area only', async () => {
    const storage = fakeStorage();
    const store = createSettingsStore(storage);

    await store.updateSettings({ buttonPosition: 'below' });
    await store.updateLocalSettings({ ai: { baseUrl: '', apiKey: 'sk-test', model: '' } });

    expect(storage.syncData.has('settings')).toBe(true);
    expect(storage.syncData.has('localSettings')).toBe(false);
    expect(storage.localData.has('localSettings')).toBe(true);
    expect(JSON.stringify([...storage.syncData.values()])).not.toContain('sk-test');

    const reloaded = createSettingsStore(storage);
    expect((await reloaded.getSettings()).buttonPosition).toBe('below');
    expect((await reloaded.getLocalSettings()).ai.apiKey).toBe('sk-test');
  });

  it('merges partial updates without clobbering other fields', async () => {
    const store = createSettingsStore(fakeStorage());
    await store.updateSettings({ targetLanguage: 'ja' });
    const next = await store.updateSettings({ buttonPosition: 'above' });
    expect(next.targetLanguage).toBe('ja');
    expect(next.buttonPosition).toBe('above');
  });

  it('notifies on sync changes and unsubscribes', async () => {
    const storage = fakeStorage();
    const store = createSettingsStore(storage);
    const seen: string[] = [];
    const unsubscribe = store.onSettingsChanged((s) => seen.push(s.buttonPosition));

    storage.emit({ settings: { newValue: { buttonPosition: 'below' } } }, 'sync');
    storage.emit({ settings: { newValue: { buttonPosition: 'above' } } }, 'local');
    storage.emit({ other: { newValue: {} } }, 'sync');
    unsubscribe();
    storage.emit({ settings: { newValue: { buttonPosition: 'above' } } }, 'sync');

    expect(seen).toEqual(['below']);
  });
});

describe('settings update serialization', () => {
  it('does not lose concurrent local or sync patches', async () => {
    const store = createSettingsStore(fakeStorage());
    await Promise.all([
      store.updateLocalSettings({
        server: { protocol: 'libretranslate', baseUrl: 'https://a.example', apiKey: '' },
      }),
      store.updateLocalSettings({
        ai: { baseUrl: 'https://b.example/v1', apiKey: 'k', model: 'm' },
      }),
      store.updateSettings({ targetLanguage: 'ja' }),
      store.updateSettings({ buttonPosition: 'above' }),
    ]);
    const local = await store.getLocalSettings();
    expect(local.server.baseUrl).toBe('https://a.example');
    expect(local.ai.baseUrl).toBe('https://b.example/v1');
    expect(local.ai.model).toBe('m');
    const settings = await store.getSettings();
    expect(settings.targetLanguage).toBe('ja');
    expect(settings.buttonPosition).toBe('above');
  });
});
