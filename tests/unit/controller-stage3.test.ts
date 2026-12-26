import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { startContentController } from '../../src/content/controller';
import type { TranslateEngine } from '../../src/engines/types';
import { DEFAULT_SETTINGS, type Settings } from '../../src/settings/schema';

function loadFixtureIntoBody(name: string): void {
  const html = readFileSync(join(process.cwd(), 'tests', 'fixtures', name), 'utf8');
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  document.body.innerHTML = parsed.body.innerHTML;
}

function fakeEngine(delayMs = 0): TranslateEngine & { calls: Array<[string, string, string]> } {
  const calls: Array<[string, string, string]> = [];
  return {
    id: 'local',
    name: 'fake',
    calls,
    async isAvailable() {
      return true;
    },
    async supportedPairs() {
      return [];
    },
    async translate(text, source, target) {
      calls.push([text, source, target]);
      if (delayMs) await new Promise((resolve) => setTimeout(resolve, delayMs));
      return { text: `译:${text}`, detectedSource: source, provider: 'local' };
    },
    async detectLanguage() {
      return 'en';
    },
  };
}

function settings(patch: Partial<Settings> = {}): Settings {
  return {
    ...DEFAULT_SETTINGS,
    uiLanguage: 'zh-CN',
    targetLanguage: 'zh-CN',
    presentationMode: 'replace',
    forcePluginTranslation: true,
    ...patch,
  };
}

function ourButton(): HTMLButtonElement {
  const host = document.querySelector('[data-mt-host="button"]') as Element;
  return host.shadowRoot?.querySelector('button') as HTMLButtonElement;
}

function translationBlock(): Element | null {
  return document.querySelector('[data-mt-host="translation"]');
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('placeholder fallback (stage 3)', () => {
  it('translates plain-text parts separately when the engine mangles tokens', async () => {
    document.body.innerHTML = `
      <article data-id="9001">
        <header><a href="/@alice">Alice</a>
          <a href="/@alice/9001"><time datetime="2026-12-20T10:00:00Z">1h</time></a>
        </header>
        <div lang="en"><p>Hello <a href="/@bob">@bob</a> world</p></div>
        <footer><button aria-label="Reply">↩</button><button aria-label="Boost">⇄</button></footer>
      </article>`;
    const calls: Array<{ text: string; html?: boolean }> = [];
    const engine: TranslateEngine = {
      id: 'local',
      name: 'fake',
      async isAvailable() {
        return true;
      },
      async supportedPairs() {
        return [];
      },
      async translate(text, _source, _target, options) {
        calls.push({ text, html: options?.html });
        // First call (HTML mode) drops the placeholder tag; part calls
        // return plain translations.
        if (options?.html) return { text: '你好 ⦦0⟧ 世界', provider: 'local' };
        return { text: `译:${text.trim()}`, provider: 'local' };
      },
      async detectLanguage() {
        return 'en';
      },
    };
    const controller = startContentController({
      document,
      settings: settings({ presentationMode: 'bilingual' }),
      engine,
    });
    ourButton().click();
    await vi.waitFor(() => expect(translationBlock()).not.toBeNull());
    const block = translationBlock() as Element;
    await vi.waitFor(() =>
      expect(block.shadowRoot?.querySelector('.body')?.textContent).toContain('译:Hello'),
    );
    const body = block.shadowRoot?.querySelector('.body') as Element;
    expect(body.textContent).toContain('译:Hello');
    expect(body.textContent).toContain('译:world');
    expect(body.textContent).not.toContain('⦦');
    expect(body.innerHTML).toContain('<a href="/@bob">@bob</a>');
    expect(calls[0]).toEqual({ text: expect.stringContaining('<x id="0"></x>'), html: true });
    expect(calls.slice(1).every((call) => call.html === undefined)).toBe(true);
    controller.destroy();
  });
});

describe('bilingual mode (stage 3)', () => {
  beforeEach(() => loadFixtureIntoBody('mastodon-v5.html'));

  it('keeps original, shows block below with decoration and source dropdown', async () => {
    const engine = fakeEngine();
    const controller = startContentController({
      document,
      settings: settings({ presentationMode: 'bilingual', decorationStyle: 'background' }),
      engine,
    });
    ourButton().click();
    await vi.waitFor(() => expect(translationBlock()).not.toBeNull());
    const block = translationBlock() as Element;
    expect(block.getAttribute('data-mt-decoration')).toBe('background');
    expect(block.shadowRoot?.textContent).toContain('译:Hello world');
    expect(block.shadowRoot?.textContent).toContain('由本地模型翻译自');
    // Original untouched.
    expect(document.querySelector('[lang="en"]')?.textContent).toContain('Hello world');
    expect(ourButton().textContent).toBe('隐藏译文');

    // Toggle hides/shows without new engine calls.
    const calls = engine.calls.length;
    ourButton().click();
    expect((block as HTMLElement).hidden).toBe(true);
    expect(ourButton().textContent).toBe('显示译文');
    ourButton().click();
    expect((block as HTMLElement).hidden).toBe(false);
    expect(engine.calls).toHaveLength(calls);
    controller.destroy();
  });

  it('changing source language in dropdown re-translates from that source', async () => {
    const engine = fakeEngine();
    const controller = startContentController({
      document,
      settings: settings({ presentationMode: 'bilingual', decorationStyle: 'none' }),
      engine,
    });
    ourButton().click();
    await vi.waitFor(() => expect(translationBlock()).not.toBeNull());
    expect((translationBlock() as Element).getAttribute('data-mt-decoration')).toBe('none');
    const callsBefore = engine.calls.length;

    const select = translationBlock()?.shadowRoot?.querySelector(
      'select[data-mt-source-select]',
    ) as HTMLSelectElement;
    expect(select.value).toBe('en');
    select.value = 'de';
    select.dispatchEvent(new Event('change'));
    await vi.waitFor(() => expect(engine.calls.length).toBeGreaterThan(callsBefore));
    expect(engine.calls.at(-1)?.[1]).toBe('de');
    controller.destroy();
  });
});

describe('button positions (stage 3)', () => {
  beforeEach(() => loadFixtureIntoBody('mastodon-v5.html'));

  it('below: button sits right after the body text', () => {
    const controller = startContentController({
      document,
      settings: settings({ buttonPosition: 'below' }),
      engine: fakeEngine(),
    });
    const host = document.querySelector('[data-mt-host="button"]') as HTMLElement;
    const content = document.querySelector('[lang="en"]') as Element;
    expect(host.getAttribute('data-mt-variant')).toBeNull();
    expect(content.nextElementSibling).toBe(host);
    controller.destroy();
  });

  it('above: button sits right before the body text', () => {
    const controller = startContentController({
      document,
      settings: settings({ buttonPosition: 'above' }),
      engine: fakeEngine(),
    });
    const host = document.querySelector('[data-mt-host="button"]') as HTMLElement;
    const content = document.querySelector('[lang="en"]') as Element;
    expect(host.nextElementSibling).toBe(content);
    controller.destroy();
  });

  it('above button survives replace-mode translate and restore', async () => {
    const controller = startContentController({
      document,
      settings: settings({ buttonPosition: 'above', presentationMode: 'replace' }),
      engine: fakeEngine(),
    });
    const host = document.querySelector('[data-mt-host="button"]') as HTMLElement;
    const content = document.querySelector('[lang="en"]') as Element;
    const button = host.shadowRoot?.querySelector('button') as HTMLButtonElement;
    button.click();
    await vi.waitFor(() => expect(button.getAttribute('aria-label')).toBe('显示原文'));
    expect(host.nextElementSibling).toBe(content);
    expect(content.textContent).toContain('译:');
    button.click();
    await vi.waitFor(() => expect(button.getAttribute('aria-label')).toBe('翻译'));
    expect(host.nextElementSibling).toBe(content);
    expect(content.textContent).toContain('Hello world');
    controller.destroy();
  });
});

describe('CW / poll / alt + placeholder protection (stage 3)', () => {
  beforeEach(() => loadFixtureIntoBody('mastodon-stage3.html'));

  it('translates CW, poll and alt; mention/hashtag/URL/emoji survive', async () => {
    const engine = fakeEngine();
    const controller = startContentController({ document, settings: settings(), engine });
    ourButton().click();
    await vi.waitFor(() => expect(ourButton().textContent).toBe('显示原文'));

    const content = document.querySelector('[lang="en"]') as Element;
    expect(content.querySelector('a[href="/@bob"]')?.textContent).toBe('@bob');
    expect(content.querySelector('a[href="/tags/food"]')?.textContent).toBe('#food');
    expect(content.querySelector('a[href="https://example.com/menu"]')).not.toBeNull();
    expect(content.querySelector('img[alt=":blobcat:"]')).not.toBeNull();
    // Engine never saw the protected strings.
    const sent = engine.calls.map(([text]) => text).join(' ');
    expect(sent).not.toContain('@bob');
    expect(sent).not.toContain('#food');

    expect(document.body.textContent).toContain('译:Food photo inside'); // CW
    const labels = [...document.querySelectorAll('label')];
    expect(labels[0]?.textContent).toContain('译:Pizza');
    expect(labels[0]?.querySelector('input[type="radio"]')).not.toBeNull(); // input kept
    const media = document.querySelector('figure img') as Element;
    expect(media.getAttribute('alt')).toContain('译:A bowl of ramen');

    // Toggle back restores everything.
    ourButton().click();
    expect(document.body.textContent).toContain('Food photo inside');
    expect(labels[0]?.textContent).toContain('Pizza');
    expect(labels[0]?.textContent).not.toContain('译:');
    expect(media.getAttribute('alt')).toBe('A bowl of ramen on a wooden table');
    controller.destroy();
  });

  it('switches off: CW/poll/alt untouched', async () => {
    const controller = startContentController({
      document,
      settings: settings({ translateCw: false, translatePoll: false, translateAlt: false }),
      engine: fakeEngine(),
    });
    ourButton().click();
    await vi.waitFor(() => expect(ourButton().textContent).toBe('显示原文'));
    expect(document.body.textContent).not.toContain('译:Food photo');
    expect(document.querySelector('label')?.textContent).not.toContain('译:');
    expect(document.querySelector('figure img')?.getAttribute('alt')).toBe(
      'A bowl of ramen on a wooden table',
    );
    controller.destroy();
  });
});

describe('auto-translate (stage 6)', () => {
  function fakeIo() {
    let callback: IntersectionObserverCallback | null = null;
    const observed = new Set<Element>();
    const factory = (cb: IntersectionObserverCallback): IntersectionObserver => {
      callback = cb;
      return {
        observe: (el: Element) => observed.add(el),
        unobserve: (el: Element) => observed.delete(el),
        disconnect: () => observed.clear(),
      } as unknown as IntersectionObserver;
    };
    const intersectAll = (): void => {
      const entries = [...observed].map(
        (target) => ({ target, isIntersecting: true }) as IntersectionObserverEntry,
      );
      callback?.(entries, {} as IntersectionObserver);
    };
    return { factory, observed, intersectAll };
  }

  it('only translates posts that enter the viewport', async () => {
    loadFixtureIntoBody('mastodon-v5.html');
    const io = fakeIo();
    const engine = fakeEngine();
    const controller = startContentController({
      document,
      settings: settings({ autoTranslate: true }),
      engine,
      intersectionObserverFactory: io.factory,
    });
    expect(io.observed.size).toBe(2); // en + ja posts; zh-CN skipped
    expect(engine.calls).toHaveLength(0); // nothing visible yet
    io.intersectAll();
    await vi.waitFor(() =>
      expect(document.querySelector('[lang="en"]')?.textContent).toContain('译:Hello world'),
    );
    expect(document.querySelector('[lang="ja"]')?.textContent).toContain('译:');
    controller.destroy();
  });

  it('short-only option skips long posts', async () => {
    document.body.innerHTML = `
      <article>
        <header><a href="/@a">A</a>
          <a href="/@a/112233445566778830"><time datetime="2026-12-20T10:00:00Z">1h</time></a>
        </header>
        <div lang="en"><p>${'long '.repeat(40)}</p></div>
        <footer><button aria-label="Reply">↩</button><button aria-label="Boost">⇄</button></footer>
      </article>
      <article>
        <header><a href="/@b">B</a>
          <a href="/@b/112233445566778831"><time datetime="2026-12-20T10:00:00Z">1h</time></a>
        </header>
        <div lang="en"><p>short one</p></div>
        <footer><button aria-label="Reply">↩</button><button aria-label="Boost">⇄</button></footer>
      </article>`;
    const io = fakeIo();
    const engine = fakeEngine();
    const controller = startContentController({
      document,
      settings: settings({ autoTranslate: true, autoTranslateShortOnly: true }),
      engine,
      intersectionObserverFactory: io.factory,
    });
    io.intersectAll();
    await vi.waitFor(() => expect(document.body.textContent).toContain('译:short one'));
    expect(engine.calls).toHaveLength(1);
    controller.destroy();
  });

  it('respects concurrency limit across visible posts', async () => {
    const posts = Array.from(
      { length: 4 },
      (_, i) => `
      <article>
        <header><a href="/@u${i}">U${i}</a>
          <a href="/@u${i}/11223344556677884${i}"><time datetime="2026-12-20T10:00:00Z">1h</time></a>
        </header>
        <div lang="en"><p>post number ${i}</p></div>
        <footer><button aria-label="Reply">↩</button><button aria-label="Boost">⇄</button></footer>
      </article>`,
    ).join('');
    document.body.innerHTML = posts;
    const io = fakeIo();
    let active = 0;
    let maxActive = 0;
    const engine = fakeEngine();
    const baseTranslate = engine.translate.bind(engine);
    engine.translate = async (text, source, target, opts) => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      await new Promise((resolve) => setTimeout(resolve, 15));
      const result = await baseTranslate(text, source, target, opts);
      active -= 1;
      return result;
    };
    const controller = startContentController({
      document,
      settings: settings({ autoTranslate: true, autoTranslateConcurrency: 2 }),
      engine,
      intersectionObserverFactory: io.factory,
    });
    io.intersectAll();
    await vi.waitFor(() => expect(engine.calls).toHaveLength(4));
    expect(maxActive).toBeLessThanOrEqual(2);
    controller.destroy();
  });
});
