/**
 * Local engine host used by the background script.
 *
 * - Chrome: the local engines (Chrome Translator API + bergamot WASM
 *   worker) run in an offscreen document, because the Translator API is
 *   not exposed to service workers and service workers cannot spawn
 *   dedicated workers. The background talks to it via typed messaging.
 * - Firefox: the MV3 background is an event page (window context), so the
 *   local engine runs directly there.
 */
import { browser } from 'wxt/browser';
import { offscreenMessaging } from '../messaging';
import type { LocalEngine, LocalAvailability } from './local';
import type { ModelPackMeta } from './model-store';
import {
  ModelDownloadConsentRequiredError,
  type TranslateOptions,
  type TranslateResult,
} from './types';

export interface LocalHost {
  translate(
    text: string,
    source: string,
    target: string,
    options?: TranslateOptions & { requestId?: string },
  ): Promise<TranslateResult>;
  detectLanguage(text: string): Promise<string | null>;
  availability(source: string, target: string): Promise<LocalAvailability>;
  downloadModel(source: string, target: string, options?: TranslateOptions): Promise<ModelPackMeta>;
  listModels(): Promise<ModelPackMeta[]>;
  deleteModel(pair: string): Promise<void>;
}

/** Firefox (and tests): local engine instantiated in the background page. */
export class DirectLocalHost implements LocalHost {
  constructor(private readonly engine: LocalEngine) {}

  async translate(
    text: string,
    source: string,
    target: string,
    options?: TranslateOptions,
  ): Promise<TranslateResult> {
    return this.engine.translate(text, source, target, options);
  }

  async detectLanguage(text: string): Promise<string | null> {
    return this.engine.detectLanguage(text);
  }

  availability(source: string, target: string): Promise<LocalAvailability> {
    return this.engine.availability(source, target);
  }

  downloadModel(
    source: string,
    target: string,
    options?: TranslateOptions,
  ): Promise<ModelPackMeta> {
    return this.engine.downloadModel(source, target, options);
  }

  listModels(): Promise<ModelPackMeta[]> {
    return this.engine.listModels();
  }

  deleteModel(pair: string): Promise<void> {
    return this.engine.deleteModel(pair);
  }
}

const OFFSCREEN_PATH = 'offscreen.html';

interface OffscreenApi {
  createDocument(options: { url: string; reasons: string[]; justification: string }): Promise<void>;
  hasDocument?: () => Promise<boolean>;
}

interface RuntimeWithContexts {
  getContexts?: (filter: {
    contextTypes: string[];
    documentUrls?: string[];
  }) => Promise<Array<{ documentUrl?: string }>>;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Chrome: forwards local engine calls to the offscreen document. */
export class OffscreenLocalHost implements LocalHost {
  private creating: Promise<void> | null = null;

  private async hasOffscreen(): Promise<boolean> {
    const runtime = browser.runtime as unknown as RuntimeWithContexts;
    if (typeof runtime.getContexts === 'function') {
      const contexts = await runtime.getContexts({
        contextTypes: ['OFFSCREEN_DOCUMENT'],
        documentUrls: [(browser.runtime.getURL as (path: string) => string)('/offscreen.html')],
      });
      return contexts.length > 0;
    }
    const offscreen = (browser as unknown as { offscreen?: OffscreenApi }).offscreen;
    if (offscreen?.hasDocument) return offscreen.hasDocument();
    return false;
  }

  private async ensureOffscreen(): Promise<void> {
    if (this.creating) return this.creating;
    this.creating = (async () => {
      if (!(await this.hasOffscreen())) {
        const offscreen = (browser as unknown as { offscreen?: OffscreenApi }).offscreen;
        if (!offscreen) throw new Error('Offscreen API is not available in this browser');
        await offscreen.createDocument({
          url: OFFSCREEN_PATH,
          reasons: ['WORKERS'],
          justification:
            'Run on-device translation models (Chrome Translator API and the bergamot WASM worker) for Mastodon posts.',
        });
      }
      // Wait until the offscreen document's script has registered listeners.
      let lastError: unknown = null;
      for (let attempt = 0; attempt < 40; attempt += 1) {
        try {
          const ok = await offscreenMessaging.sendMessage('offscreenPing');
          if (ok) return;
        } catch (error) {
          lastError = error;
        }
        await sleep(100);
      }
      throw new Error(
        `Offscreen engine host did not respond: ${
          lastError instanceof Error ? lastError.message : 'timeout'
        }`,
      );
    })().finally(() => {
      this.creating = null;
    });
    return this.creating;
  }

  async translate(
    text: string,
    source: string,
    target: string,
    options?: TranslateOptions & { requestId?: string },
  ): Promise<TranslateResult> {
    await this.ensureOffscreen();
    const response = await offscreenMessaging.sendMessage('offscreenTranslate', {
      text,
      source,
      target,
      allowDownload: options?.allowDownload === true,
      requestId: options?.requestId ?? '',
      html: options?.html === true,
    });
    if (response.ok) {
      return {
        text: response.text,
        provider: response.provider,
        detectedSource: response.detectedSource,
      };
    }
    if (response.code === 'download-consent-required') {
      throw new ModelDownloadConsentRequiredError(
        response.pair,
        response.source,
        response.target,
        response.approxBytes,
        response.fileCount,
      );
    }
    throw new Error(response.message);
  }

  async detectLanguage(text: string): Promise<string | null> {
    await this.ensureOffscreen();
    const response = await offscreenMessaging.sendMessage('offscreenDetectLanguage', { text });
    return response.language;
  }

  async availability(source: string, target: string): Promise<LocalAvailability> {
    await this.ensureOffscreen();
    return offscreenMessaging.sendMessage('offscreenAvailability', { source, target });
  }

  async downloadModel(
    source: string,
    target: string,
    _options?: TranslateOptions,
  ): Promise<ModelPackMeta> {
    await this.ensureOffscreen();
    return offscreenMessaging.sendMessage('offscreenDownloadModel', { source, target });
  }

  async listModels(): Promise<ModelPackMeta[]> {
    await this.ensureOffscreen();
    return offscreenMessaging.sendMessage('offscreenListModels');
  }

  async deleteModel(pair: string): Promise<void> {
    await this.ensureOffscreen();
    await offscreenMessaging.sendMessage('offscreenDeleteModel', { pair });
  }
}
