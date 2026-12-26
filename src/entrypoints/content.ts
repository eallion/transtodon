/**
 * Content script entry. Runtime-registered by the background script only
 * on user-authorized origins; adapter detection inside decides whether
 * the page is a supported Fediverse UI at all.
 *
 * Translation requests go to the background (engine chain + cache) via
 * typed messaging; the background asks this script for download consent
 * and streams model-download progress back.
 */
import { startContentController } from '../content/controller';
import { startPageContentController } from '../content/page-content-controller';
import type { TranslateEngine, TranslateOptions, TranslateResult } from '../engines/types';
import { resolveLocale, t } from '../i18n';
import { extensionMessaging, type TranslateResponse } from '../messaging';
import { settingsStore } from '../settings/wxt-store';
import { languageDisplayName } from '../utils/language';

class MessagingEngine implements TranslateEngine {
  id = 'local' as const;
  name = 'Transtodon background';
  private readonly progressHandlers = new Map<string, (fraction: number) => void>();

  async isAvailable(): Promise<boolean> {
    return true;
  }

  async supportedPairs(): Promise<Array<{ source: string; target: string }>> {
    return [];
  }

  async translate(
    text: string,
    source: string,
    target: string,
    options?: TranslateOptions,
  ): Promise<TranslateResult> {
    const requestId = crypto.randomUUID();
    if (options?.onDownloadProgress) {
      this.progressHandlers.set(requestId, options.onDownloadProgress);
    }
    try {
      const response: TranslateResponse = await extensionMessaging.sendMessage('translate', {
        text,
        source,
        target,
        requestId,
        html: options?.html === true,
      });
      return {
        text: response.text,
        provider: response.provider,
        detectedSource: response.detectedSource,
      };
    } finally {
      this.progressHandlers.delete(requestId);
    }
  }

  async detectLanguage(text: string): Promise<string | null> {
    const response = await extensionMessaging.sendMessage('detectLanguage', { text });
    return response.language;
  }

  handleProgress(requestId: string, fraction: number): void {
    this.progressHandlers.get(requestId)?.(fraction);
  }
}

export default defineContentScript({
  registration: 'runtime',
  matches: ['https://*/*', 'http://*/*'],
  runAt: 'document_idle',
  main() {
    void (async () => {
      const settings = await settingsStore.getSettings();
      let uiLanguage = settings.uiLanguage;
      const engine = new MessagingEngine();

      extensionMessaging.onMessage('downloadProgress', ({ data }) => {
        engine.handleProgress(data.requestId, data.fraction);
      });

      extensionMessaging.onMessage('requestConsent', ({ data }) => {
        const locale = resolveLocale(uiLanguage);
        return window.confirm(
          t(locale, 'packDownloadConsent', {
            source: languageDisplayName(data.source, locale),
            target: languageDisplayName(data.target, locale),
            size: (data.approxBytes / 1024 / 1024).toFixed(1),
          }),
        );
      });

      const controller = startContentController({ document, settings, engine });
      const pageController = startPageContentController({ document, settings, engine });
      void extensionMessaging
        .sendMessage('getInstanceTranslation', { origin: location.origin })
        .then((enabled) => {
          if (typeof enabled === 'boolean') controller.updateInstanceTranslation(enabled);
        })
        .catch(() => undefined);
      settingsStore.onSettingsChanged((next) => {
        uiLanguage = next.uiLanguage;
        controller.updateSettings(next);
        pageController.updateSettings(next);
      });
    })();
  },
});
