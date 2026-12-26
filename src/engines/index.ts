/**
 * Engine selection and fallback chain.
 *
 * Engines are tried in the user-configured priority order
 * (Settings.engineOrder, default local -> server -> ai). An engine is
 * skipped when unavailable/unconfigured and the chain moves on when it
 * throws (unsupported pair, HTTP error, ...). The result's `provider`
 * therefore always names the engine that actually produced the translation.
 *
 * ModelDownloadConsentRequiredError is propagated immediately: the caller
 * asks the user before any language pack is downloaded, and never silently
 * falls through to a third-party engine while a local download is pending.
 */
import type { EngineId, LocalSettings, Settings } from '../settings/schema';
import { AiEngine, type AiEngineDeps } from './ai-api';
import { ServerEngine, type ServerEngineDeps } from './server';
import {
  ModelDownloadConsentRequiredError,
  type TranslateEngine,
  type TranslateOptions,
  type TranslateResult,
} from './types';

export interface EngineAttempt {
  engineId: EngineId;
  error: string;
}

export class AllEnginesFailedError extends Error {
  readonly code = 'all-engines-failed';
  constructor(readonly attempts: EngineAttempt[]) {
    super(
      attempts.length === 0
        ? 'No translation engine is configured'
        : `All translation engines failed: ${attempts
            .map((a) => `${a.engineId} (${a.error})`)
            .join('; ')}`,
    );
    this.name = 'AllEnginesFailedError';
  }
}

/** Move an engine one step in the priority order (options-page UI). */
export function moveEngine(
  order: readonly EngineId[],
  id: EngineId,
  direction: 'up' | 'down',
): EngineId[] {
  const next = [...order];
  const index = next.indexOf(id);
  const swapWith = direction === 'up' ? index - 1 : index + 1;
  if (index < 0 || swapWith < 0 || swapWith >= next.length) return next;
  const other = next[swapWith];
  if (other === undefined) return next;
  next[swapWith] = id;
  next[index] = other;
  return next;
}

export class FallbackEngine implements TranslateEngine {
  name = 'Engine fallback chain';

  private engines: Partial<Record<EngineId, TranslateEngine>>;
  private order: EngineId[];

  constructor(engines: Partial<Record<EngineId, TranslateEngine>>, order: EngineId[]) {
    this.engines = engines;
    this.order = [...order];
  }

  /** The first engine in the current order (interface requirement). */
  get id(): EngineId {
    return this.order[0] ?? 'local';
  }

  setOrder(order: EngineId[]): void {
    this.order = [...order];
  }

  replaceEngines(engines: Partial<Record<EngineId, TranslateEngine>>): void {
    this.engines = engines;
  }

  engineFor(id: EngineId): TranslateEngine | undefined {
    return this.engines[id];
  }

  private orderedEngines(): TranslateEngine[] {
    const seen = new Set<EngineId>();
    const out: TranslateEngine[] = [];
    for (const id of [...this.order, 'local', 'server', 'ai'] as EngineId[]) {
      if (seen.has(id)) continue;
      seen.add(id);
      const engine = this.engines[id];
      if (engine) out.push(engine);
    }
    return out;
  }

  async isAvailable(): Promise<boolean> {
    for (const engine of this.orderedEngines()) {
      if (await engine.isAvailable().catch(() => false)) return true;
    }
    return false;
  }

  async supportedPairs(): Promise<Array<{ source: string; target: string }>> {
    const seen = new Set<string>();
    const out: Array<{ source: string; target: string }> = [];
    for (const engine of this.orderedEngines()) {
      const pairs = await engine.supportedPairs().catch(() => []);
      for (const pair of pairs) {
        const key = `${pair.source}->${pair.target}`;
        if (!seen.has(key)) {
          seen.add(key);
          out.push(pair);
        }
      }
    }
    return out;
  }

  async translate(
    text: string,
    source: string,
    target: string,
    options?: TranslateOptions,
  ): Promise<TranslateResult> {
    const attempts: EngineAttempt[] = [];
    for (const engine of this.orderedEngines()) {
      if (options?.signal?.aborted) {
        throw options.signal.reason instanceof Error
          ? options.signal.reason
          : new Error('Translation aborted');
      }
      const available = await engine.isAvailable().catch(() => false);
      if (!available) {
        attempts.push({ engineId: engine.id, error: 'unavailable or not configured' });
        continue;
      }
      try {
        return await engine.translate(text, source, target, options);
      } catch (error) {
        if (options?.signal?.aborted) throw error;
        if (error instanceof ModelDownloadConsentRequiredError) throw error;
        attempts.push({
          engineId: engine.id,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
    throw new AllEnginesFailedError(attempts);
  }

  async detectLanguage(text: string): Promise<string | null> {
    for (const engine of this.orderedEngines()) {
      if (!engine.detectLanguage) continue;
      const detected = await engine.detectLanguage(text).catch(() => null);
      if (detected) return detected;
    }
    return null;
  }
}

export interface EngineChainDeps {
  /** Local engine proxy (background -> offscreen on Chrome, direct on Firefox). */
  local: TranslateEngine;
  server?: ServerEngineDeps;
  ai?: AiEngineDeps;
}

/**
 * Build the chain from settings. Server/AI configs are read through
 * getters over `getLocalSettings` when provided, so options-page edits
 * apply without rebuilding the chain.
 */
export function createEngineChain(
  settings: Settings,
  localSettings: LocalSettings | (() => LocalSettings),
  deps: EngineChainDeps,
): FallbackEngine {
  const getLocal =
    typeof localSettings === 'function'
      ? (localSettings as () => LocalSettings)
      : () => localSettings;
  return new FallbackEngine(
    {
      local: deps.local,
      server: new ServerEngine(() => getLocal().server, deps.server),
      ai: new AiEngine(() => getLocal().ai, deps.ai),
    },
    settings.engineOrder,
  );
}
