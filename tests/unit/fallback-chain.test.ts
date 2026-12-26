import {
  AllEnginesFailedError,
  FallbackEngine,
  createEngineChain,
  moveEngine,
} from '../../src/engines/index';
import {
  ModelDownloadConsentRequiredError,
  UnsupportedPairError,
  type TranslateEngine,
} from '../../src/engines/types';
import { DEFAULT_LOCAL_SETTINGS, DEFAULT_SETTINGS, type EngineId } from '../../src/settings/schema';

function fakeEngine(
  id: EngineId,
  behaviour: 'ok' | 'fail' | 'unavailable' | 'unsupported',
): TranslateEngine & { calls: number } {
  const engine: TranslateEngine & { calls: number } = {
    id,
    name: id,
    calls: 0,
    async isAvailable() {
      return behaviour !== 'unavailable';
    },
    async supportedPairs() {
      return [{ source: 'en', target: 'zh' }];
    },
    async translate(text, source, target) {
      engine.calls += 1;
      if (behaviour === 'fail') throw new Error(`${id} exploded`);
      if (behaviour === 'unsupported') throw new UnsupportedPairError(source, target);
      return { text: `[${id}] ${text}`, detectedSource: source, provider: id };
    },
  };
  return engine;
}

describe('FallbackEngine', () => {
  it('uses the first engine that succeeds and reports its provider', async () => {
    const local = fakeEngine('local', 'unsupported');
    const server = fakeEngine('server', 'ok');
    const ai = fakeEngine('ai', 'ok');
    const chain = new FallbackEngine({ local, server, ai }, ['local', 'server', 'ai']);
    const result = await chain.translate('hello', 'xx', 'zh-CN');
    expect(result.provider).toBe('server');
    expect(local.calls).toBe(1);
    expect(ai.calls).toBe(0);
  });

  it('skips unavailable engines without calling translate', async () => {
    const local = fakeEngine('local', 'unavailable');
    const ai = fakeEngine('ai', 'ok');
    const chain = new FallbackEngine({ local, ai }, ['local', 'server', 'ai']);
    expect((await chain.translate('hi', 'en', 'zh-CN')).provider).toBe('ai');
    expect(local.calls).toBe(0);
  });

  it('respects a reordered priority and setOrder', async () => {
    const local = fakeEngine('local', 'ok');
    const ai = fakeEngine('ai', 'ok');
    const chain = new FallbackEngine({ local, ai }, ['ai', 'local', 'server']);
    expect((await chain.translate('hi', 'en', 'zh-CN')).provider).toBe('ai');
    chain.setOrder(['local', 'ai', 'server']);
    expect((await chain.translate('hi', 'en', 'zh-CN')).provider).toBe('local');
    expect(chain.id).toBe('local');
  });

  it('aggregates all failures', async () => {
    const chain = new FallbackEngine(
      {
        local: fakeEngine('local', 'fail'),
        server: fakeEngine('server', 'unavailable'),
        ai: fakeEngine('ai', 'unsupported'),
      },
      ['local', 'server', 'ai'],
    );
    const error = await chain.translate('hi', 'en', 'zh-CN').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AllEnginesFailedError);
    const attempts = (error as AllEnginesFailedError).attempts;
    expect(attempts.map((a) => a.engineId)).toEqual(['local', 'server', 'ai']);
    expect((error as Error).message).toContain('local exploded');
  });

  it('moveEngine swaps neighbours and clamps at the ends', () => {
    expect(moveEngine(['local', 'server', 'ai'], 'ai', 'up')).toEqual(['local', 'ai', 'server']);
    expect(moveEngine(['local', 'server', 'ai'], 'local', 'down')).toEqual([
      'server',
      'local',
      'ai',
    ]);
    expect(moveEngine(['local', 'server', 'ai'], 'local', 'up')).toEqual(['local', 'server', 'ai']);
    expect(moveEngine(['local', 'server', 'ai'], 'ai', 'down')).toEqual(['local', 'server', 'ai']);
  });

  it('createEngineChain wires settings order and live local config', async () => {
    let local = structuredClone(DEFAULT_LOCAL_SETTINGS);
    const chain = createEngineChain(
      { ...DEFAULT_SETTINGS, engineOrder: ['server', 'local', 'ai'] },
      () => local,
      {
        local: fakeEngine('local', 'ok'),
        server: {
          fetch: async () =>
            new Response(JSON.stringify({ translatedText: '服务器译文' }), {
              headers: { 'content-type': 'application/json' },
            }),
        },
      },
    );
    // Server not configured yet: falls back to local.
    expect((await chain.translate('hi', 'en', 'zh-CN')).provider).toBe('local');
    // Configuring the server (storage.local edit) takes effect live.
    local = {
      ...local,
      server: { ...local.server, baseUrl: 'https://translate.example.com' },
    };
    const result = await chain.translate('hi', 'en', 'zh-CN');
    expect(result).toEqual({
      text: '服务器译文',
      detectedSource: 'en',
      provider: 'LibreTranslate',
    });
  });
});

describe('FallbackEngine consent handling', () => {
  it('propagates ModelDownloadConsentRequiredError without trying later engines', async () => {
    const local: TranslateEngine = {
      id: 'local',
      name: 'local',
      async isAvailable() {
        return true;
      },
      async supportedPairs() {
        return [];
      },
      async translate() {
        throw new ModelDownloadConsentRequiredError('en-zh', 'en', 'zh', 1234, 4);
      },
    };
    const server = fakeEngine('server', 'ok');
    const chain = new FallbackEngine({ local, server }, ['local', 'server', 'ai']);
    await expect(chain.translate('hello', 'en', 'zh-CN')).rejects.toBeInstanceOf(
      ModelDownloadConsentRequiredError,
    );
    expect(server.calls).toBe(0);
  });
});
