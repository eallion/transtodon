/**
 * Chrome offscreen document: hosts the on-device local engines
 * (Chrome Translator API + bergamot WASM worker) outside the service
 * worker, where the Translator API is exposed and dedicated workers can
 * be created.
 */
import { LocalEngine } from '../../engines/local';
import { BergamotEngine } from '../../engines/local-bergamot';
import { ChromeLocalEngine } from '../../engines/local-chrome';
import { ModelDownloadConsentRequiredError } from '../../engines/types';
import { eventsMessaging, offscreenMessaging } from '../../messaging';

const chromeEngine = new ChromeLocalEngine();
const bergamot = new BergamotEngine();
const local = new LocalEngine(chromeEngine, bergamot);

offscreenMessaging.onMessage('offscreenPing', () => true);

offscreenMessaging.onMessage('offscreenTranslate', async ({ data }) => {
  try {
    const result = await local.translate(data.text, data.source, data.target, {
      allowDownload: data.allowDownload,
      html: data.html === true,
      onDownloadProgress: (fraction) => {
        if (!data.requestId) return;
        void eventsMessaging
          .sendMessage('localProgress', { requestId: data.requestId, fraction })
          .catch(() => undefined);
      },
    });
    return {
      ok: true as const,
      text: result.text,
      provider: result.provider,
      detectedSource: result.detectedSource,
    };
  } catch (error) {
    if (error instanceof ModelDownloadConsentRequiredError) {
      return {
        ok: false as const,
        code: 'download-consent-required' as const,
        pair: error.pair,
        source: error.source,
        target: error.target,
        approxBytes: error.approxBytes,
        fileCount: error.fileCount,
      };
    }
    return {
      ok: false as const,
      code: 'error' as const,
      message: error instanceof Error ? error.message : String(error),
    };
  }
});

offscreenMessaging.onMessage('offscreenDetectLanguage', async ({ data }) => ({
  language: await local.detectLanguage(data.text),
}));

offscreenMessaging.onMessage('offscreenAvailability', ({ data }) =>
  local.availability(data.source, data.target),
);

offscreenMessaging.onMessage('offscreenDownloadModel', async ({ data }) => {
  return local.downloadModel(data.source, data.target, {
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

offscreenMessaging.onMessage('offscreenListModels', () => local.listModels());

offscreenMessaging.onMessage('offscreenDeleteModel', async ({ data }) => {
  await local.deleteModel(data.pair);
});
