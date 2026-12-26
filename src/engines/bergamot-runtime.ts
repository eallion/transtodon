/**
 * Main-thread client for the bergamot WASM worker. Implements the
 * injectable `BergamotRuntime` used by the local engine; the worker
 * itself lives in `bergamot-worker.ts` and is bundled by Vite.
 */
import type { BergamotModelFiles, BergamotRuntime, BergamotTranslator } from './bergamot-types';
import type { WorkerRequest, WorkerRequestPayload, WorkerResponse } from './bergamot-worker';
import BergamotWorker from './bergamot-worker.ts?worker';

/** Marian YAML config matching Mozilla's intgemm alpha models. */
export function bergamotConfig(modelName?: string): string {
  const gemmPrecision = modelName?.endsWith('intgemm8.bin') ? 'int8shiftAll' : 'int8shiftAlphaAll';
  return [
    'beam-size: 1',
    'normalize: 1.0',
    'word-penalty: 0',
    'cpu-threads: 0',
    `gemm-precision: ${gemmPrecision}`,
    'skip-cost: true',
    'alignment: soft',
    'quiet: true',
    'quiet-translation: true',
    'max-length-break: 128',
    'mini-batch-words: 1024',
    'workspace: 128',
    'max-length-factor: 2.0',
    '',
  ].join('\n');
}

interface PendingCall {
  resolve: (response: WorkerResponse) => void;
  reject: (error: Error) => void;
}

function extensionUrl(path: string): string {
  const globals = globalThis as {
    browser?: { runtime?: { getURL?: (path: string) => string } };
    chrome?: { runtime?: { getURL?: (path: string) => string } };
  };
  const runtime = globals.browser?.runtime ?? globals.chrome?.runtime;
  return runtime?.getURL?.(path) ?? path;
}

export class WorkerBergamotRuntime implements BergamotRuntime {
  private worker: Worker | null = null;
  private nextId = 0;
  private modelSeq = 0;
  private readonly pending = new Map<number, PendingCall>();
  private readonly workerFactory: (() => Worker) | null;

  constructor(options: { workerFactory?: () => Worker } = {}) {
    this.workerFactory = options.workerFactory ?? null;
  }

  private ensureWorker(): Worker {
    if (this.worker) return this.worker;
    const worker = this.workerFactory ? this.workerFactory() : new BergamotWorker();
    worker.addEventListener('message', (event: MessageEvent<WorkerResponse>) => {
      const message = event.data;
      const pending = this.pending.get(message.id);
      if (!pending) return;
      this.pending.delete(message.id);
      if (message.ok) pending.resolve(message);
      else pending.reject(new Error(message.error));
    });
    worker.addEventListener('error', (event) => {
      const error = new Error(event.message || 'Bergamot worker failed to load');
      for (const pending of this.pending.values()) pending.reject(error);
      this.pending.clear();
      if (this.worker === worker) this.worker = null;
    });
    this.worker = worker;
    return worker;
  }

  private call(
    payload: WorkerRequestPayload,
    transfer: Transferable[] = [],
  ): Promise<WorkerResponse> {
    const worker = this.ensureWorker();
    const id = ++this.nextId;
    const request: WorkerRequest = { ...payload, id };
    return new Promise<WorkerResponse>((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      try {
        worker.postMessage(request, transfer);
      } catch (error) {
        this.pending.delete(id);
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    });
  }

  async createTranslator(
    files: BergamotModelFiles,
    pair: { source: string; target: string },
  ): Promise<BergamotTranslator> {
    const modelId = `m${++this.modelSeq}`;
    const config = bergamotConfig(`${pair.source}-${pair.target}`);
    await this.call(
      {
        type: 'loadModel',
        modelId,
        model: files.model,
        shortlist: files.lexicalShortlist,
        vocabs: files.vocabs,
        config,
        wasmUrl: extensionUrl('/bergamot-translator-worker.wasm'),
      },
      [files.model, files.lexicalShortlist, ...files.vocabs],
    );
    return {
      translate: async (text: string, options?: { html?: boolean }) => {
        const response = await this.call({
          type: 'translate',
          modelId,
          texts: [text],
          html: options?.html,
        });
        return 'texts' in response ? (response.texts?.[0] ?? '') : '';
      },
      destroy: () => {
        void this.call({ type: 'deleteModel', modelId }).catch(() => undefined);
      },
    };
  }

  dispose(): void {
    this.worker?.terminate();
    this.worker = null;
    for (const pending of this.pending.values())
      pending.reject(new Error('Bergamot runtime disposed'));
    this.pending.clear();
  }
}

export async function loadWorkerBergamotRuntime(): Promise<BergamotRuntime> {
  if (typeof Worker === 'undefined') {
    throw new Error('Web Workers are not available in this context');
  }
  return new WorkerBergamotRuntime();
}
