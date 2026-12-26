import {
  BergamotEngine,
  ModelDownloadConsentRequiredError,
  bergamotPair,
  normalizeBergamotCode,
  parseBergamotRegistry,
  releaseScore,
  type BergamotRuntime,
} from '../../src/engines/local-bergamot';
import {
  CacheStorageModelStore,
  MemoryModelStore,
  type StoredModelPack,
} from '../../src/engines/model-store';
import { UnsupportedPairError, type FetchLike } from '../../src/engines/types';

/* Fixtures shaped like Mozilla's real models.json (verified 2026-12-25):
 * baseUrl + models[pair][] with releaseStatus/architecture/files(.gz),
 * split srcVocab/trgVocab for en-zh, single vocab elsewhere. Real
 * releaseStatus values include "Release", "Release Desktop" and
 * "Release Android". */

async function gzip(text: string): Promise<ArrayBuffer> {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function makeRegistry() {
  const pack = async (pair: string, splitVocab: boolean) => {
    const [source, target] = pair.split('-');
    const files: Record<string, unknown> = {
      lexicalShortlist: { path: `models/${pair}/x/exported/lex.${pair}.bin.gz` },
      model: {
        path: `models/${pair}/x/exported/model.${pair}.bin.gz`,
        uncompressedSize: `model-${pair}`.length,
        uncompressedHash: await sha256Hex(`model-${pair}`),
      },
    };
    if (splitVocab) {
      files.srcVocab = { path: `models/${pair}/x/exported/srcvocab.${pair}.spm.gz` };
      files.trgVocab = { path: `models/${pair}/x/exported/trgvocab.${pair}.spm.gz` };
    } else {
      files.vocab = { path: `models/${pair}/x/exported/vocab.${pair}.spm.gz` };
    }
    return [
      // A non-Release entry first: must be ignored in favour of Release.
      {
        architecture: 'base',
        releaseStatus: null,
        sourceLanguage: source,
        targetLanguage: target,
        files,
      },
      {
        architecture: 'base-memory',
        releaseStatus: 'Release',
        sourceLanguage: source,
        targetLanguage: target,
        files,
      },
    ];
  };
  return {
    baseUrl: 'https://models.example.com',
    models: {
      'en-zh': await pack('en-zh', true),
      'ja-en': await pack('ja-en', false),
      // Nightly-only pair: not usable.
      'xx-en': [
        {
          architecture: 'tiny',
          releaseStatus: 'Nightly',
          sourceLanguage: 'xx',
          targetLanguage: 'en',
          files: {
            lexicalShortlist: { path: 'models/xx-en/lex.gz' },
            model: { path: 'models/xx-en/model.gz', uncompressedSize: 1 },
            vocab: { path: 'models/xx-en/vocab.gz' },
          },
        },
      ],
    },
  };
}

function mockFetch(registry: unknown): FetchLike & { urls: string[] } {
  const urls: string[] = [];
  const fn = (async (url: string) => {
    urls.push(url);
    if (url.endsWith('models.json')) {
      return new Response(JSON.stringify(registry), {
        headers: { 'content-type': 'application/json' },
      });
    }
    // Model files: content is derived from the path role/pair so the
    // model checksum (over "model-<pair>") verifies after gunzip.
    const match = /models\/([^/]+)\/x\/exported\/(\w+)\./.exec(url);
    const pair = match?.[1] ?? '?';
    const role = match?.[2] ?? '?';
    const text = role === 'model' ? `model-${pair}` : `${role}-${pair}`;
    return new Response(await gzip(text));
  }) as FetchLike & { urls: string[] };
  fn.urls = urls;
  return fn;
}

function mockRuntime(): BergamotRuntime & {
  created: string[];
  translateOptions: Array<{ html?: boolean } | undefined>;
} {
  const created: string[] = [];
  const translateOptions: Array<{ html?: boolean } | undefined> = [];
  return {
    created,
    translateOptions,
    async createTranslator(files, pair) {
      created.push(`${pair.source}-${pair.target}`);
      // Sanity: decompressed model bytes arrived intact.
      const modelText = new TextDecoder().decode(files.model);
      expect(modelText).toBe(`model-${pair.source}-${pair.target}`);
      expect(files.vocabs.length).toBeGreaterThan(0);
      return {
        async translate(text: string, options?: { html?: boolean }) {
          translateOptions.push(options);
          return `[${pair.target}] ${text}`;
        },
      };
    },
  };
}

describe('bergamot code mapping', () => {
  it('maps Chinese variants and primary subtags', () => {
    expect(normalizeBergamotCode('zh-CN')).toBe('zh');
    expect(normalizeBergamotCode('zh-TW')).toBe('zh_hant');
    expect(normalizeBergamotCode('en-US')).toBe('en');
    expect(bergamotPair('en', 'zh-CN')).toBe('en-zh');
  });
});

describe('parseBergamotRegistry', () => {
  it('keeps only Release packs with complete files', async () => {
    const { baseUrl, packs } = parseBergamotRegistry(await makeRegistry());
    expect(baseUrl).toBe('https://models.example.com');
    expect([...packs.keys()].sort()).toEqual(['en-zh', 'ja-en']);
    expect(packs.get('en-zh')?.architecture).toBe('base-memory');
    expect(Object.keys(packs.get('en-zh')?.files ?? {})).toContain('srcVocab');
  });

  it('prefers Release Desktop/base over Release Android/base-memory', () => {
    expect(releaseScore({ releaseStatus: 'Release Desktop', architecture: 'base' })).toBe(4);
    expect(releaseScore({ releaseStatus: 'Release Android', architecture: 'base-memory' })).toBe(1);
    expect(releaseScore({ releaseStatus: 'Release', architecture: 'base-memory' })).toBe(3);
    expect(releaseScore({ releaseStatus: null, architecture: 'base' })).toBe(-1);
    const files = {
      model: { path: 'm.gz', uncompressedSize: 10 },
      lexicalShortlist: { path: 'l.gz' },
      vocab: { path: 'v.gz' },
    };
    const { packs } = parseBergamotRegistry({
      baseUrl: 'https://x',
      models: {
        'zh-en': [
          {
            architecture: 'base-memory',
            releaseStatus: 'Release Android',
            sourceLanguage: 'zh',
            targetLanguage: 'en',
            files: { ...files, model: { path: 'android.gz', uncompressedSize: 5 } },
          },
          {
            architecture: 'base',
            releaseStatus: 'Release Desktop',
            sourceLanguage: 'zh',
            targetLanguage: 'en',
            files: { ...files, model: { path: 'desktop.gz', uncompressedSize: 20 } },
          },
        ],
      },
    });
    expect(packs.get('zh-en')?.architecture).toBe('base');
    expect(packs.get('zh-en')?.approxBytes).toBe(20);
  });
});

describe('BergamotEngine', () => {
  it('downloads after consent, verifies checksum, stores and translates', async () => {
    const store = new MemoryModelStore();
    const fetchFn = mockFetch(await makeRegistry());
    const runtime = mockRuntime();
    const consents: number[] = [];
    const progress: number[] = [];
    const engine = new BergamotEngine({
      store,
      fetch: fetchFn,
      registryUrl: 'https://models.example.com/models.json',
      loadRuntime: async () => runtime,
      consent: (request) => {
        consents.push(request.approxBytes);
        expect(request.pair).toBe('en-zh');
        return true;
      },
    });

    const result = await engine.translate('hello', 'en', 'zh-CN', {
      onDownloadProgress: (f) => progress.push(f),
    });
    expect(result).toEqual({ text: '[zh] hello', detectedSource: 'en', provider: 'local' });
    expect(consents).toHaveLength(1);
    expect(progress.at(-1)).toBe(1);
    expect(runtime.created).toEqual(['en-zh']);

    const downloaded = await engine.listDownloaded();
    expect(downloaded.map((p) => p.pair)).toEqual(['en-zh']);
    expect(downloaded[0]?.totalBytes).toBeGreaterThan(0);

    // Second translation reuses pack + translator: no new downloads.
    const urlsBefore = fetchFn.urls.length;
    await engine.translate('again', 'en', 'zh-CN');
    expect(fetchFn.urls.length).toBe(urlsBefore);
    expect(runtime.created).toEqual(['en-zh']);

    // HTML mode is forwarded to the bergamot worker.
    await engine.translate('hello <x id="0"></x>', 'en', 'zh-CN', { html: true });
    expect(runtime.translateOptions.at(-1)).toEqual({ html: true });

    await engine.deleteDownloaded('en-zh');
    expect(await engine.listDownloaded()).toEqual([]);
  });

  it('never downloads without consent and reports size for the consent UI', async () => {
    const fetchFn = mockFetch(await makeRegistry());
    const engine = new BergamotEngine({
      store: new MemoryModelStore(),
      fetch: fetchFn,
      registryUrl: 'https://models.example.com/models.json',
      loadRuntime: async () => mockRuntime(),
    });
    const error = await engine.translate('hello', 'en', 'zh-CN').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ModelDownloadConsentRequiredError);
    const consentError = error as ModelDownloadConsentRequiredError;
    expect(consentError.pair).toBe('en-zh');
    expect(consentError.approxBytes).toBe('model-en-zh'.length);
    expect(consentError.fileCount).toBe(4);
    expect(fetchFn.urls.filter((u) => u.includes('/exported/'))).toEqual([]);
  });

  it('reports the total missing size for a pivot path in one consent error', async () => {
    const engine = new BergamotEngine({
      store: new MemoryModelStore(),
      fetch: mockFetch(await makeRegistry()),
      registryUrl: 'https://models.example.com/models.json',
      loadRuntime: async () => mockRuntime(),
    });
    const error = await engine.translate('こんにちは', 'ja', 'zh-CN').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ModelDownloadConsentRequiredError);
    const consentError = error as ModelDownloadConsentRequiredError;
    expect(consentError.pair).toBe('ja-zh');
    expect(consentError.source).toBe('ja');
    expect(consentError.target).toBe('zh');
    expect(consentError.approxBytes).toBe('model-ja-en'.length + 'model-en-zh'.length);
    expect(consentError.fileCount).toBe(3 + 4);
  });

  it('downloads when the caller passes allowDownload after consent', async () => {
    const engine = new BergamotEngine({
      store: new MemoryModelStore(),
      fetch: mockFetch(await makeRegistry()),
      registryUrl: 'https://models.example.com/models.json',
      loadRuntime: async () => mockRuntime(),
    });
    const result = await engine.translate('hello', 'en', 'zh-CN', { allowDownload: true });
    expect(result.text).toBe('[zh] hello');
  });

  it('pivots through English when no direct pack exists', async () => {
    const runtime = mockRuntime();
    const engine = new BergamotEngine({
      store: new MemoryModelStore(),
      fetch: mockFetch(await makeRegistry()),
      registryUrl: 'https://models.example.com/models.json',
      loadRuntime: async () => runtime,
      consent: () => true,
    });
    const result = await engine.translate('こんにちは', 'ja', 'zh-CN');
    expect(result.text).toBe('[zh] [en] こんにちは');
    expect(runtime.created).toEqual(['ja-en', 'en-zh']);
    expect((await engine.listDownloaded()).map((p) => p.pair)).toEqual(['en-zh', 'ja-en']);
  });

  it('reports pair status: downloaded / downloadable / pivot / unsupported', async () => {
    const engine = new BergamotEngine({
      store: new MemoryModelStore(),
      fetch: mockFetch(await makeRegistry()),
      registryUrl: 'https://models.example.com/models.json',
      loadRuntime: async () => mockRuntime(),
    });
    expect((await engine.pairStatus('en', 'zh-CN')).state).toBe('downloadable');
    const pivot = await engine.pairStatus('ja', 'zh-CN');
    expect(pivot.state).toBe('downloadable');
    if (pivot.state === 'downloadable') expect(pivot.pivot).toBe(true);
    expect((await engine.pairStatus('xx', 'zh-CN')).state).toBe('unsupported');
    await engine.downloadPack('en', 'zh-CN');
    expect((await engine.pairStatus('en', 'zh-CN')).state).toBe('downloaded');
  });

  it('reports unknown when the registry cannot be reached', async () => {
    const engine = new BergamotEngine({
      store: new MemoryModelStore(),
      fetch: async () => {
        throw new Error('network down');
      },
      registryUrl: 'https://models.example.com/models.json',
      loadRuntime: async () => mockRuntime(),
    });
    expect((await engine.pairStatus('en', 'zh-CN')).state).toBe('unknown');
  });

  it('downloads both packs for an English-pivot pair', async () => {
    const store = new MemoryModelStore();
    const engine = new BergamotEngine({
      store,
      fetch: mockFetch(await makeRegistry()),
      registryUrl: 'https://models.example.com/models.json',
      loadRuntime: async () => mockRuntime(),
    });
    const progress: number[] = [];
    const result = await engine.downloadPack('ja', 'zh-CN', {
      onDownloadProgress: (fraction) => progress.push(fraction),
    });
    expect(result.meta.pair).toBe('en-zh');
    expect((await engine.listDownloaded()).map((p) => p.pair).sort()).toEqual(['en-zh', 'ja-en']);
    expect(progress.at(-1)).toBe(1);
    expect((await engine.pairStatus('ja', 'zh-CN')).state).toBe('downloaded');
  });

  it('throws UnsupportedPairError for pairs Mozilla does not ship', async () => {
    const engine = new BergamotEngine({
      store: new MemoryModelStore(),
      fetch: mockFetch(await makeRegistry()),
      registryUrl: 'https://models.example.com/models.json',
      loadRuntime: async () => mockRuntime(),
      consent: () => true,
    });
    await expect(engine.translate('hi', 'xx', 'zh-CN')).rejects.toBeInstanceOf(
      UnsupportedPairError,
    );
  });

  it('recreates the translator after a translation failure', async () => {
    let attempts = 0;
    const engine = new BergamotEngine({
      store: new MemoryModelStore(),
      fetch: mockFetch(await makeRegistry()),
      registryUrl: 'https://models.example.com/models.json',
      consent: () => true,
      loadRuntime: async () => ({
        async createTranslator(_files, pair) {
          attempts += 1;
          const attempt = attempts;
          return {
            async translate(text: string) {
              if (attempt === 1) throw new Error('worker died');
              return `[${pair.target}] ${text}`;
            },
          };
        },
      }),
    });
    await expect(engine.translate('hello', 'en', 'zh-CN')).rejects.toThrow('worker died');
    expect((await engine.translate('hello', 'en', 'zh-CN')).text).toBe('[zh] hello');
    expect(attempts).toBe(2);
  });

  it('surfaces a clear error when the WASM runtime cannot start', async () => {
    const engine = new BergamotEngine({
      store: new MemoryModelStore(),
      fetch: mockFetch(await makeRegistry()),
      registryUrl: 'https://models.example.com/models.json',
      loadRuntime: async () => {
        throw new Error('Web Workers are not available in this context');
      },
      consent: () => true,
    });
    await expect(engine.translate('hello', 'en', 'zh-CN')).rejects.toThrow(/Web Workers/);
  });

  it('rejects a pack whose model checksum does not match', async () => {
    const registry = await makeRegistry();
    const fetchFn: FetchLike = async (url) => {
      if (url.endsWith('models.json')) return new Response(JSON.stringify(registry));
      return new Response(await gzip('tampered'));
    };
    const store = new MemoryModelStore();
    const engine = new BergamotEngine({
      store,
      fetch: fetchFn,
      registryUrl: 'https://models.example.com/models.json',
      loadRuntime: async () => mockRuntime(),
      consent: () => true,
    });
    await expect(engine.downloadPack('en', 'zh-CN')).rejects.toThrow(/checksum/);
    expect(await store.list()).toEqual([]);
  });
});

describe('CacheStorageModelStore', () => {
  it('round-trips packs through a fake Cache Storage', async () => {
    const entries = new Map<string, Response>();
    const fakeCache = {
      async keys() {
        return [...entries.keys()].map((url) => new Request(url));
      },
      async match(request: Request | string) {
        const url = typeof request === 'string' ? request : request.url;
        return entries.get(url)?.clone();
      },
      async put(request: Request | string, response: Response) {
        const url = typeof request === 'string' ? request : request.url;
        entries.set(url, response);
      },
      async delete(request: Request | string) {
        const url = typeof request === 'string' ? request : request.url;
        return entries.delete(url);
      },
    };
    const store = new CacheStorageModelStore({
      open: async () => fakeCache,
    } as unknown as CacheStorage);

    const pack: StoredModelPack = {
      meta: {
        pair: 'en-zh',
        source: 'en',
        target: 'zh',
        fileRoles: ['model', 'vocab'],
        totalBytes: 7,
        downloadedAt: 1,
      },
      files: {
        model: new TextEncoder().encode('model').buffer as ArrayBuffer,
        vocab: new TextEncoder().encode('vo').buffer as ArrayBuffer,
      },
    };
    await store.put(pack);
    expect(await store.has('en-zh')).toBe(true);
    expect((await store.list()).map((p) => p.pair)).toEqual(['en-zh']);
    const loaded = await store.get('en-zh');
    expect(new TextDecoder().decode(loaded?.files.model)).toBe('model');
    await store.delete('en-zh');
    expect(await store.list()).toEqual([]);
    expect(await store.get('en-zh')).toBeNull();
  });
});
