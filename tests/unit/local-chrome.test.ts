import {
  ChromeLocalEngine,
  UnsupportedPairError,
  type LanguageDetectorStatic,
  type TranslatorStatic,
} from '../../src/engines/local-chrome';

function fakeTranslator(
  availability: 'available' | 'downloadable' | 'unavailable' = 'available',
): TranslatorStatic & { created: Array<{ sourceLanguage: string; targetLanguage: string }> } {
  const created: Array<{ sourceLanguage: string; targetLanguage: string }> = [];
  return {
    created,
    async availability() {
      return availability;
    },
    async create(options) {
      created.push({
        sourceLanguage: options.sourceLanguage,
        targetLanguage: options.targetLanguage,
      });
      options.monitor?.({
        addEventListener(_type, cb) {
          cb({ loaded: 0.5 });
          cb({ loaded: 1 });
        },
      });
      return {
        async translate(text: string) {
          return `[${options.targetLanguage}] ${text}`;
        },
      };
    },
  };
}

describe('ChromeLocalEngine', () => {
  it('is unavailable without the Translator global', async () => {
    const engine = new ChromeLocalEngine({ translator: null, languageDetector: null });
    expect(await engine.isAvailable()).toBe(false);
    await expect(engine.translate('hi', 'en', 'zh-CN')).rejects.toBeInstanceOf(
      UnsupportedPairError,
    );
    expect(await engine.detectLanguage('hello')).toBeNull();
  });

  it('normalises codes, reports download progress, caches translator', async () => {
    const api = fakeTranslator('downloadable');
    const engine = new ChromeLocalEngine({ translator: api, languageDetector: null });
    const progress: number[] = [];
    const result = await engine.translate('hello', 'en-US', 'zh-CN', {
      onDownloadProgress: (f) => progress.push(f),
    });
    expect(result).toEqual({ text: '[zh-Hans] hello', detectedSource: 'en', provider: 'local' });
    expect(progress).toEqual([0.5, 1]);
    expect(api.created).toEqual([{ sourceLanguage: 'en', targetLanguage: 'zh-Hans' }]);

    await engine.translate('again', 'en', 'zh-CN');
    expect(api.created).toHaveLength(1); // cached per pair
  });

  it('maps HTML placeholder tags to plain tokens and back for the text-only API', async () => {
    const seen: string[] = [];
    const api: TranslatorStatic = {
      async availability() {
        return 'available';
      },
      async create() {
        return {
          async translate(text: string) {
            seen.push(text);
            return text.replace('Hello', '你好');
          },
        };
      },
    };
    const engine = new ChromeLocalEngine({ translator: api, languageDetector: null });
    const result = await engine.translate('Hello <x id="0"></x>', 'en', 'zh-CN', { html: true });
    expect(seen).toEqual(['Hello ⟦0⟧']);
    expect(result.text).toBe('你好 <x id="0"></x>');
  });

  it('throws UnsupportedPairError for unavailable pairs', async () => {
    const engine = new ChromeLocalEngine({
      translator: fakeTranslator('unavailable'),
      languageDetector: null,
    });
    await expect(engine.translate('hi', 'xx', 'zh-CN')).rejects.toBeInstanceOf(
      UnsupportedPairError,
    );
  });

  it('returns text unchanged for same-language pairs', async () => {
    const engine = new ChromeLocalEngine({ translator: fakeTranslator(), languageDetector: null });
    expect((await engine.translate('你好', 'zh-CN', 'zh')).text).toBe('你好');
  });

  it('times out when the model download makes no progress and retries later', async () => {
    let attempts = 0;
    const api: TranslatorStatic = {
      async availability() {
        return 'downloadable';
      },
      create() {
        attempts += 1;
        if (attempts === 1) return new Promise(() => undefined); // hangs
        return Promise.resolve({
          async translate(text: string) {
            return `ok:${text}`;
          },
        });
      },
    };
    const engine = new ChromeLocalEngine({
      translator: api,
      languageDetector: null,
      createTimeoutMs: 20,
    });
    await expect(engine.translate('hello', 'en', 'zh-CN')).rejects.toThrow(/timed out/);
    expect((await engine.translate('hello', 'en', 'zh-CN')).text).toBe('ok:hello');
    expect(attempts).toBe(2);
  });

  it('times out a hanging LanguageDetector create and retries later', async () => {
    let attempts = 0;
    const detector: LanguageDetectorStatic = {
      async availability() {
        return 'downloadable';
      },
      create() {
        attempts += 1;
        if (attempts === 1) return new Promise(() => undefined);
        return Promise.resolve({
          async detect() {
            return [{ detectedLanguage: 'fr', confidence: 0.9 }];
          },
        });
      },
    };
    const engine = new ChromeLocalEngine({
      translator: null,
      languageDetector: detector,
      createTimeoutMs: 20,
    });
    expect(await engine.detectLanguage('bonjour')).toBeNull();
    expect(await engine.detectLanguage('bonjour')).toBe('fr');
    expect(attempts).toBe(2);
  });

  it('detects language with confidence threshold', async () => {
    const detector: LanguageDetectorStatic = {
      async availability() {
        return 'available';
      },
      async create() {
        return {
          async detect(text: string) {
            return text.includes('bonjour')
              ? [{ detectedLanguage: 'fr', confidence: 0.95 }]
              : [{ detectedLanguage: 'und', confidence: 0.1 }];
          },
        };
      },
    };
    const engine = new ChromeLocalEngine({ translator: null, languageDetector: detector });
    expect(await engine.detectLanguage('bonjour le monde')).toBe('fr');
    expect(await engine.detectLanguage('???')).toBeNull();
  });
});
