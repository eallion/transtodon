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

function fakeEngine(): TranslateEngine & { calls: Array<[string, string, string]> } {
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

function ourButtons(): HTMLButtonElement[] {
  return [...document.querySelectorAll('[data-mt-host="button"]')].map(
    (host) => host.shadowRoot?.querySelector('button') as HTMLButtonElement,
  );
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('content controller on mastodon v5 fixture', () => {
  beforeEach(() => loadFixtureIntoBody('mastodon-v5.html'));
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('uses the instance translation by default when an official button is present', () => {
    const controller = startContentController({
      document,
      settings: settings({ forcePluginTranslation: false }),
      engine: fakeEngine(),
    });
    expect(ourButtons()).toHaveLength(0);
    const official = [...document.querySelectorAll('button')].find(
      (b) => b.textContent === 'Translate',
    ) as HTMLElement;
    expect(official.style.display).toBe('');
    expect(official.hasAttribute('data-mt-hidden-official')).toBe(false);

    // Turning on force-plugin injects our buttons; turning it off removes them.
    controller.updateSettings(settings({ forcePluginTranslation: true }));
    expect(ourButtons()).toHaveLength(2);
    controller.updateSettings(settings({ forcePluginTranslation: false }));
    expect(ourButtons()).toHaveLength(0);
    expect(official.style.display).toBe('');
    controller.destroy();
  });

  it('force plugin: leaves the official button untouched, skips same-language post, inserts for others', () => {
    const controller = startContentController({
      document,
      settings: settings(),
      engine: fakeEngine(),
    });
    // en post + ja post get our button; zh-CN post skipped.
    expect(ourButtons()).toHaveLength(2);
    const official = [...document.querySelectorAll('button')].find(
      (b) => b.textContent === 'Translate',
    ) as HTMLElement;
    expect(official.style.display).toBe('');
    expect(official.hasAttribute('data-mt-hidden-official')).toBe(false);
    controller.destroy();
    expect(ourButtons()).toHaveLength(0);
    expect(official.style.display).toBe('');
  });

  it('skips plugin buttons when the instance API reports built-in translation', () => {
    loadFixtureIntoBody('mastodon-v4-real.html');
    const controller = startContentController({
      document,
      settings: settings({ forcePluginTranslation: false }),
      engine: fakeEngine(),
    });
    expect(ourButtons()).toHaveLength(1);

    controller.updateInstanceTranslation(true);
    expect(ourButtons()).toHaveLength(0);

    controller.updateSettings(settings({ forcePluginTranslation: true }));
    expect(ourButtons()).toHaveLength(1);
    controller.destroy();
  });

  it('does not let a false API result override a detected official button', () => {
    const controller = startContentController({
      document,
      settings: settings({ forcePluginTranslation: false }),
      engine: fakeEngine(),
    });
    expect(ourButtons()).toHaveLength(0);
    controller.updateInstanceTranslation(false);
    expect(ourButtons()).toHaveLength(0);
    controller.destroy();
  });

  it('force-show mode shows buttons for same-language posts and reports already translated', async () => {
    const engine = fakeEngine();
    const controller = startContentController({
      document,
      settings: settings({ buttonVisibility: 'always' }),
      engine,
    });
    expect(ourButtons()).toHaveLength(3);
    const hosts = [...document.querySelectorAll('[data-mt-host="button"]')] as HTMLElement[];
    expect(hosts[2]?.hasAttribute('data-mt-short')).toBe(false);
    const zhButton = ourButtons()[1] as HTMLButtonElement;
    zhButton.click();
    await vi.waitFor(() => {
      const host = document.querySelectorAll('[data-mt-host="button"]')[1] as Element;
      expect(host.shadowRoot?.textContent).toContain('内容已是目标语言');
    });
    expect(zhButton.textContent).toBe('翻译');
    expect(engine.calls).toHaveLength(0);
    controller.destroy();
  });

  it('replace mode: click translates per paragraph, attribution, toggle back', async () => {
    const engine = fakeEngine();
    const controller = startContentController({ document, settings: settings(), engine });
    const button = ourButtons()[0] as HTMLButtonElement;
    expect(button.textContent).toBe('翻译');

    button.click();
    await vi.waitFor(() => expect(button.textContent).toBe('显示原文'));

    const content = document.querySelector('[lang="en"]') as Element;
    expect(content.textContent).toContain('译:Hello world, this is a test post.');
    expect(content.textContent).toContain('译:Second paragraph here.');
    expect(engine.calls).toHaveLength(2); // one per paragraph
    const host = document.querySelector('[data-mt-host="button"]') as Element;
    expect(host.shadowRoot?.textContent).toContain('由本地模型翻译自');

    button.click();
    await tick();
    expect(button.textContent).toBe('翻译');
    expect(content.textContent).toContain('Hello world, this is a test post.');

    // Re-translate uses cached result, no new engine calls.
    button.click();
    await tick();
    expect(button.textContent).toBe('显示原文');
    expect(engine.calls).toHaveLength(2);
    controller.destroy();
  });

  it('does not duplicate buttons on rescan / mutation', async () => {
    const controller = startContentController({
      document,
      settings: settings(),
      engine: fakeEngine(),
    });
    controller.scan();
    controller.scan();
    document.body.appendChild(document.createElement('div'));
    await new Promise((resolve) => setTimeout(resolve, 250));
    expect(ourButtons()).toHaveLength(2);
    controller.destroy();
  });

  it('restores translated state by post id after virtual-list recycling', async () => {
    const engine = fakeEngine();
    const controller = startContentController({ document, settings: settings(), engine });
    const button = ourButtons()[0] as HTMLButtonElement;
    button.click();
    await vi.waitFor(() => expect(button.textContent).toBe('显示原文'));
    const callsAfterTranslate = engine.calls.length;

    // Simulate virtual list: remove the article, re-insert a fresh copy
    // with the same post id and original text.
    const main = document.querySelector('main') as Element;
    const original = main.querySelector('article') as Element;
    const fresh = original.cloneNode(true) as Element;
    fresh.querySelector('[data-mt-host="button"]')?.remove();
    const freshContent = fresh.querySelector('[lang="en"]') as Element;
    freshContent.innerHTML =
      '<p>Hello world, this is a test post.</p><p>Second paragraph here.</p>';
    original.remove();
    main.prepend(fresh);
    controller.scan();

    const restored = ourButtons()[0] as HTMLButtonElement;
    expect(restored.textContent).toBe('显示原文');
    expect(freshContent.textContent).toContain('译:Hello world');
    expect(engine.calls).toHaveLength(callsAfterTranslate); // no re-translation
    controller.destroy();
  });

  it('follows Mastodon language rules: declared zh hides for zh target, but translates from detected English for other targets', async () => {
    const content = document.querySelector('[lang="en"]') as Element;
    content.setAttribute('lang', 'zh-CN');
    content.innerHTML =
      '<p>This is an English post with a few Chinese words 你好 and more English text.</p>';
    const zhController = startContentController({
      document,
      settings: settings({ targetLanguage: 'zh-CN' }),
      engine: fakeEngine(),
    });
    // Declared language matches the viewer language: no button (official rule).
    expect(ourButtons()).toHaveLength(1); // only the ja post
    zhController.destroy();

    const engine = fakeEngine();
    const jaController = startContentController({
      document,
      settings: settings({ targetLanguage: 'ja' }),
      engine,
    });
    const buttons = ourButtons();
    expect(buttons).toHaveLength(2); // mistagged English post + ja post
    buttons[0]?.click();
    await vi.waitFor(() => expect(buttons[0]?.textContent).toBe('显示原文'));
    // Source language comes from actual content detection, not the wrong tag.
    expect(engine.calls[0]?.[1]).toBe('en');
    expect(engine.calls[0]?.[2]).toBe('ja');
    expect(content.textContent).toContain('译:');
    jaController.destroy();
  });

  it('marks short posts for hover reveal and applies the adapter button style', () => {
    const controller = startContentController({
      document,
      settings: settings(),
      engine: fakeEngine(),
    });
    const hosts = [...document.querySelectorAll('[data-mt-host="button"]')] as HTMLElement[];
    expect(hosts).toHaveLength(2);
    expect(hosts[0]?.getAttribute('data-mt-style')).toBe('mastodon');
    expect(hosts[0]?.hasAttribute('data-mt-short')).toBe(false);
    expect(hosts[1]?.hasAttribute('data-mt-short')).toBe(true);
    expect(hosts[1]?.hasAttribute('data-mt-revealed')).toBe(false);

    const shortArticle = hosts[1]?.closest('article') as Element;
    shortArticle.dispatchEvent(new MouseEvent('mouseenter'));
    expect(hosts[1]?.getAttribute('data-mt-revealed')).toBe('true');
    shortArticle.dispatchEvent(new MouseEvent('mouseleave'));
    expect(hosts[1]?.hasAttribute('data-mt-revealed')).toBe(false);
    controller.destroy();
  });

  it('known languages get no button', () => {
    const controller = startContentController({
      document,
      settings: settings({ knownLanguages: ['ja'] }),
      engine: fakeEngine(),
    });
    expect(ourButtons()).toHaveLength(1); // only en
    controller.destroy();
  });

  it('below position inserts after content when no official button', () => {
    loadFixtureIntoBody('mastodon-v4.html');
    const controller = startContentController({
      document,
      settings: settings({ buttonPosition: 'below' }),
      engine: fakeEngine(),
    });
    const hosts = [...document.querySelectorAll('[data-mt-host="button"]')];
    expect(hosts).toHaveLength(2);
    // Second post (de, no official button): host directly after content.
    const deContent = document.querySelector('[lang="de"]') as Element;
    expect(deContent.nextElementSibling?.getAttribute('data-mt-host')).toBe('button');
    controller.destroy();
  });

  it('rebinds a recycled element when its post id changes', async () => {
    const engine = fakeEngine();
    const controller = startContentController({ document, settings: settings(), engine });
    const article = document.querySelector('article') as Element;
    const button = ourButtons()[0] as HTMLButtonElement;
    button.click();
    await vi.waitFor(() => expect(button.textContent).toBe('显示原文'));

    // Virtual list reuses the same <article> element for another post.
    article.setAttribute('data-id', '999999999999999999');
    const timeLink = article.querySelector('a[href*="/@alice/"]') as Element;
    timeLink.setAttribute('href', '/@dave/999999999999999999');
    const content = article.querySelector('[lang="en"]') as Element;
    content.innerHTML = '<p>A different post entirely.</p>';
    controller.scan();

    const hosts = [...article.querySelectorAll('[data-mt-host="button"]')];
    expect(hosts).toHaveLength(1);
    const rebound = hosts[0]?.shadowRoot?.querySelector('button') as HTMLButtonElement;
    expect(rebound.textContent).toBe('翻译');
    expect(content.textContent).toBe('A different post entirely.');
    controller.destroy();
  });

  it('clears translated state when the target language changes', async () => {
    const engine = fakeEngine();
    const controller = startContentController({ document, settings: settings(), engine });
    const button = ourButtons()[0] as HTMLButtonElement;
    button.click();
    await vi.waitFor(() => expect(button.textContent).toBe('显示原文'));
    expect(engine.calls[0]?.[2]).toBe('zh-CN');

    controller.updateSettings(settings({ targetLanguage: 'ja' }));
    const content = document.querySelector('[lang="en"]') as Element;
    expect(content.textContent).toContain('Hello world, this is a test post.');
    expect(content.textContent).not.toContain('译:');

    const nextButton = ourButtons()[0] as HTMLButtonElement;
    expect(nextButton.textContent).toBe('翻译');
    nextButton.click();
    await vi.waitFor(() => expect(nextButton.textContent).toBe('显示原文'));
    expect(engine.calls.some(([, , target]) => target === 'ja')).toBe(true);
    expect(content.textContent).toContain('译:Hello world, this is a test post.');
    controller.destroy();
  });

  it('still shows a button when language detection returns null', async () => {
    const content = document.querySelector('[lang="en"]') as Element;
    content.removeAttribute('lang');
    let detectCalls = 0;
    const engine = fakeEngine();
    engine.detectLanguage = async () => {
      detectCalls += 1;
      return null;
    };
    const controller = startContentController({ document, settings: settings(), engine });
    await vi.waitFor(() => expect(ourButtons()).toHaveLength(2));
    expect(detectCalls).toBe(1);
    controller.destroy();
  });

  it('drops an in-flight translation when settings change', async () => {
    const calls: string[] = [];
    const pending: Array<
      (value: { text: string; detectedSource: string; provider: string }) => void
    > = [];
    const engine = fakeEngine();
    engine.translate = (text, source, target) => {
      calls.push(target);
      return new Promise((resolve) => {
        pending.push(resolve);
      });
    };
    const controller = startContentController({ document, settings: settings(), engine });
    const button = ourButtons()[0] as HTMLButtonElement;
    button.click();
    await tick();
    expect(calls).toEqual(['zh-CN']);

    controller.updateSettings(settings({ targetLanguage: 'ja' }));
    pending[0]?.({ text: '旧译文', detectedSource: 'en', provider: 'local' });
    await tick();
    const content = document.querySelector('[lang="en"]') as Element;
    expect(content.textContent).toContain('Hello world, this is a test post.');
    expect(content.textContent).not.toContain('旧译文');

    const nextButton = ourButtons()[0] as HTMLButtonElement;
    nextButton.click();
    await vi.waitFor(() => expect(calls).toContain('ja'));
    controller.destroy();
  });

  it('shows error status when translation fails', async () => {
    const engine = fakeEngine();
    engine.translate = async () => {
      throw new Error('model unavailable');
    };
    const controller = startContentController({ document, settings: settings(), engine });
    const button = ourButtons()[0] as HTMLButtonElement;
    button.click();
    await vi.waitFor(() => {
      const host = document.querySelector('[data-mt-host="button"]') as Element;
      expect(host.shadowRoot?.textContent).toContain('翻译失败');
    });
    expect(button.textContent).toBe('翻译');
    controller.destroy();
  });
});
