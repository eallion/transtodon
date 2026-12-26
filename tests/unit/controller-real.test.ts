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
    ...patch,
  };
}

function ourButtons(): HTMLButtonElement[] {
  return [...document.querySelectorAll('[data-mt-host="button"]')].map(
    (host) => host.shadowRoot?.querySelector('button') as HTMLButtonElement,
  );
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('controller on real Mastodon v5 DOM', () => {
  beforeEach(() => loadFixtureIntoBody('mastodon-v5-real.html'));

  it('injects exactly one button for the nested-article post and skips zh target', () => {
    const controller = startContentController({
      document,
      settings: settings({ targetLanguage: 'zh-CN' }),
      engine: fakeEngine(),
    });
    // The captured post is Chinese and target is zh-CN: no button.
    expect(ourButtons()).toHaveLength(0);
    controller.destroy();
  });

  it('translates a real poll post into English: poll text replaced, inputs kept', async () => {
    const engine = fakeEngine();
    const controller = startContentController({
      document,
      settings: settings({ targetLanguage: 'en', presentationMode: 'replace' }),
      engine,
    });
    expect(ourButtons()).toHaveLength(1);
    ourButtons()[0]?.click();
    await vi.waitFor(() => expect(ourButtons()[0]?.textContent).toBe('显示原文'));

    const labels = [...document.querySelectorAll('label')];
    expect(labels).toHaveLength(4);
    expect(labels[0]?.querySelector('input[type="checkbox"]')).not.toBeNull();
    expect(labels[0]?.querySelector('[role="checkbox"]')).not.toBeNull();
    const optionText = labels[0]?.querySelector('div');
    expect(optionText?.textContent).toContain('译:');
    // Engine saw the poll option text, not the whole label markup.
    expect(engine.calls.some(([text]) => text.includes('和人绝交时，会告知对方原因'))).toBe(true);
    controller.destroy();
  });

  it('bilingual mode appends the translation block after the button', async () => {
    const controller = startContentController({
      document,
      settings: settings({ targetLanguage: 'en', presentationMode: 'bilingual' }),
      engine: fakeEngine(),
    });
    ourButtons()[0]?.click();
    await vi.waitFor(() =>
      expect(document.querySelector('[data-mt-host="translation"]')).not.toBeNull(),
    );
    const content = document.querySelector('[lang="zh"]') as Element;
    const buttonHost = document.querySelector('[data-mt-host="button"]') as Element;
    const blockHost = document.querySelector('[data-mt-host="translation"]') as Element;
    expect(content.nextElementSibling).toBe(buttonHost);
    expect(buttonHost.nextElementSibling).toBe(blockHost);
    expect(content.textContent).toContain('很久以来一直很困扰这个问题');
    controller.destroy();
  });
});

describe('controller on real Mastodon v4 DOM', () => {
  beforeEach(() => loadFixtureIntoBody('mastodon-v4-real.html'));

  it('injects below the content and translates paragraphs', async () => {
    const controller = startContentController({
      document,
      settings: settings({ targetLanguage: 'zh-CN', presentationMode: 'replace' }),
      engine: fakeEngine(),
    });
    expect(ourButtons()).toHaveLength(1);
    const content = document.querySelector('[lang="en"]') as Element;
    expect(content.nextElementSibling?.getAttribute('data-mt-host')).toBe('button');
    ourButtons()[0]?.click();
    await vi.waitFor(() => expect(ourButtons()[0]?.textContent).toBe('显示原文'));
    expect(content.textContent).toContain('译:');
    controller.destroy();
  });

  it('above position puts the button before the body text', () => {
    const controller = startContentController({
      document,
      settings: settings({ targetLanguage: 'zh-CN', buttonPosition: 'above' }),
      engine: fakeEngine(),
    });
    const host = document.querySelector('[data-mt-host="button"]') as HTMLElement;
    const content = document.querySelector('[lang="en"]') as Element;
    expect(host.nextElementSibling).toBe(content);
    controller.destroy();
  });
});
