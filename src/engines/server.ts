/**
 * Server engine: LibreTranslate official API (self-hosted or hosted).
 *   POST {base}/translate  { q, source, target, format: "text", api_key? }
 * Config (incl. API key) lives in local storage only; the key is never
 * logged and never embedded in error messages.
 */
import { normalizeForTranslator, primarySubtag, sameLanguage } from '../utils/language';
import type { ServerConfig } from '../settings/schema';
import {
  EngineNotConfiguredError,
  defaultFetch,
  resolveConfig,
  throwIfHttpError,
  type FetchLike,
  type TestConnectionResult,
  type TranslateEngine,
  type TranslateOptions,
  type TranslateResult,
} from './types';

export interface ServerEngineDeps {
  fetch?: FetchLike;
}

function trimSlash(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

/**
 * LibreTranslate language code: ISO codes zh-Hans / zh-Hant / pt-BR are
 * understood by both current and older LibreTranslate versions (older
 * versions alias them to zh / zt / pb).
 */
export function libreLanguageCode(code: string): string {
  const lower = code.trim().toLowerCase();
  if (lower === 'zh' || lower === 'zh-cn' || lower === 'zh-sg' || lower === 'zh-hans') {
    return 'zh-Hans';
  }
  if (lower === 'zh-tw' || lower === 'zh-hk' || lower === 'zh-mo' || lower === 'zh-hant') {
    return 'zh-Hant';
  }
  if (lower === 'pt-br') return 'pt-BR';
  return primarySubtag(lower) || lower;
}

export class ServerEngine implements TranslateEngine {
  id = 'server' as const;
  name = 'LibreTranslate';

  private readonly fetchFn: FetchLike;

  constructor(
    private readonly config: ServerConfig | (() => ServerConfig),
    deps: ServerEngineDeps = {},
  ) {
    this.fetchFn = deps.fetch ?? defaultFetch;
  }

  private cfg(): ServerConfig {
    return resolveConfig(this.config);
  }

  async isAvailable(): Promise<boolean> {
    return this.cfg().baseUrl.trim() !== '';
  }

  /** Server protocols accept arbitrary pairs; the server decides. */
  async supportedPairs(): Promise<Array<{ source: string; target: string }>> {
    return [];
  }

  async translate(
    text: string,
    source: string,
    target: string,
    options?: TranslateOptions,
  ): Promise<TranslateResult> {
    if (source !== 'auto' && sameLanguage(source, target)) {
      return { text, detectedSource: primarySubtag(source), provider: 'LibreTranslate' };
    }
    const cfg = this.cfg();
    const base = trimSlash(cfg.baseUrl);
    if (!base) throw new EngineNotConfiguredError('LibreTranslate', 'server address');
    const url = base.endsWith('/translate') ? base : `${base}/translate`;
    const body: Record<string, string> = {
      q: text,
      source: source === 'auto' ? 'auto' : libreLanguageCode(source),
      target: libreLanguageCode(target),
      format: options?.html ? 'html' : 'text',
    };
    if (cfg.apiKey) body.api_key = cfg.apiKey;
    const response = await this.fetchFn(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: options?.signal,
      credentials: 'omit',
    });
    await throwIfHttpError('LibreTranslate', response);
    const json = (await response.json()) as {
      translatedText?: unknown;
      detectedLanguage?: { language?: unknown };
    };
    if (typeof json.translatedText !== 'string') {
      throw new Error('LibreTranslate response missing translatedText');
    }
    return {
      text: json.translatedText,
      detectedSource:
        typeof json.detectedLanguage?.language === 'string'
          ? json.detectedLanguage.language
          : source === 'auto'
            ? undefined
            : normalizeForTranslator(source),
      provider: 'LibreTranslate',
    };
  }

  async testConnection(targetLanguage = 'zh-CN'): Promise<TestConnectionResult> {
    const toEnglish = primarySubtag(targetLanguage) === 'en';
    const result = await this.translate(
      toEnglish ? '你好，世界' : 'Hello, world',
      toEnglish ? 'zh-CN' : 'en',
      targetLanguage,
    );
    return { ok: true, sample: result.text, provider: result.provider };
  }
}
