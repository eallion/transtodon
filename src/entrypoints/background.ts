/**
 * Background (Chrome service worker / Firefox MV3 event page):
 * - registers the content script only on user-authorized instance origins
 * - dispatches translations through the engine fallback chain
 * - owns the translation cache (lru-cache + local storage)
 * - hosts / forwards to the local engine (offscreen on Chrome, direct on Firefox)
 * - fetches NodeInfo for instance identification
 */
import { browser } from 'wxt/browser';
import { DirectLocalHost, OffscreenLocalHost, type LocalHost } from '../engines/host';
import { createEngineChain } from '../engines/index';
import { LocalEngine } from '../engines/local';
import { BergamotEngine } from '../engines/local-bergamot';
import {
  ModelDownloadConsentRequiredError,
  type TranslateEngine,
  type TranslateOptions,
} from '../engines/types';
import { eventsMessaging, extensionMessaging, type TranslateResponse } from '../messaging';
import { settingsStore } from '../settings/wxt-store';
import { translationCacheKey } from '../utils/cache';
import {
  detectLanguage as detectWithFranc,
  resolveTargetLanguage,
  sameLanguage,
} from '../utils/language';
import { fetchInstanceTranslation } from '../utils/instance-translation';
import { fetchNodeInfo } from '../utils/nodeinfo';
import { matchPatternForOrigin } from '../utils/site';
import { createDefaultTranslationCache } from '../utils/wxt-cache';

const SCRIPT_ID = 'transtodon-content';
const MODEL_HOST_ORIGIN = 'https://storage.googleapis.com';
const NODEINFO_TTL_MS = 24 * 60 * 60 * 1000;
const INSTANCE_TRANSLATION_TTL_MS = 24 * 60 * 60 * 1000;
const INSTANCE_TRANSLATION_FAILURE_TTL_MS = 5 * 60 * 1000;

let lastRegisteredKey: string | null = null;
let registrationQueue: Promise<void> = Promise.resolve();

function syncContentScriptRegistration(): Promise<void> {
  const run = registrationQueue.then(
    syncContentScriptRegistrationNow,
    syncContentScriptRegistrationNow,
  );
  registrationQueue = run.catch(() => undefined);
  return run;
}

async function syncContentScriptRegistrationNow(): Promise<void> {
  const local = await settingsStore.getLocalSettings();
  const activeSites = local.sites.filter((site) => !local.disabledSites.includes(site));
  const key = [...activeSites].sort().join('\n');
  if (key === lastRegisteredKey) return;

  const existing = await browser.scripting.getRegisteredContentScripts({ ids: [SCRIPT_ID] });
  if (existing.length > 0) {
    await browser.scripting.unregisterContentScripts({ ids: [SCRIPT_ID] });
  }
  if (activeSites.length === 0) {
    lastRegisteredKey = key;
    return;
  }

  try {
    await browser.scripting.registerContentScripts([
      {
        id: SCRIPT_ID,
        // WXT emits runtime-registered content scripts to this path.
        js: ['content-scripts/content.js'],
        matches: activeSites.map(matchPatternForOrigin),
        runAt: 'document_idle',
        persistAcrossSessions: true,
      },
    ]);
    lastRegisteredKey = key;
  } catch (error) {
    lastRegisteredKey = null;
    throw error;
  }
}

async function hasModelHostPermission(): Promise<boolean> {
  try {
    return await browser.permissions.contains({ origins: [`${MODEL_HOST_ORIGIN}/*`] });
  } catch {
    return true;
  }
}

export default defineBackground(() => {
  const cache = createDefaultTranslationCache();
  const progressTabs = new Map<string, number>();
  const instanceTranslationCache = new Map<
    string,
    { enabled: boolean | null; checkedAt: number }
  >();
  let localHost: LocalHost | null = null;

  function getLocalHost(): LocalHost {
    if (!localHost) {
      if (import.meta.env.BROWSER === 'chrome') {
        localHost = new OffscreenLocalHost();
      } else {
        const bergamot = new BergamotEngine();
        localHost = new DirectLocalHost(new LocalEngine(null, bergamot));
      }
    }
    return localHost;
  }

  function localProxy(requestId: string): TranslateEngine {
    const host = getLocalHost();
    return {
      id: 'local',
      name: 'Local model',
      async isAvailable() {
        return true;
      },
      async supportedPairs() {
        return [];
      },
      translate(text, source, target, options) {
        return host.translate(text, source, target, { ...options, requestId });
      },
      detectLanguage(text) {
        return host.detectLanguage(text);
      },
    };
  }

  async function handleTranslate(
    text: string,
    source: string,
    target: string,
    requestId: string,
    tabId: number | undefined,
    html: boolean,
  ): Promise<TranslateResponse> {
    const settings = await settingsStore.getSettings();
    const localSettings = await settingsStore.getLocalSettings();
    const effectiveTarget = target || resolveTargetLanguage(settings.targetLanguage);
    const effectiveSource = source || 'auto';

    if (effectiveSource !== 'auto' && sameLanguage(effectiveSource, effectiveTarget)) {
      return { text, provider: 'local', detectedSource: effectiveSource };
    }

    const engineNamespace = [
      settings.engineOrder.join(','),
      localSettings.server.baseUrl.trim(),
      localSettings.ai.baseUrl.trim(),
      localSettings.ai.model.trim(),
    ].join('|');
    const cacheKey = await translationCacheKey(
      text,
      effectiveSource,
      effectiveTarget,
      engineNamespace,
    );
    const cached = await cache.get(cacheKey);
    if (cached) {
      return {
        text: cached.text,
        provider: cached.provider,
        detectedSource: cached.detectedSource ?? undefined,
        cached: true,
      };
    }

    const chain = createEngineChain(settings, localSettings, {
      local: localProxy(requestId),
    });
    const options: TranslateOptions = {
      html,
      onDownloadProgress: (fraction) => {
        if (tabId === undefined || !requestId) return;
        void extensionMessaging
          .sendMessage('downloadProgress', { requestId, fraction }, tabId)
          .catch(() => undefined);
      },
    };

    let result;
    try {
      result = await chain.translate(text, effectiveSource, effectiveTarget, options);
    } catch (error) {
      if (!(error instanceof ModelDownloadConsentRequiredError)) throw error;
      if (!(await hasModelHostPermission())) {
        throw new Error('transtodon:model-permission-required', { cause: error });
      }
      const approved =
        tabId === undefined
          ? false
          : await extensionMessaging
              .sendMessage(
                'requestConsent',
                {
                  pair: error.pair,
                  source: error.source,
                  target: error.target,
                  approxBytes: error.approxBytes,
                  fileCount: error.fileCount,
                },
                tabId,
              )
              .catch(() => false);
      if (!approved) throw new Error('transtodon:download-declined', { cause: error });
      result = await chain.translate(text, effectiveSource, effectiveTarget, {
        ...options,
        allowDownload: true,
      });
    }

    await cache.set(cacheKey, {
      text: result.text,
      provider: result.provider,
      detectedSource: result.detectedSource ?? null,
    });
    return {
      text: result.text,
      provider: result.provider,
      detectedSource: result.detectedSource,
    };
  }

  extensionMessaging.onMessage('translate', async (message) => {
    const { text, source, target, requestId, html } = message.data;
    const tabId = message.sender.tab?.id;
    if (tabId !== undefined && requestId) progressTabs.set(requestId, tabId);
    try {
      return await handleTranslate(text, source, target, requestId, tabId, html === true);
    } finally {
      if (requestId) progressTabs.delete(requestId);
    }
  });

  extensionMessaging.onMessage('detectLanguage', ({ data }) => ({
    language: detectWithFranc(data.text),
  }));

  extensionMessaging.onMessage('getEngineStatus', async ({ data }) => {
    const localSettings = await settingsStore.getLocalSettings();
    const host = getLocalHost();
    const local = await host.availability(data.source, data.target).catch(() => ({
      chromeTranslator: 'unavailable' as const,
      bergamot: { state: 'unsupported' as const },
    }));
    const models = await host.listModels().catch(() => []);
    return {
      local,
      serverConfigured: localSettings.server.baseUrl.trim() !== '',
      aiConfigured: localSettings.ai.baseUrl.trim() !== '' && localSettings.ai.model.trim() !== '',
      models,
    };
  });

  extensionMessaging.onMessage('downloadModel', async ({ data }) => {
    const host = getLocalHost();
    return host.downloadModel(data.source, data.target, {
      onDownloadProgress: (fraction) => {
        void eventsMessaging
          .sendMessage('modelProgress', {
            source: data.source,
            target: data.target,
            fraction,
          })
          .catch(() => undefined);
      },
    });
  });

  extensionMessaging.onMessage('listModels', () => getLocalHost().listModels());

  extensionMessaging.onMessage('deleteModel', async ({ data }) => {
    await getLocalHost().deleteModel(data.pair);
  });

  extensionMessaging.onMessage('getNodeInfo', async ({ data }) => {
    const local = await settingsStore.getLocalSettings();
    const cached = local.instances[data.origin];
    if (cached && !data.refresh && Date.now() - cached.checkedAt < NODEINFO_TTL_MS) {
      return cached;
    }
    const info = await fetchNodeInfo(data.origin);
    await settingsStore.updateLocalSettings({
      instances: { [data.origin]: info },
    });
    return info;
  });

  extensionMessaging.onMessage('getInstanceTranslation', async ({ data }) => {
    const origin = data.origin.replace(/\/+$/, '');
    const cached = instanceTranslationCache.get(origin);
    const ttl =
      cached?.enabled === null ? INSTANCE_TRANSLATION_FAILURE_TTL_MS : INSTANCE_TRANSLATION_TTL_MS;
    if (cached && Date.now() - cached.checkedAt < ttl) return cached.enabled;
    const enabled = await fetchInstanceTranslation(origin);
    instanceTranslationCache.set(origin, { enabled, checkedAt: Date.now() });
    return enabled;
  });

  eventsMessaging.onMessage('localProgress', ({ data }) => {
    const tabId = progressTabs.get(data.requestId);
    if (tabId === undefined) return;
    void extensionMessaging
      .sendMessage(
        'downloadProgress',
        { requestId: data.requestId, fraction: data.fraction },
        tabId,
      )
      .catch(() => undefined);
  });

  void syncContentScriptRegistration().catch((error: unknown) => {
    console.warn('[transtodon] content script registration failed', error);
  });
  settingsStore.onLocalSettingsChanged(() => {
    void syncContentScriptRegistration().catch((error: unknown) => {
      console.warn('[transtodon] content script registration failed', error);
    });
  });
});
