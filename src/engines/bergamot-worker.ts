/**
 * Bergamot WASM worker: wraps `@anylang/bergamot-wasm` (Mozilla Bergamot
 * engine compiled to WebAssembly, actively maintained, TypeScript types)
 * behind a small message protocol. Runs off the UI thread in a module
 * worker created from the extension origin (offscreen document on Chrome,
 * background event page on Firefox).
 */
import createBergamotModule, {
  type BergamotBlockingService,
  type BergamotEmscriptenModule,
  type BergamotWasmTranslationModel,
} from '@anylang/bergamot-wasm';

export type WorkerRequestPayload =
  | {
      type: 'loadModel';
      modelId: string;
      model: ArrayBuffer;
      shortlist: ArrayBuffer;
      vocabs: ArrayBuffer[];
      config: string;
      wasmUrl: string;
    }
  | { type: 'translate'; modelId: string; texts: string[]; html?: boolean }
  | { type: 'deleteModel'; modelId: string }
  | { type: 'ping' };

export type WorkerRequest = WorkerRequestPayload & { id: number };

export type WorkerResponse =
  { id: number; ok: true; texts?: string[] } | { id: number; ok: false; error: string };

const scope = globalThis as unknown as {
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
  postMessage(message: WorkerResponse): void;
};

let modulePromise: Promise<BergamotEmscriptenModule> | null = null;
let currentModule: BergamotEmscriptenModule | null = null;
let service: BergamotBlockingService | null = null;
const models = new Map<string, BergamotWasmTranslationModel>();

async function getModule(wasmUrl: string): Promise<BergamotEmscriptenModule> {
  if (!modulePromise) {
    modulePromise = (async () => {
      const response = await fetch(wasmUrl);
      if (!response.ok) throw new Error(`Failed to load bergamot WASM (HTTP ${response.status})`);
      const wasmBinary = await response.arrayBuffer();
      return createBergamotModule({ wasmBinary });
    })();
    modulePromise.catch(() => {
      modulePromise = null;
    });
  }
  return modulePromise;
}

function getService(module: BergamotEmscriptenModule): BergamotBlockingService {
  if (!service) service = new module.BlockingService({ cacheSize: 0 });
  return service;
}

function loadModel(request: Extract<WorkerRequest, { type: 'loadModel' }>): void {
  const mod = currentModule;
  if (!mod) throw new Error('Bergamot module not initialized');
  const previous = models.get(request.modelId);
  if (previous) {
    previous.delete();
    models.delete(request.modelId);
  }
  const toMemory = (buffer: ArrayBuffer, alignment: number) => {
    const memory = new mod.AlignedMemory(buffer.byteLength, alignment);
    memory.getByteArrayView().set(new Int8Array(buffer));
    return memory;
  };
  const modelMemory = toMemory(request.model, 256);
  const shortlistMemory = toMemory(request.shortlist, 64);
  const vocabList = new mod.AlignedMemoryList();
  for (const vocab of request.vocabs) vocabList.push_back(toMemory(vocab, 64));
  const model = new mod.TranslationModel(
    request.config,
    modelMemory,
    shortlistMemory,
    vocabList,
    null,
  );
  vocabList.delete();
  models.set(request.modelId, model);
}

function translate(request: Extract<WorkerRequest, { type: 'translate' }>): string[] {
  const model = models.get(request.modelId);
  if (!model) throw new Error(`Bergamot model ${request.modelId} is not loaded`);
  const mod = currentModule;
  if (!mod) throw new Error('Bergamot module not ready');
  const svc = getService(mod);
  const input = new mod.VectorString();
  const options = new mod.VectorResponseOptions();
  const nonEmpty: number[] = [];
  request.texts.forEach((text, index) => {
    if (text.trim() === '') return;
    input.push_back(text);
    options.push_back({ alignment: false, html: Boolean(request.html), qualityScores: false });
    nonEmpty.push(index);
  });
  const out = request.texts.map(() => '');
  if (nonEmpty.length === 0) {
    input.delete();
    options.delete();
    return out;
  }
  let response: ReturnType<BergamotBlockingService['translate']> | null = null;
  try {
    response = svc.translate(model, input, options);
    nonEmpty.forEach((originalIndex, i) => {
      out[originalIndex] = response?.get(i).getTranslatedText() ?? '';
    });
  } finally {
    response?.delete();
    input.delete();
    options.delete();
  }
  return out;
}

scope.onmessage = (event) => {
  const request = event.data;
  void (async () => {
    try {
      switch (request.type) {
        case 'ping':
          scope.postMessage({ id: request.id, ok: true });
          break;
        case 'loadModel':
          currentModule = await getModule(request.wasmUrl);
          loadModel(request);
          scope.postMessage({ id: request.id, ok: true });
          break;
        case 'translate':
          scope.postMessage({ id: request.id, ok: true, texts: translate(request) });
          break;
        case 'deleteModel': {
          const model = models.get(request.modelId);
          if (model) {
            model.delete();
            models.delete(request.modelId);
          }
          scope.postMessage({ id: request.id, ok: true });
          break;
        }
      }
    } catch (error) {
      scope.postMessage({
        id: request.id,
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  })();
};
