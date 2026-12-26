/**
 * Chrome built-in Translator API + Language Detector API wrapper.
 *
 * - `Translator.availability({sourceLanguage, targetLanguage})` returns
 *   'available' | 'downloadable' | 'downloading' | 'unavailable'.
 * - First use of a pair downloads the model; progress is reported via the
 *   `monitor` callback's `downloadprogress` events (loaded: 0..1).
 * - Translator/detector instances are cached per language pair.
 * - The API is only exposed in window contexts, so in Chrome this engine
 *   runs inside the extension's offscreen document.
 *
 * The API globals are injectable for unit tests.
 */
import { normalizeForTranslator, sameLanguage } from '../utils/language';
import {
  UnsupportedPairError,
  type TranslateEngine,
  type TranslateOptions,
  type TranslateResult,
} from './types';

export { UnsupportedPairError };

export type Availability = 'available' | 'downloadable' | 'downloading' | 'unavailable';

interface TranslatorInstance {
  translate(text: string): Promise<string>;
  destroy?: () => void;
}

interface DownloadMonitor {
  addEventListener(type: 'downloadprogress', cb: (event: { loaded: number }) => void): void;
}

export interface TranslatorStatic {
  availability(options: { sourceLanguage: string; targetLanguage: string }): Promise<Availability>;
  create(options: {
    sourceLanguage: string;
    targetLanguage: string;
    monitor?: (monitor: DownloadMonitor) => void;
  }): Promise<TranslatorInstance>;
}

interface LanguageDetectorInstance {
  detect(text: string): Promise<Array<{ detectedLanguage: string; confidence: number }>>;
  destroy?: () => void;
}

export interface LanguageDetectorStatic {
  availability(): Promise<Availability>;
  create(options?: {
    monitor?: (monitor: DownloadMonitor) => void;
  }): Promise<LanguageDetectorInstance>;
}

export interface ChromeLocalEngineDeps {
  translator?: TranslatorStatic | null;
  languageDetector?: LanguageDetectorStatic | null;
  /**
   * How long to wait without download progress before giving up on the
   * Chrome Translator model and falling back to bergamot.
   */
  createTimeoutMs?: number;
}

function globalStatic<T>(name: string): T | null {
  const value = (globalThis as Record<string, unknown>)[name];
  return value && typeof value === 'object' ? (value as T) : null;
}

function createWithIdleTimeout<T>(
  start: (onProgress: () => void) => Promise<T>,
  idleMs: number,
  message: string,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const fail = (error: unknown): void => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      reject(error instanceof Error ? error : new Error(String(error)));
    };
    const arm = (): void => {
      if (idleMs <= 0) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => fail(new Error(message)), idleMs);
    };
    arm();
    start(() => {
      if (!settled) arm();
    }).then(
      (value) => {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => fail(error),
    );
  });
}

const HTML_TOKEN_PATTERN = /<x\s+id=["']?(\d+)["']?\s*(?:\/>|><\/x>)/g;
const PLAIN_TOKEN_PATTERN = /⟦(\d+)⟧/g;

/** Chrome's Translator API is text-only: map HTML placeholder tags to plain tokens. */
function htmlTokensToPlain(text: string): string {
  return text.replace(HTML_TOKEN_PATTERN, '⟦$1⟧');
}

/** Map surviving plain tokens back to the HTML form the controller restores. */
function plainTokensToHtml(text: string): string {
  return text.replace(PLAIN_TOKEN_PATTERN, '<x id="$1"></x>');
}

export class ChromeLocalEngine implements TranslateEngine {
  id = 'local' as const;
  name = 'Chrome local model';

  private readonly translatorApi: TranslatorStatic | null;
  private readonly detectorApi: LanguageDetectorStatic | null;
  private readonly createTimeoutMs: number;
  private readonly translators = new Map<string, Promise<TranslatorInstance>>();
  private detector: Promise<LanguageDetectorInstance> | null = null;

  constructor(deps: ChromeLocalEngineDeps = {}) {
    this.translatorApi =
      deps.translator !== undefined ? deps.translator : globalStatic('Translator');
    this.detectorApi =
      deps.languageDetector !== undefined
        ? deps.languageDetector
        : globalStatic('LanguageDetector');
    this.createTimeoutMs = deps.createTimeoutMs ?? 15_000;
  }

  async isAvailable(): Promise<boolean> {
    return this.translatorApi !== null;
  }

  /**
   * Chrome offers no API to enumerate supported pairs; availability is
   * checked per pair via `availability()`. Returns [] by design.
   */
  async supportedPairs(): Promise<Array<{ source: string; target: string }>> {
    return [];
  }

  async availability(source: string, target: string): Promise<Availability> {
    if (!this.translatorApi) return 'unavailable';
    try {
      return await this.translatorApi.availability({
        sourceLanguage: normalizeForTranslator(source),
        targetLanguage: normalizeForTranslator(target),
      });
    } catch {
      return 'unavailable';
    }
  }

  private getTranslator(
    source: string,
    target: string,
    options?: TranslateOptions,
  ): Promise<TranslatorInstance> {
    const key = `${source}->${target}`;
    let pending = this.translators.get(key);
    if (!pending) {
      const api = this.translatorApi;
      if (!api) return Promise.reject(new UnsupportedPairError(source, target));
      pending = createWithIdleTimeout(
        (onProgress) =>
          api.create({
            sourceLanguage: source,
            targetLanguage: target,
            monitor: (monitor) => {
              monitor.addEventListener('downloadprogress', (event) => {
                onProgress();
                options?.onDownloadProgress?.(event.loaded);
              });
            },
          }),
        this.createTimeoutMs,
        `Chrome Translator model download timed out for ${source}->${target}`,
      );
      // Do not cache failures: a later click should retry the download.
      pending.catch(() => this.translators.delete(key));
      this.translators.set(key, pending);
    }
    return pending;
  }

  async translate(
    text: string,
    source: string,
    target: string,
    options?: TranslateOptions,
  ): Promise<TranslateResult> {
    const src = normalizeForTranslator(source);
    const tgt = normalizeForTranslator(target);
    if (sameLanguage(src, tgt)) {
      return { text, detectedSource: src, provider: 'local' };
    }
    const availability = await this.availability(src, tgt);
    if (availability === 'unavailable') {
      throw new UnsupportedPairError(src, tgt, 'Chrome Translator');
    }
    const translator = await this.getTranslator(src, tgt, options);
    const input = options?.html ? htmlTokensToPlain(text) : text;
    const translated = await translator.translate(input);
    return {
      text: options?.html ? plainTokensToHtml(translated) : translated,
      detectedSource: src,
      provider: 'local',
    };
  }

  async detectLanguage(text: string): Promise<string | null> {
    if (!this.detectorApi || text.trim() === '') return null;
    try {
      const availability = await this.detectorApi.availability();
      if (availability === 'unavailable') return null;
      if (!this.detector) {
        const api = this.detectorApi;
        this.detector = createWithIdleTimeout(
          (onProgress) =>
            api.create({
              monitor: (monitor) => {
                monitor.addEventListener('downloadprogress', () => onProgress());
              },
            }),
          this.createTimeoutMs,
          'Chrome LanguageDetector model download timed out',
        );
        this.detector.catch(() => {
          this.detector = null;
        });
      }
      const detector = await this.detector;
      const results = await detector.detect(text);
      const top = results[0];
      if (!top || top.confidence < 0.4 || top.detectedLanguage === 'und') return null;
      return top.detectedLanguage;
    } catch {
      return null;
    }
  }
}
