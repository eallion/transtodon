import { AiEngine, aiEndpoint, aiSystemPrompt } from '../../src/engines/ai-api';
import { EngineNotConfiguredError, type FetchLike } from '../../src/engines/types';
import { DEFAULT_LOCAL_SETTINGS, type AiConfig } from '../../src/settings/schema';

function config(patch: Partial<AiConfig>): AiConfig {
  return { ...DEFAULT_LOCAL_SETTINGS.ai, ...patch };
}

const BASE = config({
  baseUrl: 'https://api.example.com/v1',
  apiKey: 'ai-secret',
  model: 'test-model',
});

describe('AiEngine', () => {
  it('normalises endpoint URLs', () => {
    expect(aiEndpoint('https://api.example.com')).toBe(
      'https://api.example.com/v1/chat/completions',
    );
    expect(aiEndpoint('https://api.example.com/v1/')).toBe(
      'https://api.example.com/v1/chat/completions',
    );
    expect(aiEndpoint('https://api.example.com/v1/chat/completions')).toBe(
      'https://api.example.com/v1/chat/completions',
    );
  });

  it('system prompt demands translation-only output preserving mentions etc.', () => {
    const prompt = aiSystemPrompt('en', 'zh-CN');
    expect(prompt).toContain('only the translation');
    expect(prompt).toContain('@mentions');
    expect(prompt).toContain('#hashtags');
    expect(aiSystemPrompt('auto', 'zh-CN')).toContain('Detect the source language');
  });

  it('non-streaming chat completion with bearer key and model provider', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const fetchFn: FetchLike = async (url, init) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ choices: [{ message: { content: ' 你好 ' } }] }), {
        headers: { 'content-type': 'application/json' },
      });
    };
    const engine = new AiEngine(BASE, { fetch: fetchFn });
    const result = await engine.translate('hello @user #tag', 'en', 'zh-CN');
    expect(result).toEqual({ text: '你好', detectedSource: 'en', provider: 'test-model' });
    expect(calls[0]?.url).toBe('https://api.example.com/v1/chat/completions');
    const headers = calls[0]?.init?.headers as Record<string, string>;
    expect(headers.authorization).toBe('Bearer ai-secret');
    const body = JSON.parse(String(calls[0]?.init?.body)) as {
      model: string;
      stream: boolean;
      messages: Array<{ role: string; content: string }>;
    };
    expect(body.model).toBe('test-model');
    expect(body.stream).toBe(false);
    expect(body.messages[1]).toEqual({ role: 'user', content: 'hello @user #tag' });
  });

  it('streams SSE deltas as accumulated partial text', async () => {
    const sse = [
      'data: {"choices":[{"delta":{"content":"你"}}]}',
      '',
      'data: {"choices":[{"delta":{"content":"好"}}]}',
      '',
      'data: [DONE]',
      '',
    ].join('\n');
    // Split mid-line to exercise the buffering logic.
    const bytes = new TextEncoder().encode(sse);
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(bytes.slice(0, 20));
        controller.enqueue(bytes.slice(20));
        controller.close();
      },
    });
    let requestedStream = false;
    const fetchFn: FetchLike = async (_url, init) => {
      requestedStream = (JSON.parse(String(init?.body)) as { stream: boolean }).stream;
      return new Response(stream, { headers: { 'content-type': 'text/event-stream' } });
    };
    const engine = new AiEngine(BASE, { fetch: fetchFn });
    const partials: string[] = [];
    const result = await engine.translate('hello', 'en', 'zh-CN', {
      onStreamChunk: (partial) => partials.push(partial),
    });
    expect(requestedStream).toBe(true);
    expect(partials).toEqual(['你', '你好']);
    expect(result.text).toBe('你好');
  });

  it('requires base URL and model, never leaks key in errors', async () => {
    const unconfigured = new AiEngine(config({}), {
      fetch: async () => new Response('{}'),
    });
    expect(await unconfigured.isAvailable()).toBe(false);
    await expect(unconfigured.translate('hi', 'en', 'zh-CN')).rejects.toBeInstanceOf(
      EngineNotConfiguredError,
    );

    const failing = new AiEngine(BASE, {
      fetch: async () => new Response('unauthorized', { status: 401 }),
    });
    const error = await failing.translate('hi', 'en', 'zh-CN').catch((e: unknown) => e);
    expect((error as Error).message).toContain('401');
    expect((error as Error).message).not.toContain('ai-secret');
  });

  it('testConnection translates a sample', async () => {
    const engine = new AiEngine(BASE, {
      fetch: async () =>
        new Response(JSON.stringify({ choices: [{ message: { content: '你好，世界' } }] })),
    });
    expect(await engine.testConnection('zh-CN')).toEqual({
      ok: true,
      sample: '你好，世界',
      provider: 'test-model',
    });
  });
});
