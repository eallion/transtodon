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

function fakeEngine(): TranslateEngine {
  return {
    id: 'local',
    name: 'fake',
    async isAvailable() {
      return true;
    },
    async supportedPairs() {
      return [];
    },
    async translate(text, source) {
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

describe('content controller on new Fediverse adapters', () => {
  it('translates Lemmy post body and comment with lemmy button style', async () => {
    loadFixtureIntoBody('lemmy.html');
    const controller = startContentController({
      document,
      settings: settings(),
      engine: fakeEngine(),
    });
    await vi.waitFor(() =>
      expect(document.querySelectorAll('[data-mt-host="button"]')).toHaveLength(2),
    );
    const hosts = [...document.querySelectorAll('[data-mt-host="button"]')] as HTMLElement[];
    expect(hosts.every((h) => h.getAttribute('data-mt-style') === 'lemmy')).toBe(true);
    ourButtons()[0]?.click();
    await vi.waitFor(() => expect(ourButtons()[0]?.textContent).toBe('显示原文'));
    expect(document.querySelector('#postContent')?.textContent).toContain('译:');
    controller.destroy();
  });

  it('translates PeerTube description with peertube button style', async () => {
    loadFixtureIntoBody('peertube.html');
    const controller = startContentController({
      document,
      settings: settings(),
      engine: fakeEngine(),
    });
    await vi.waitFor(() =>
      expect(document.querySelector('[data-mt-host="button"]')).not.toBeNull(),
    );
    const host = document.querySelector('[data-mt-host="button"]') as HTMLElement;
    expect(host.getAttribute('data-mt-style')).toBe('peertube');
    ourButtons()[0]?.click();
    await vi.waitFor(() => expect(ourButtons()[0]?.textContent).toBe('显示原文'));
    expect(document.querySelector('my-video-description')?.textContent).toContain('译:');
    controller.destroy();
  });

  it('translates WriteFreely, Friendica and NodeBB posts with their styles', async () => {
    for (const [fixture, style, selector] of [
      ['writefreely.html', 'writefreely', '.e-content'],
      ['friendica.html', 'friendica', '#wall-item-content-843372588'],
      ['nodebb.html', 'nodebb', '[component="post/content"]'],
    ] as const) {
      loadFixtureIntoBody(fixture);
      const controller = startContentController({
        document,
        settings: settings(),
        engine: fakeEngine(),
      });
      await vi.waitFor(() =>
        expect(document.querySelector('[data-mt-host="button"]')).not.toBeNull(),
      );
      const host = document.querySelector('[data-mt-host="button"]') as HTMLElement;
      expect(host.getAttribute('data-mt-style')).toBe(style);
      ourButtons()[0]?.click();
      await vi.waitFor(() => expect(ourButtons()[0]?.textContent).toBe('显示原文'));
      expect(document.querySelector(selector)?.textContent).toContain('译:');
      controller.destroy();
      document.body.innerHTML = '';
    }
  });
});
