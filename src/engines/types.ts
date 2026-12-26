/** Translation engine interface. */
import type { EngineId } from '../settings/schema';

export interface TranslateResult {
  text: string;
  detectedSource?: string;
  /** Attribution label, e.g. "local" / "LibreTranslate" / model name. */
  provider: string;
}

export interface TranslateOptions {
  /** Model-download progress 0..1 (local engines). */
  onDownloadProgress?: (fraction: number) => void;
  /**
   * Streaming partial result (AI engine): called with the accumulated
   * translation so far. Providing this callback enables streaming mode.
   */
  onStreamChunk?: (partialText: string) => void;
  signal?: AbortSignal;
  /**
   * Local engines: allow downloading a missing language pack. When false
   * (default) the engine throws ModelDownloadConsentRequiredError instead
   * of touching the network, so the caller can ask the user first.
   */
  allowDownload?: boolean;
  /**
   * Input is HTML containing `<x id="n"></x>` placeholder tags; engines
   * that support HTML should preserve the tags verbatim.
   */
  html?: boolean;
}

export interface TestConnectionResult {
  ok: boolean;
  /** Sample translation returned by the engine, when ok. */
  sample?: string;
  provider?: string;
}

export interface TranslateEngine {
  id: EngineId;
  name: string;
  isAvailable(): Promise<boolean>;
  supportedPairs(): Promise<Array<{ source: string; target: string }>>;
  translate(
    text: string,
    source: string,
    target: string,
    options?: TranslateOptions,
  ): Promise<TranslateResult>;
  /** Optional language detection; returns BCP-47 code or null. */
  detectLanguage?(text: string): Promise<string | null>;
  /** Optional connectivity/config check used by the options page. */
  testConnection?(targetLanguage?: string): Promise<TestConnectionResult>;
}

/** The engine does not support this language pair; try the next engine. */
export class UnsupportedPairError extends Error {
  readonly code = 'unsupported-pair';
  constructor(
    readonly source: string,
    readonly target: string,
    engineName = 'Local model',
  ) {
    super(`${engineName} does not support ${source} -> ${target}`);
    this.name = 'UnsupportedPairError';
  }
}

/** The engine is not configured yet (missing URL / model / API key). */
export class EngineNotConfiguredError extends Error {
  readonly code = 'not-configured';
  constructor(engineName: string, missing: string) {
    super(`${engineName} is not configured: missing ${missing}`);
    this.name = 'EngineNotConfiguredError';
  }
}

/**
 * HTTP failure from a server/AI engine. The message intentionally never
 * contains the request URL or headers, so an API key embedded in a custom
 * URL template or Authorization header cannot leak into logs/UI.
 */
export class EngineHttpError extends Error {
  readonly code = 'http-error';
  constructor(
    readonly engineName: string,
    readonly status: number,
    bodySnippet = '',
  ) {
    super(
      `${engineName} request failed with HTTP ${status}` +
        (bodySnippet ? `: ${bodySnippet.slice(0, 200)}` : ''),
    );
    this.name = 'EngineHttpError';
  }
}

/**
 * A local language pack must be downloaded before translating, but the
 * caller has not granted download consent yet. The caller asks the user
 * (showing approxBytes) and retries with `allowDownload: true`.
 */
export class ModelDownloadConsentRequiredError extends Error {
  readonly code = 'download-consent-required';
  constructor(
    readonly pair: string,
    readonly source: string,
    readonly target: string,
    readonly approxBytes: number,
    readonly fileCount: number,
  ) {
    super(`Language pack ${pair} needs to be downloaded (about ${approxBytes} bytes)`);
    this.name = 'ModelDownloadConsentRequiredError';
  }
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export const defaultFetch: FetchLike = (input, init) => fetch(input, init);

/** Read a config value that may be a plain object or a live getter. */
export function resolveConfig<T>(config: T | (() => T)): T {
  return typeof config === 'function' ? (config as () => T)() : config;
}

export async function throwIfHttpError(engineName: string, response: Response): Promise<void> {
  if (response.ok) return;
  const snippet = await response.text().then(
    (text) => text.trim(),
    () => '',
  );
  throw new EngineHttpError(engineName, response.status, snippet);
}
