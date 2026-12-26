import { LocalEngine } from '../../src/engines/local';
import type { BergamotEngine } from '../../src/engines/local-bergamot';
import type { ChromeLocalEngine } from '../../src/engines/local-chrome';
import { ModelDownloadConsentRequiredError } from '../../src/engines/types';

function fakeChrome(overrides: Partial<ChromeLocalEngine> = {}): ChromeLocalEngine & {
  calls: number;
} {
  const engine = {
    calls: 0,
    async isAvailable() {
      return true;
    },
    async availability() {
      return 'downloadable' as const;
    },
    async translate(text: string, source: string, _target: string) {
      engine.calls += 1;
      return { text: `chrome:${text}`, detectedSource: source, provider: 'local' };
    },
    async detectLanguage() {
      return null as string | null;
    },
    ...overrides,
  };
  return engine as unknown as ChromeLocalEngine & { calls: number };
}

function fakeBergamot(overrides: Partial<BergamotEngine> = {}): BergamotEngine & {
  calls: number;
} {
  const engine = {
    calls: 0,
    async isAvailable() {
      return true;
    },
    async translate(text: string, source: string, _target: string) {
      engine.calls += 1;
      return { text: `bergamot:${text}`, detectedSource: source, provider: 'local' };
    },
    async pairStatus() {
      return {
        state: 'downloadable' as const,
        pair: 'en-zh',
        approxBytes: 10,
        fileCount: 3,
        pivot: false,
      };
    },
    async listDownloaded() {
      return [];
    },
    async downloadPack() {
      throw new Error('not used');
    },
    async deleteDownloaded() {},
    ...overrides,
  };
  return engine as unknown as BergamotEngine & { calls: number };
}

describe('LocalEngine', () => {
  it('uses Chrome Translator first when it succeeds', async () => {
    const chrome = fakeChrome();
    const bergamot = fakeBergamot();
    const engine = new LocalEngine(chrome, bergamot);
    const result = await engine.translate('hello', 'en', 'zh-CN');
    expect(result.text).toBe('chrome:hello');
    expect(chrome.calls).toBe(1);
    expect(bergamot.calls).toBe(0);
  });

  it('falls back to bergamot when Chrome Translator fails and remembers the failure', async () => {
    const chrome = fakeChrome({
      async translate() {
        throw new Error('Chrome Translator model download timed out');
      },
    });
    const bergamot = fakeBergamot();
    const engine = new LocalEngine(chrome, bergamot);
    const first = await engine.translate('hello', 'en', 'zh-CN');
    expect(first.text).toBe('bergamot:hello');
    const second = await engine.translate('again', 'en', 'zh-CN');
    expect(second.text).toBe('bergamot:again');
    expect(chrome.calls).toBe(0); // fakeChrome.translate override does not count
    expect(bergamot.calls).toBe(2);
  });

  it('propagates download consent requirement from bergamot', async () => {
    const chrome = fakeChrome({
      async translate() {
        throw new Error('unsupported');
      },
    });
    const bergamot = fakeBergamot({
      async translate() {
        throw new ModelDownloadConsentRequiredError('en-zh', 'en', 'zh', 123, 4);
      },
    });
    const engine = new LocalEngine(chrome, bergamot);
    await expect(engine.translate('hello', 'en', 'zh-CN')).rejects.toBeInstanceOf(
      ModelDownloadConsentRequiredError,
    );
  });

  it('wraps both failures with a clear message', async () => {
    const chrome = fakeChrome({
      async translate() {
        throw new Error('chrome nope');
      },
    });
    const bergamot = fakeBergamot({
      async translate() {
        throw new Error('bergamot nope');
      },
    });
    const engine = new LocalEngine(chrome, bergamot);
    await expect(engine.translate('hello', 'en', 'zh-CN')).rejects.toThrow(
      /Local translation unavailable: chrome nope; bergamot nope/,
    );
  });

  it('detects language with franc when Chrome detector returns null', async () => {
    const engine = new LocalEngine(fakeChrome(), fakeBergamot());
    expect(await engine.detectLanguage('Hello world, this is English text.')).toBe('en');
    expect(await engine.detectLanguage('你好，世界！这是中文。')).toBe('zh');
  });

  it('returns the input unchanged for same-language pairs', async () => {
    const chrome = fakeChrome();
    const bergamot = fakeBergamot();
    const engine = new LocalEngine(chrome, bergamot);
    const result = await engine.translate('hello', 'en', 'en-US');
    expect(result.text).toBe('hello');
    expect(chrome.calls).toBe(0);
    expect(bergamot.calls).toBe(0);
  });
});
