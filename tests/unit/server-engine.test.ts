import { ServerEngine, libreLanguageCode } from '../../src/engines/server';
import { EngineHttpError, EngineNotConfiguredError, type FetchLike } from '../../src/engines/types';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('libreLanguageCode', () => {
  it('maps Chinese variants and Portuguese to LibreTranslate ISO codes', () => {
    expect(libreLanguageCode('zh-CN')).toBe('zh-Hans');
    expect(libreLanguageCode('zh-Hans')).toBe('zh-Hans');
    expect(libreLanguageCode('zh-TW')).toBe('zh-Hant');
    expect(libreLanguageCode('zh-Hant')).toBe('zh-Hant');
    expect(libreLanguageCode('pt-BR')).toBe('pt-BR');
    expect(libreLanguageCode('pt-PT')).toBe('pt');
    expect(libreLanguageCode('en-US')).toBe('en');
  });
});

describe('ServerEngine (LibreTranslate)', () => {
  it('posts q/source/target/format/api_key and returns provider', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const fetchFn: FetchLike = async (url, init) => {
      calls.push({ url, init });
      return jsonResponse({
        translatedText: '你好，世界',
        detectedLanguage: { language: 'en', confidence: 98 },
      });
    };
    const engine = new ServerEngine(
      { protocol: 'libretranslate', baseUrl: 'https://translate.example.com/', apiKey: 'secret' },
      { fetch: fetchFn },
    );
    const result = await engine.translate('Hello, world', 'en', 'zh-CN');
    expect(result).toEqual({
      text: '你好，世界',
      detectedSource: 'en',
      provider: 'LibreTranslate',
    });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe('https://translate.example.com/translate');
    expect(calls[0]?.init?.method).toBe('POST');
    const body = JSON.parse(String(calls[0]?.init?.body)) as Record<string, string>;
    expect(body).toEqual({
      q: 'Hello, world',
      source: 'en',
      target: 'zh-Hans',
      format: 'text',
      api_key: 'secret',
    });
  });

  it('requests HTML format when the input carries placeholder tags', async () => {
    let seenBody: Record<string, string> = {};
    const fetchFn: FetchLike = async (_url, init) => {
      seenBody = JSON.parse(String(init?.body)) as Record<string, string>;
      return jsonResponse({ translatedText: '你好 <x id="0"></x>' });
    };
    const engine = new ServerEngine(
      { protocol: 'libretranslate', baseUrl: 'https://translate.example.com', apiKey: '' },
      { fetch: fetchFn },
    );
    const result = await engine.translate('Hello <x id="0"></x>', 'en', 'zh-CN', { html: true });
    expect(seenBody.format).toBe('html');
    expect(result.text).toBe('你好 <x id="0"></x>');
  });

  it('accepts a base URL that already ends with /translate and auto source', async () => {
    let seenUrl = '';
    let seenBody: Record<string, string> = {};
    const fetchFn: FetchLike = async (url, init) => {
      seenUrl = url;
      seenBody = JSON.parse(String(init?.body)) as Record<string, string>;
      return jsonResponse({ translatedText: 'Hello' });
    };
    const engine = new ServerEngine(
      {
        protocol: 'libretranslate',
        baseUrl: 'https://translate.example.com/translate',
        apiKey: '',
      },
      { fetch: fetchFn },
    );
    const result = await engine.translate('你好', 'auto', 'en');
    expect(seenUrl).toBe('https://translate.example.com/translate');
    expect(seenBody.source).toBe('auto');
    expect(seenBody.target).toBe('en');
    expect('api_key' in seenBody).toBe(false);
    expect(result.text).toBe('Hello');
  });

  it('returns the input unchanged for same-language pairs without fetching', async () => {
    let called = false;
    const engine = new ServerEngine(
      { protocol: 'libretranslate', baseUrl: 'https://translate.example.com', apiKey: '' },
      {
        fetch: async () => {
          called = true;
          return jsonResponse({ translatedText: 'x' });
        },
      },
    );
    const result = await engine.translate('Hello', 'en', 'en-US');
    expect(result.text).toBe('Hello');
    expect(called).toBe(false);
  });

  it('throws EngineNotConfiguredError when no server address is set', async () => {
    const engine = new ServerEngine({
      protocol: 'libretranslate',
      baseUrl: '',
      apiKey: '',
    });
    expect(await engine.isAvailable()).toBe(false);
    await expect(engine.translate('hi', 'en', 'zh-CN')).rejects.toBeInstanceOf(
      EngineNotConfiguredError,
    );
  });

  it('throws EngineHttpError without leaking the API key', async () => {
    const engine = new ServerEngine(
      {
        protocol: 'libretranslate',
        baseUrl: 'https://translate.example.com',
        apiKey: 'top-secret',
      },
      {
        fetch: async () => new Response('invalid api key top-secret', { status: 403 }),
      },
    );
    const error = await engine.translate('hi', 'en', 'zh-CN').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(EngineHttpError);
    expect((error as EngineHttpError).status).toBe(403);
    expect(String(error)).not.toContain('https://translate.example.com');
  });

  it('rejects a response without translatedText', async () => {
    const engine = new ServerEngine(
      { protocol: 'libretranslate', baseUrl: 'https://translate.example.com', apiKey: '' },
      { fetch: async () => jsonResponse({ nope: true }) },
    );
    await expect(engine.translate('hi', 'en', 'zh-CN')).rejects.toThrow(/translatedText/);
  });

  it('testConnection returns a sample translation', async () => {
    const engine = new ServerEngine(
      { protocol: 'libretranslate', baseUrl: 'https://translate.example.com', apiKey: '' },
      {
        fetch: async () => jsonResponse({ translatedText: '你好，世界' }),
      },
    );
    const result = await engine.testConnection('zh-CN');
    expect(result).toEqual({ ok: true, sample: '你好，世界', provider: 'LibreTranslate' });
  });
});
