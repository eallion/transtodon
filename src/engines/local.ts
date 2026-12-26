/**
 * Local engine: tries the browser's built-in Chrome Translator API first
 * (when present) and falls back to the bundled bergamot WASM engine.
 * Both run on-device; nothing leaves the machine.
 *
 * ModelDownloadConsentRequiredError from bergamot is propagated so the
 * background can ask the user before downloading a language pack.
 */
import {
  detectLanguage as detectWithFranc,
  normalizeForTranslator,
  sameLanguage,
} from '../utils/language';
import type { ChromeLocalEngine, Availability } from './local-chrome';
import type { BergamotEngine, BergamotPairStatus } from './local-bergamot';
import type { ModelPackMeta } from './model-store';
import {
  ModelDownloadConsentRequiredError,
  type TranslateEngine,
  type TranslateOptions,
  type TranslateResult,
} from './types';

export interface LocalAvailability {
  chromeTranslator: Availability;
  bergamot: BergamotPairStatus;
}

export class LocalEngine implements TranslateEngine {
  id = 'local' as const;
  name = 'Local model';

  private readonly chromeFailedPairs = new Set<string>();

  constructor(
    private readonly chrome: ChromeLocalEngine | null,
    private readonly bergamot: BergamotEngine,
  ) {}

  async isAvailable(): Promise<boolean> {
    if (this.chrome && (await this.chrome.isAvailable())) return true;
    return this.bergamot.isAvailable();
  }

  async supportedPairs(): Promise<Array<{ source: string; target: string }>> {
    return this.bergamot.supportedPairs();
  }

  async availability(source: string, target: string): Promise<LocalAvailability> {
    const chromeTranslator: Availability = this.chrome
      ? await this.chrome.availability(source, target)
      : 'unavailable';
    const bergamot = await this.bergamot.pairStatus(source, target);
    return { chromeTranslator, bergamot };
  }

  async translate(
    text: string,
    source: string,
    target: string,
    options?: TranslateOptions,
  ): Promise<TranslateResult> {
    if (sameLanguage(source, target)) {
      return { text, detectedSource: normalizeForTranslator(source), provider: 'local' };
    }
    const pairKey = `${normalizeForTranslator(source)}->${normalizeForTranslator(target)}`;
    const chromeErrors: string[] = [];
    if (this.chrome && !this.chromeFailedPairs.has(pairKey)) {
      try {
        if (await this.chrome.isAvailable()) {
          return await this.chrome.translate(text, source, target, options);
        }
      } catch (error) {
        if (options?.signal?.aborted) throw error;
        this.chromeFailedPairs.add(pairKey);
        chromeErrors.push(error instanceof Error ? error.message : String(error));
      }
    }
    try {
      return await this.bergamot.translate(text, source, target, options);
    } catch (error) {
      if (error instanceof ModelDownloadConsentRequiredError) throw error;
      const bergamotMessage = error instanceof Error ? error.message : String(error);
      const details = [...chromeErrors, bergamotMessage].filter(Boolean).join('; ');
      throw new Error(`Local translation unavailable: ${details}`, { cause: error });
    }
  }

  async detectLanguage(text: string): Promise<string | null> {
    if (this.chrome) {
      const detected = await this.chrome.detectLanguage(text).catch(() => null);
      if (detected) return detected;
    }
    return detectWithFranc(text);
  }

  listModels(): Promise<ModelPackMeta[]> {
    return this.bergamot.listDownloaded();
  }

  downloadModel(
    source: string,
    target: string,
    options?: TranslateOptions,
  ): Promise<ModelPackMeta> {
    return this.bergamot.downloadPack(source, target, options).then((pack) => pack.meta);
  }

  deleteModel(pair: string): Promise<void> {
    return this.bergamot.deleteDownloaded(pair);
  }
}
