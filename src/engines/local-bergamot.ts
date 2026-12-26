/**
 * Local bergamot engine: `@anylang/bergamot-wasm` (Mozilla Bergamot WASM)
 * + Mozilla Firefox Translations language packs.
 *
 * - Model registry is Mozilla's official one
 *   (https://storage.googleapis.com/moz-fx-translations-data--303e-prod-translations-data/db/models.json):
 *   `baseUrl` + `models["en-zh"][]`, each entry has `releaseStatus`,
 *   `architecture` and `files` with roles `model` / `lexicalShortlist` /
 *   `vocab` or `srcVocab`+`trgVocab`, paths ending in `.gz`, and the model
 *   file carries `uncompressedSize` / `uncompressedHash` (SHA-256 of the
 *   decompressed bytes). Release entries are preferred (Desktop/base over
 *   Android/base-memory).
 * - Download flow: caller consent (ModelDownloadConsentRequiredError when
 *   not granted) -> streamed download with progress -> gzip decompression
 *   -> SHA-256 verification of the model file -> Cache Storage / IndexedDB
 *   via ModelStore. Already-downloaded packs are used without touching the
 *   network, so translation keeps working offline once the runtime is
 *   present.
 * - Pairs without a direct model pivot through English (src->en->target),
 *   matching Firefox Translations behaviour.
 * - The WASM engine runs in a Web Worker (`bergamot-worker.ts` via
 *   `WorkerBergamotRuntime`); tests inject a mock runtime.
 */
import { primarySubtag, sameLanguage } from '../utils/language';
import { loadWorkerBergamotRuntime } from './bergamot-runtime';
import type { BergamotRuntime, BergamotRuntimeLoader, BergamotTranslator } from './bergamot-types';
import {
  createDefaultModelStore,
  type ModelPackMeta,
  type ModelStore,
  type StoredModelPack,
} from './model-store';
import {
  ModelDownloadConsentRequiredError,
  UnsupportedPairError,
  defaultFetch,
  throwIfHttpError,
  type FetchLike,
  type TranslateEngine,
  type TranslateOptions,
  type TranslateResult,
} from './types';

export { ModelDownloadConsentRequiredError } from './types';

export type {
  BergamotModelFiles,
  BergamotRuntime,
  BergamotRuntimeLoader,
  BergamotTranslator,
} from './bergamot-types';

export const BERGAMOT_REGISTRY_URL =
  'https://storage.googleapis.com/moz-fx-translations-data--303e-prod-translations-data/db/models.json';

export class ModelDownloadDeclinedError extends Error {
  readonly code = 'model-download-declined';
  constructor(readonly pair: string) {
    super(`Language pack download declined for ${pair}`);
    this.name = 'ModelDownloadDeclinedError';
  }
}

export interface ModelDownloadConsentRequest {
  pair: string;
  source: string;
  target: string;
  /** Approximate download size in bytes (model file dominates). */
  approxBytes: number;
  fileCount: number;
}

export type ModelDownloadConsent = (
  request: ModelDownloadConsentRequest,
) => Promise<boolean> | boolean;

export interface BergamotEngineDeps {
  store?: ModelStore;
  fetch?: FetchLike;
  registryUrl?: string;
  /** Injectable WASM runtime loader; defaults to the bundled worker runtime. */
  loadRuntime?: BergamotRuntimeLoader;
  /**
   * Optional consent hook used by the options page / tests. When omitted,
   * missing packs throw ModelDownloadConsentRequiredError unless the caller
   * passed `allowDownload: true`.
   */
  consent?: ModelDownloadConsent;
}

/** Map a BCP-47-ish code to the code Mozilla's registry uses. */
export function normalizeBergamotCode(code: string): string {
  const lower = code.trim().toLowerCase().replace('_', '-');
  if (lower === 'zh' || lower === 'zh-cn' || lower === 'zh-sg' || lower === 'zh-hans') {
    return 'zh';
  }
  if (lower === 'zh-tw' || lower === 'zh-hk' || lower === 'zh-mo' || lower === 'zh-hant') {
    return 'zh_hant';
  }
  if (lower === 'nb' || lower === 'no' || lower.startsWith('nb-') || lower.startsWith('no-')) {
    return 'nb';
  }
  return primarySubtag(lower) || lower;
}

export function bergamotPair(source: string, target: string): string {
  return `${normalizeBergamotCode(source)}-${normalizeBergamotCode(target)}`;
}

/* ------------------------------------------------------------------ */
/* Registry parsing                                                    */
/* ------------------------------------------------------------------ */

export interface RegistryFile {
  path: string;
  uncompressedSize?: number;
  uncompressedHash?: string;
}

export interface RegistryPack {
  pair: string;
  source: string;
  target: string;
  architecture?: string;
  files: Record<string, RegistryFile>;
  /** Model file size; other files are comparatively small. */
  approxBytes: number;
}

interface RawRegistry {
  baseUrl?: unknown;
  models?: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Score a registry entry: Release entries win; Desktop/base beats
 * Android/base-memory. Returns -1 for non-release entries.
 */
export function releaseScore(entry: Record<string, unknown>): number {
  const status = typeof entry.releaseStatus === 'string' ? entry.releaseStatus : '';
  if (!status.startsWith('Release')) return -1;
  let score = status === 'Release' || status.includes('Desktop') ? 3 : 1;
  if (entry.architecture === 'base') score += 1;
  return score;
}

/**
 * Parse Mozilla's models.json into the Release packs we can use.
 * Exported for tests; tolerant of unknown fields.
 */
export function parseBergamotRegistry(json: unknown): {
  baseUrl: string;
  packs: Map<string, RegistryPack>;
} {
  const raw = isRecord(json) ? (json as RawRegistry) : {};
  const baseUrl = typeof raw.baseUrl === 'string' ? raw.baseUrl.replace(/\/$/, '') : '';
  const packs = new Map<string, RegistryPack>();
  if (!isRecord(raw.models)) return { baseUrl, packs };

  for (const [pair, entries] of Object.entries(raw.models)) {
    if (!Array.isArray(entries)) continue;
    let release: Record<string, unknown> | null = null;
    let bestScore = -1;
    for (const entry of entries) {
      if (!isRecord(entry)) continue;
      const score = releaseScore(entry);
      if (score > bestScore) {
        bestScore = score;
        release = entry;
      }
    }
    if (!release || !isRecord(release.files)) continue;
    const files: Record<string, RegistryFile> = {};
    for (const [role, file] of Object.entries(release.files)) {
      if (isRecord(file) && typeof file.path === 'string') {
        files[role] = {
          path: file.path,
          uncompressedSize:
            typeof file.uncompressedSize === 'number' ? file.uncompressedSize : undefined,
          uncompressedHash:
            typeof file.uncompressedHash === 'string' ? file.uncompressedHash : undefined,
        };
      }
    }
    if (!files.model || !files.lexicalShortlist) continue;
    if (!files.vocab && !(files.srcVocab && files.trgVocab)) continue;
    const [source = '', target = ''] = pair.split(/-(?=[^-]+$)/);
    packs.set(pair, {
      pair,
      source: typeof release.sourceLanguage === 'string' ? release.sourceLanguage : source,
      target: typeof release.targetLanguage === 'string' ? release.targetLanguage : target,
      architecture: typeof release.architecture === 'string' ? release.architecture : undefined,
      files,
      approxBytes: files.model.uncompressedSize ?? 0,
    });
  }
  return { baseUrl, packs };
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

async function sha256Hex(buffer: ArrayBuffer): Promise<string | null> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) return null;
  const digest = await subtle.digest('SHA-256', buffer);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function gunzip(buffer: ArrayBuffer): Promise<ArrayBuffer> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('DecompressionStream unavailable; cannot unpack bergamot model (.gz)');
  }
  const stream = new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}

export type BergamotPairStatus =
  | { state: 'downloaded'; pair: string }
  | { state: 'downloadable'; pair: string; approxBytes: number; fileCount: number; pivot: boolean }
  | { state: 'unsupported' }
  | { state: 'unknown' };

/* ------------------------------------------------------------------ */
/* Engine                                                              */
/* ------------------------------------------------------------------ */

export class BergamotEngine implements TranslateEngine {
  id = 'local' as const;
  name = 'Local model (bergamot)';

  private readonly store: ModelStore;
  private readonly fetchFn: FetchLike;
  private readonly registryUrl: string;
  private readonly loadRuntime: BergamotRuntimeLoader;
  private readonly consent: ModelDownloadConsent | null;
  private readonly hasCustomRuntime: boolean;

  private registryPromise: Promise<{ baseUrl: string; packs: Map<string, RegistryPack> }> | null =
    null;
  private runtimePromise: Promise<BergamotRuntime> | null = null;
  private readonly translators = new Map<string, Promise<BergamotTranslator>>();

  constructor(deps: BergamotEngineDeps = {}) {
    this.store = deps.store ?? createDefaultModelStore();
    this.fetchFn = deps.fetch ?? defaultFetch;
    this.registryUrl = deps.registryUrl ?? BERGAMOT_REGISTRY_URL;
    this.hasCustomRuntime = deps.loadRuntime !== undefined;
    this.loadRuntime = deps.loadRuntime ?? loadWorkerBergamotRuntime;
    this.consent = deps.consent ?? null;
  }

  async isAvailable(): Promise<boolean> {
    if (typeof WebAssembly === 'undefined') return false;
    return this.hasCustomRuntime || typeof Worker !== 'undefined';
  }

  async supportedPairs(): Promise<Array<{ source: string; target: string }>> {
    try {
      const { packs } = await this.registry();
      return [...packs.values()].map((pack) => ({ source: pack.source, target: pack.target }));
    } catch {
      const downloaded = await this.store.list();
      return downloaded.map((meta) => ({ source: meta.source, target: meta.target }));
    }
  }

  /** Downloaded packs, for the options-page management UI. */
  listDownloaded(): Promise<ModelPackMeta[]> {
    return this.store.list();
  }

  async deleteDownloaded(pair: string): Promise<void> {
    const translator = this.translators.get(pair);
    this.translators.delete(pair);
    if (translator) {
      try {
        (await translator).destroy?.();
      } catch {
        // ignore
      }
    }
    await this.store.delete(pair);
  }

  private registry(): Promise<{ baseUrl: string; packs: Map<string, RegistryPack> }> {
    if (!this.registryPromise) {
      this.registryPromise = (async () => {
        const response = await this.fetchFn(this.registryUrl, { credentials: 'omit' });
        await throwIfHttpError('bergamot registry', response);
        return parseBergamotRegistry(await response.json());
      })();
      this.registryPromise.catch(() => {
        this.registryPromise = null;
      });
    }
    return this.registryPromise;
  }

  /** Registry entry for a pair, or null when Mozilla ships no Release pack. */
  async lookupPack(source: string, target: string): Promise<RegistryPack | null> {
    const { packs } = await this.registry();
    return packs.get(bergamotPair(source, target)) ?? null;
  }

  /** Whether a pair is downloaded, downloadable (direct or via pivot), or unsupported. */
  async pairStatus(source: string, target: string): Promise<BergamotPairStatus> {
    const src = normalizeBergamotCode(source);
    const tgt = normalizeBergamotCode(target);
    const pair = `${src}-${tgt}`;
    if (await this.store.has(pair)) return { state: 'downloaded', pair };
    if (src !== 'en' && tgt !== 'en') {
      const viaEn = await this.store.has(`${src}-en`);
      const enToTarget = await this.store.has(`en-${tgt}`);
      if (viaEn && enToTarget) return { state: 'downloaded', pair };
    }
    try {
      const { packs } = await this.registry();
      const direct = packs.get(pair);
      if (direct) {
        return {
          state: 'downloadable',
          pair,
          approxBytes: direct.approxBytes,
          fileCount: Object.keys(direct.files).length,
          pivot: false,
        };
      }
      if (src !== 'en' && tgt !== 'en') {
        const first = packs.get(`${src}-en`);
        const second = packs.get(`en-${tgt}`);
        if (first && second) {
          return {
            state: 'downloadable',
            pair,
            approxBytes: first.approxBytes + second.approxBytes,
            fileCount: Object.keys(first.files).length + Object.keys(second.files).length,
            pivot: true,
          };
        }
      }
    } catch {
      // Registry unreachable (offline or host permission not granted yet):
      // distinguish from a pair Mozilla genuinely does not ship.
      return { state: 'unknown' };
    }
    return { state: 'unsupported' };
  }

  private async downloadFile(
    url: string,
    onBytes: (received: number) => void,
    signal?: AbortSignal,
  ): Promise<ArrayBuffer> {
    const response = await this.fetchFn(url, { signal, credentials: 'omit' });
    await throwIfHttpError('bergamot model download', response);
    if (!response.body) {
      const buffer = await response.arrayBuffer();
      onBytes(buffer.byteLength);
      return buffer;
    }
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let received = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        received += value.byteLength;
        onBytes(received);
      }
    }
    const out = new Uint8Array(received);
    let offset = 0;
    for (const chunk of chunks) {
      out.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return out.buffer;
  }

  private async downloadRegistryPack(
    pack: RegistryPack,
    baseUrl: string,
    options: TranslateOptions | undefined,
    onReceived: (received: number) => void,
  ): Promise<StoredModelPack> {
    const roles = Object.keys(pack.files);
    const receivedByRole = new Map<string, number>();
    const report = () => {
      onReceived([...receivedByRole.values()].reduce((sum, n) => sum + n, 0));
    };
    const files: Record<string, ArrayBuffer> = {};
    for (const role of roles) {
      const file = pack.files[role];
      if (!file) continue;
      const raw = await this.downloadFile(
        `${baseUrl}/${file.path}`,
        (received) => {
          receivedByRole.set(role, received);
          report();
        },
        options?.signal,
      );
      const buffer = file.path.endsWith('.gz') ? await gunzip(raw) : raw;
      if (role === 'model' && file.uncompressedHash) {
        const actual = await sha256Hex(buffer);
        if (actual && actual !== file.uncompressedHash.toLowerCase()) {
          throw new Error(`bergamot model checksum mismatch for ${pack.pair}; download discarded`);
        }
      }
      files[role] = buffer;
    }
    const stored: StoredModelPack = {
      meta: {
        pair: pack.pair,
        source: pack.source,
        target: pack.target,
        architecture: pack.architecture,
        fileRoles: roles,
        totalBytes: Object.values(files).reduce((sum, b) => sum + b.byteLength, 0),
        downloadedAt: Date.now(),
      },
      files,
    };
    await this.store.put(stored);
    return stored;
  }

  /**
   * Download and store a pack, or both packs of an English-pivot path
   * (e.g. ja -> zh-CN downloads ja-en + en-zh). Progress is reported
   * against the missing packs' model sizes, so it is approximate until
   * the final 1. The caller is responsible for user consent.
   */
  async downloadPack(
    source: string,
    target: string,
    options?: TranslateOptions,
  ): Promise<StoredModelPack> {
    const src = normalizeBergamotCode(source);
    const tgt = normalizeBergamotCode(target);
    const path = await this.resolvePath(src, tgt);
    const storedByPair = new Map<string, StoredModelPack>();
    const missingSteps: Array<{ source: string; target: string }> = [];
    for (const step of path) {
      const pair = `${step.source}-${step.target}`;
      const existing = await this.store.get(pair);
      if (existing) storedByPair.set(pair, existing);
      else missingSteps.push(step);
    }
    if (missingSteps.length === 0) {
      const last = path[path.length - 1];
      const stored = last ? storedByPair.get(`${last.source}-${last.target}`) : undefined;
      if (stored) return stored;
    }

    const { baseUrl, packs } = await this.registry();
    const missing = missingSteps.map((step) => {
      const pair = `${step.source}-${step.target}`;
      const pack = packs.get(pair);
      if (!pack) throw new UnsupportedPairError(source, target, 'bergamot');
      return pack;
    });
    const totalApprox = missing.reduce((sum, pack) => sum + pack.approxBytes, 0);
    let completedApprox = 0;
    for (const pack of missing) {
      const stored = await this.downloadRegistryPack(pack, baseUrl, options, (received) => {
        if (!options?.onDownloadProgress || totalApprox <= 0) return;
        options.onDownloadProgress(Math.min(0.99, (completedApprox + received) / totalApprox));
      });
      storedByPair.set(pack.pair, stored);
      completedApprox += pack.approxBytes;
    }
    options?.onDownloadProgress?.(1);
    const last = path[path.length - 1];
    const result = last ? storedByPair.get(`${last.source}-${last.target}`) : undefined;
    if (!result) throw new UnsupportedPairError(source, target, 'bergamot');
    return result;
  }

  /** Direct pack, or src->en + en->target pivot packs. */
  private async resolvePath(
    source: string,
    target: string,
  ): Promise<Array<{ source: string; target: string }>> {
    const src = normalizeBergamotCode(source);
    const tgt = normalizeBergamotCode(target);
    // Offline fast path: packs already on disk need no registry lookup.
    if (await this.store.has(`${src}-${tgt}`)) return [{ source: src, target: tgt }];
    if (
      src !== 'en' &&
      tgt !== 'en' &&
      (await this.store.has(`${src}-en`)) &&
      (await this.store.has(`en-${tgt}`))
    ) {
      return [
        { source: src, target: 'en' },
        { source: 'en', target: tgt },
      ];
    }
    const { packs } = await this.registry();
    if (packs.has(`${src}-${tgt}`)) return [{ source: src, target: tgt }];
    if (src !== 'en' && tgt !== 'en' && packs.has(`${src}-en`) && packs.has(`en-${tgt}`)) {
      return [
        { source: src, target: 'en' },
        { source: 'en', target: tgt },
      ];
    }
    throw new UnsupportedPairError(source, target, 'bergamot');
  }

  /** Sum the sizes of packs in `path` that are not on disk yet. */
  private async missingPacks(
    path: Array<{ source: string; target: string }>,
  ): Promise<{ approxBytes: number; fileCount: number }> {
    let approxBytes = 0;
    let fileCount = 0;
    for (const step of path) {
      const pair = `${step.source}-${step.target}`;
      if (await this.store.has(pair)) continue;
      const pack = await this.lookupPack(step.source, step.target);
      if (!pack) continue;
      approxBytes += pack.approxBytes;
      fileCount += Object.keys(pack.files).length;
    }
    return { approxBytes, fileCount };
  }

  private runtime(): Promise<BergamotRuntime> {
    if (!this.runtimePromise) {
      this.runtimePromise = this.loadRuntime();
      this.runtimePromise.catch(() => {
        this.runtimePromise = null;
      });
    }
    return this.runtimePromise;
  }

  private async translatorFor(
    source: string,
    target: string,
    options?: TranslateOptions,
  ): Promise<BergamotTranslator> {
    const pair = `${source}-${target}`;
    let pending = this.translators.get(pair);
    if (!pending) {
      pending = (async () => {
        let pack = await this.store.get(pair);
        if (!pack) {
          const status = await this.pairStatus(source, target);
          if (status.state !== 'downloadable') {
            throw new UnsupportedPairError(source, target, 'bergamot');
          }
          const approved =
            options?.allowDownload === true ||
            (this.consent
              ? await this.consent({
                  pair,
                  source,
                  target,
                  approxBytes: status.approxBytes,
                  fileCount: status.fileCount,
                })
              : false);
          if (!approved) {
            throw new ModelDownloadConsentRequiredError(
              pair,
              source,
              target,
              status.approxBytes,
              status.fileCount,
            );
          }
          pack = await this.downloadPack(source, target, options);
        }
        const model = pack.files.model;
        const lexicalShortlist = pack.files.lexicalShortlist;
        const vocabs = pack.files.vocab
          ? [pack.files.vocab]
          : [pack.files.srcVocab, pack.files.trgVocab].filter(
              (b): b is ArrayBuffer => b !== undefined,
            );
        if (!model || !lexicalShortlist || vocabs.length === 0) {
          throw new Error(`Stored bergamot pack ${pair} is incomplete; delete and re-download`);
        }
        const runtime = await this.runtime();
        return runtime.createTranslator({ model, lexicalShortlist, vocabs }, { source, target });
      })();
      pending.catch(() => this.translators.delete(pair));
      this.translators.set(pair, pending);
    }
    return pending;
  }

  async translate(
    text: string,
    source: string,
    target: string,
    options?: TranslateOptions,
  ): Promise<TranslateResult> {
    const src = normalizeBergamotCode(source);
    const tgt = normalizeBergamotCode(target);
    if (sameLanguage(source, target) || src === tgt) {
      return { text, detectedSource: src, provider: 'local' };
    }
    const path = await this.resolvePath(src, tgt);
    if (!this.consent && options?.allowDownload !== true) {
      const missing = await this.missingPacks(path);
      if (missing.approxBytes > 0) {
        throw new ModelDownloadConsentRequiredError(
          `${src}-${tgt}`,
          src,
          tgt,
          missing.approxBytes,
          missing.fileCount,
        );
      }
    }
    let current = text;
    for (const step of path) {
      const pair = `${step.source}-${step.target}`;
      try {
        const translator = await this.translatorFor(step.source, step.target, options);
        current = await translator.translate(current, { html: options?.html });
      } catch (error) {
        // Drop the cached translator so a worker crash or transient failure
        // reloads the model on the next attempt instead of reusing a dead one.
        this.translators.delete(pair);
        throw error;
      }
    }
    return { text: current, detectedSource: src, provider: 'local' };
  }
}
