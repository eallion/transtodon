/**
 * AI engine (PLAN §1.1, stage 5): OpenAI-compatible
 * POST /v1/chat/completions with a fixed translation system prompt.
 * Streaming (SSE) is used when the caller passes onStreamChunk.
 *
 * Config (incl. API key) lives in storage.local only; the key is never
 * logged and never embedded in error messages.
 */
import { primarySubtag, sameLanguage } from '../utils/language';
import type { AiConfig } from '../settings/schema';
import {
  EngineNotConfiguredError,
  defaultFetch,
  resolveConfig,
  throwIfHttpError,
  type FetchLike,
  type TestConnectionResult,
  type TranslateEngine,
  type TranslateOptions,
  type TranslateResult,
} from './types';

export interface AiEngineDeps {
  fetch?: FetchLike;
}

export function aiSystemPrompt(source: string, target: string): string {
  const from =
    source === 'auto'
      ? 'Detect the source language and translate the user text'
      : `Translate the user text from ${source}`;
  return [
    `${from} into ${target}.`,
    'Output only the translation, with no explanations, quotes, or notes.',
    'Preserve @mentions, #hashtags, URLs, emoji, line breaks, and any ' +
      'placeholder tokens or tags such as ⟦0⟧ or <x id="0"></x> exactly as they appear in the original.',
  ].join(' ');
}

/** Accept a base URL with or without the /v1 or full endpoint suffix. */
export function aiEndpoint(baseUrl: string): string {
  const base = baseUrl.trim().replace(/\/+$/, '');
  if (base.endsWith('/chat/completions')) return base;
  if (base.endsWith('/v1')) return `${base}/chat/completions`;
  return `${base}/v1/chat/completions`;
}

interface ChatChunk {
  choices?: Array<{ delta?: { content?: unknown }; message?: { content?: unknown } }>;
}

export class AiEngine implements TranslateEngine {
  id = 'ai' as const;
  name = 'AI API';

  private readonly fetchFn: FetchLike;

  constructor(
    private readonly config: AiConfig | (() => AiConfig),
    deps: AiEngineDeps = {},
  ) {
    this.fetchFn = deps.fetch ?? defaultFetch;
  }

  private cfg(): AiConfig {
    return resolveConfig(this.config);
  }

  async isAvailable(): Promise<boolean> {
    const cfg = this.cfg();
    return cfg.baseUrl.trim() !== '' && cfg.model.trim() !== '';
  }

  /** Chat models accept arbitrary pairs; the model decides. */
  async supportedPairs(): Promise<Array<{ source: string; target: string }>> {
    return [];
  }

  async translate(
    text: string,
    source: string,
    target: string,
    options?: TranslateOptions,
  ): Promise<TranslateResult> {
    const cfg = this.cfg();
    if (!cfg.baseUrl.trim()) throw new EngineNotConfiguredError('AI API', 'base URL');
    if (!cfg.model.trim()) throw new EngineNotConfiguredError('AI API', 'model name');
    if (source !== 'auto' && sameLanguage(source, target)) {
      return { text, detectedSource: primarySubtag(source), provider: cfg.model };
    }

    const streaming = typeof options?.onStreamChunk === 'function';
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    if (cfg.apiKey) headers.authorization = `Bearer ${cfg.apiKey}`;
    const response = await this.fetchFn(aiEndpoint(cfg.baseUrl), {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: cfg.model,
        stream: streaming,
        temperature: 0,
        messages: [
          { role: 'system', content: aiSystemPrompt(source, target) },
          { role: 'user', content: text },
        ],
      }),
      signal: options?.signal,
      credentials: 'omit',
    });
    await throwIfHttpError('AI API', response);

    const translated = streaming
      ? await this.readStream(response, options.onStreamChunk)
      : await this.readJson(response);
    if (translated.trim() === '') throw new Error('AI API returned an empty translation');
    return {
      text: translated.trim(),
      detectedSource: source === 'auto' ? undefined : primarySubtag(source),
      provider: cfg.model,
    };
  }

  private async readJson(response: Response): Promise<string> {
    const json = (await response.json()) as ChatChunk;
    const content = json.choices?.[0]?.message?.content;
    if (typeof content !== 'string') {
      throw new Error('AI API response missing choices[0].message.content');
    }
    return content;
  }

  /** Parse an SSE stream, reporting the accumulated text per delta. */
  private async readStream(
    response: Response,
    onChunk: ((partial: string) => void) | undefined,
  ): Promise<string> {
    if (!response.body) return this.readJson(response);
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let accumulated = '';

    const handleLine = (line: string) => {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) return;
      const data = trimmed.slice('data:'.length).trim();
      if (data === '' || data === '[DONE]') return;
      let parsed: ChatChunk;
      try {
        parsed = JSON.parse(data) as ChatChunk;
      } catch {
        return; // ignore keep-alive / malformed lines
      }
      const delta = parsed.choices?.[0]?.delta?.content;
      if (typeof delta === 'string' && delta !== '') {
        accumulated += delta;
        onChunk?.(accumulated);
      }
    };

    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let newline = buffer.indexOf('\n');
      while (newline >= 0) {
        handleLine(buffer.slice(0, newline));
        buffer = buffer.slice(newline + 1);
        newline = buffer.indexOf('\n');
      }
    }
    buffer += decoder.decode();
    if (buffer.trim() !== '') handleLine(buffer);
    return accumulated;
  }

  async testConnection(targetLanguage = 'zh-CN'): Promise<TestConnectionResult> {
    const toEnglish = primarySubtag(targetLanguage) === 'en';
    const result = await this.translate(
      toEnglish ? '你好，世界' : 'Hello, world',
      toEnglish ? 'zh-CN' : 'en',
      targetLanguage,
    );
    return { ok: true, sample: result.text, provider: result.provider };
  }
}
