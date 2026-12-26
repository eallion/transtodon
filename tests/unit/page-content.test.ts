import { detectAdapter } from '../../src/adapters/index';
import { startPageContentController } from '../../src/content/page-content-controller';
import type { TranslateEngine } from '../../src/engines/types';
import { DEFAULT_SETTINGS, type Settings } from '../../src/settings/schema';

function parseWithUrl(html: string, url: string): Document {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  Object.defineProperty(doc, 'URL', { value: url, configurable: true });
  return doc;
}

function setDocumentUrl(url: string): void {
  Object.defineProperty(document, 'URL', { value: url, configurable: true });
}

function loadIntoBody(html: string, url: string, bodyClass = ''): void {
  setDocumentUrl(url);
  document.body.className = bodyClass;
  document.body.innerHTML = html;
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
    ...patch,
  };
}

function ourButtons(): HTMLButtonElement[] {
  return [...document.querySelectorAll('[data-mt-host="button"]')].map(
    (host) => host.shadowRoot?.querySelector('button') as HTMLButtonElement,
  );
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

const MASTODON_PROFILE = `
  <main class="_comp_columns_area__main">
    <header class="_comp_column_header__root"><h1>Alice</h1></header>
    <div class="_comp_account_header__bioButtonsWrapper">
      <div class="_comp_account_bio__bio translate">
        <p>Hello from Alice.</p>
        <p>Second bio line.</p>
      </div>
      <dl class="_comp_account_header__fieldList"><dt>Homepage</dt><dd>example.com</dd></dl>
    </div>
  </main>
`;

const MASTODON_ABOUT = `
  <main class="_comp_columns_area__main">
    <div class="scrollable about">
      <div class="about__header">
        <h1>example.social</h1>
        <p>Decentralized social media powered by Mastodon</p>
      </div>
      <div class="about__section">
        <button class="about__section__title">About</button>
        <div class="about__section__body">
          <div class="prose">
            <p>Welcome to example.social.</p>
            <ul><li>Be kind.</li><li>No spam.</li></ul>
          </div>
        </div>
      </div>
    </div>
  </main>
`;

describe('page-content locators', () => {
  it('locates Mastodon profile bio and about page without false positives', () => {
    const profile = parseWithUrl(MASTODON_PROFILE, 'https://example.social/@alice');
    const profileAdapter = detectAdapter(profile);
    expect(profileAdapter?.buttonStyle).toBe('mastodon');
    const profileHandles = profileAdapter?.findPageContent?.(profile.body, profile) ?? [];
    expect(profileHandles).toHaveLength(1);
    expect(profileHandles[0]?.kind).toBe('profile');
    expect(profileHandles[0]?.blocks.map((el) => el.textContent?.trim())).toEqual([
      'Hello from Alice.',
      'Second bio line.',
    ]);

    const about = parseWithUrl(MASTODON_ABOUT, 'https://example.social/about');
    const aboutAdapter = detectAdapter(about);
    expect(aboutAdapter?.buttonStyle).toBe('mastodon');
    const aboutHandles = aboutAdapter?.findPageContent?.(about.body, about) ?? [];
    expect(aboutHandles).toHaveLength(1);
    expect(aboutHandles[0]?.kind).toBe('about');
    expect(aboutHandles[0]?.blocks.map((el) => el.textContent?.trim())).toEqual([
      'Decentralized social media powered by Mastodon',
      'Welcome to example.social.',
      'Be kind.',
      'No spam.',
    ]);
  });

  it('locates Misskey profile and about description', () => {
    const profile = parseWithUrl(
      '<div id="misskey_app"><div class="profile"><div class="description">Misskey bio text.</div></div></div>',
      'https://misskey.example/@syuilo',
    );
    const profileAdapter = detectAdapter(profile);
    expect(profileAdapter?.id).toBe('misskey-sharkey');
    const profileHandles = profileAdapter?.findPageContent?.(profile.body, profile) ?? [];
    expect(profileHandles[0]?.kind).toBe('profile');
    expect(profileHandles[0]?.blocks[0]?.textContent).toContain('Misskey bio text.');

    const about = parseWithUrl(
      `<div id="misskey_app"><div class="x82D5"><h1>Misskey.io</h1><div class="xc2sN"><div>Misskey.io is a distributed microblogging SNS.<br>Join us.</div></div></div></div>
       <script id="misskey_meta" type="application/json">{"description":"Misskey.io is a distributed microblogging SNS."}</script>`,
      'https://misskey.example/about',
    );
    const aboutAdapter = detectAdapter(about);
    expect(aboutAdapter?.id).toBe('misskey-sharkey');
    const aboutHandles = aboutAdapter?.findPageContent?.(about.body, about) ?? [];
    expect(aboutHandles[0]?.kind).toBe('about');
    expect(aboutHandles[0]?.blocks[0]?.textContent).toContain('Misskey.io is a distributed');
    // The locator must survive replace-mode translation changing the text.
    const target = aboutHandles[0]?.element as Element;
    target.textContent = 'Misskey.io 是一个分布式微博客服务。';
    const afterTranslate = aboutAdapter?.findPageContent?.(about.body, about) ?? [];
    expect(afterTranslate[0]?.element).toBe(target);
  });

  it('locates Pixelfed profile and about page', () => {
    const profile = parseWithUrl(
      `<main><div><header><img src="avatar.png"><h1>dansup</h1><p>@dansup · he, him</p><p>Hi, I'm the developer behind Pixelfed!</p></header></div></main>`,
      'https://pixelfed.example/@dansup',
    );
    const profileAdapter = detectAdapter(profile);
    expect(profileAdapter?.id).toBe('pixelfed');
    const profileHandles = profileAdapter?.findPageContent?.(profile.body, profile) ?? [];
    expect(profileHandles[0]?.kind).toBe('profile');
    expect(profileHandles[0]?.blocks[0]?.textContent).toContain('developer behind Pixelfed');

    const about = parseWithUrl(
      `<main><div><h1>About pixelfed.social</h1><h2 id="about-card-title">pixelfed</h2><p>The original Pixelfed instance.</p><h2 id="about-contact">Contact</h2><p>Contact us.</p></div></main>`,
      'https://pixelfed.example/site/about',
    );
    const aboutAdapter = detectAdapter(about);
    expect(aboutAdapter?.id).toBe('pixelfed');
    const aboutHandles = aboutAdapter?.findPageContent?.(about.body, about) ?? [];
    expect(aboutHandles[0]?.kind).toBe('about');
    expect(aboutHandles[0]?.blocks.map((el) => el.textContent?.trim())).toContain(
      'The original Pixelfed instance.',
    );
  });

  it('locates Akkoma/Pleroma profile and about page', () => {
    const profile = parseWithUrl(
      '<div class="user-card-bio">i am sven.</div>',
      'https://pleroma.example/users/creme',
    );
    const profileAdapter = detectAdapter(profile);
    expect(profileAdapter?.id).toBe('akkoma-pleroma');
    expect(profileAdapter?.findPageContent?.(profile.body, profile)[0]?.kind).toBe('profile');

    const about = parseWithUrl(
      '<div class="column-inner"><div class="tos-content"><h1>Welcome</h1><p>Terms of Service text.</p></div></div>',
      'https://pleroma.example/about',
    );
    const aboutAdapter = detectAdapter(about);
    expect(aboutAdapter?.id).toBe('akkoma-pleroma');
    const aboutHandles = aboutAdapter?.findPageContent?.(about.body, about) ?? [];
    expect(aboutHandles[0]?.kind).toBe('about');
    expect(aboutHandles[0]?.blocks.map((el) => el.textContent?.trim())).toContain(
      'Terms of Service text.',
    );
  });

  it('locates Lemmy profile and ignores its 404 /about page', () => {
    const profile = parseWithUrl(
      '<main><div class="person-profile container-lg"><div class="md-div"><p>Epicurean revolutionary.</p></div></div></main>',
      'https://lemmy.example/u/db0',
    );
    const profileAdapter = detectAdapter(profile);
    expect(profileAdapter?.id).toBe('lemmy-piefed');
    expect(profileAdapter?.findPageContent?.(profile.body, profile)[0]?.kind).toBe('profile');

    const notFound = parseWithUrl(
      '<main><h1>Page Not Found</h1><p>The page you are looking for does not exist.</p></main>',
      'https://lemmy.example/about',
    );
    expect(detectAdapter(notFound)).toBeNull();
  });

  it('locates PeerTube profile and about page', () => {
    const profile = parseWithUrl(
      '<main id="content"><div class="margin-content account-info"><div class="description"><div class="description-html"><p>Writer. Director. Aretologist.</p></div></div></div></main>',
      'https://peertube.example/a/nja/video-channels',
    );
    const profileAdapter = detectAdapter(profile);
    expect(profileAdapter?.id).toBe('peertube');
    expect(profileAdapter?.findPageContent?.(profile.body, profile)[0]?.kind).toBe('profile');

    const about = parseWithUrl(
      '<main id="content"><div class="instance-description">A general-purpose platform managed by Framasoft.</div></main>',
      'https://peertube.example/about/instance/home',
    );
    const aboutAdapter = detectAdapter(about);
    expect(aboutAdapter?.id).toBe('peertube');
    const aboutHandles = aboutAdapter?.findPageContent?.(about.body, about) ?? [];
    expect(aboutHandles[0]?.kind).toBe('about');
    expect(aboutHandles[0]?.blocks[0]?.textContent).toContain('general-purpose platform');
  });

  it('locates WriteFreely about page', () => {
    const about = parseWithUrl(
      '<div id="official-writing"><h1>About Read Write.as</h1><p>Read Write.as is a writing space.</p></div>',
      'https://writefreely.example/about',
    );
    const adapter = detectAdapter(about);
    expect(adapter?.id).toBe('writefreely');
    const handles = adapter?.findPageContent?.(about.body, about) ?? [];
    expect(handles[0]?.kind).toBe('about');
    expect(handles[0]?.blocks.map((el) => el.textContent?.trim())).toContain(
      'Read Write.as is a writing space.',
    );
  });

  it('locates Friendica profile and about page', () => {
    const profile = parseWithUrl(
      '<main><div class="profile-header"><div class="title p-about">Operator of LIBRANET.de.</div></div><article><a href="https://misskey.de/notes/abc"><time datetime="2026-12-20 10:00:00">1h</time></a></article></main>',
      'https://friendica.example/profile/alfred',
    );
    profile.body.className = 'mod-profile';
    profile.body.insertAdjacentHTML('beforeend', '<a id="nav-about" href="/friendica">About</a>');
    const profileAdapter = detectAdapter(profile);
    expect(profileAdapter?.id).toBe('friendica');
    expect(profileAdapter?.findPageContent?.(profile.body, profile)[0]?.kind).toBe('profile');

    const about = parseWithUrl(
      '<main><h1>Friendica</h1><p>This is Friendica.</p></main>',
      'https://friendica.example/friendica',
    );
    about.body.className = 'mod-friendica';
    const aboutAdapter = detectAdapter(about);
    expect(aboutAdapter?.id).toBe('friendica');
    expect(aboutAdapter?.findPageContent?.(about.body, about)[0]?.kind).toBe('about');
  });

  it('locates NodeBB profile and about page, ignoring 404', () => {
    const profile = parseWithUrl(
      '<main id="panel"><div component="aboutme"><p>Co-Founder (NodeBB).</p></div></main>',
      'https://nodebb.example/user/julian',
    );
    const profileAdapter = detectAdapter(profile);
    expect(profileAdapter?.id).toBe('nodebb');
    expect(profileAdapter?.findPageContent?.(profile.body, profile)[0]?.kind).toBe('profile');

    const about = parseWithUrl(
      '<main id="panel"><h1>About NodeBB</h1><p>NodeBB is a forum.</p></main>',
      'https://nodebb.example/about',
    );
    about.body.className = 'page-about';
    const aboutAdapter = detectAdapter(about);
    expect(aboutAdapter?.id).toBe('nodebb');
    expect(aboutAdapter?.findPageContent?.(about.body, about)[0]?.kind).toBe('about');

    const notFound = parseWithUrl(
      '<main id="panel"><h2>Not Found</h2><p>Page does not exist.</p></main>',
      'https://nodebb.example/about',
    );
    notFound.body.className = 'page-about template-404';
    expect(detectAdapter(notFound)).toBeNull();
  });
});

describe('page-content controller', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    document.body.className = '';
    delete (document as unknown as { URL?: string }).URL;
  });

  it('translates and restores a Mastodon profile bio in replace mode', async () => {
    loadIntoBody(MASTODON_PROFILE, 'https://example.social/@alice');
    const engine = fakeEngine();
    const controller = startPageContentController({
      document,
      settings: settings(),
      engine,
    });
    const host = document.querySelector('[data-mt-host="button"]') as HTMLElement;
    expect(host.getAttribute('data-mt-style')).toBe('mastodon');
    const bio = document.querySelector('[class*="account_bio"]') as HTMLElement;
    expect(bio.nextElementSibling).toBe(host);
    const button = ourButtons()[0] as HTMLButtonElement;
    expect(button.textContent).toBe('翻译');

    button.click();
    await vi.waitFor(() => expect(button.textContent).toBe('显示原文'));
    expect(bio.textContent).toContain('译:Hello from Alice.');
    expect(bio.textContent).toContain('译:Second bio line.');
    expect(engine.calls).toHaveLength(2);
    expect(host.shadowRoot?.textContent).toContain('由本地模型翻译自');

    button.click();
    await tick();
    expect(button.textContent).toBe('翻译');
    expect(bio.textContent).toContain('Hello from Alice.');
    expect(bio.textContent).not.toContain('译:');
    controller.destroy();
    expect(document.querySelector('[data-mt-host="button"]')).toBeNull();
  });

  it('shows a bilingual profile block and re-translates from the source dropdown', async () => {
    loadIntoBody(MASTODON_PROFILE, 'https://example.social/@alice');
    const engine = fakeEngine();
    const controller = startPageContentController({
      document,
      settings: settings({ presentationMode: 'bilingual' }),
      engine,
    });
    const button = ourButtons()[0] as HTMLButtonElement;
    button.click();
    await vi.waitFor(() =>
      expect(document.querySelector('[data-mt-host="translation"]')).not.toBeNull(),
    );
    const bio = document.querySelector('[class*="account_bio"]') as HTMLElement;
    expect(bio.textContent).toContain('Hello from Alice.');
    const blockHost = document.querySelector('[data-mt-host="translation"]') as HTMLElement;
    expect(blockHost.shadowRoot?.textContent).toContain('译:Hello from Alice.');
    expect(button.textContent).toBe('隐藏译文');

    button.click();
    await tick();
    expect(blockHost.hidden).toBe(true);
    expect(button.textContent).toBe('显示译文');
    button.click();
    await tick();
    expect(blockHost.hidden).toBe(false);

    const select = blockHost.shadowRoot?.querySelector('select') as HTMLSelectElement;
    select.value = 'ja';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    await vi.waitFor(() => expect(engine.calls.some(([, source]) => source === 'ja')).toBe(true));
    expect(blockHost.shadowRoot?.textContent).toContain('译:Hello from Alice.');
    controller.destroy();
  });

  it('translates and restores a Mastodon about page in replace mode', async () => {
    loadIntoBody(MASTODON_ABOUT, 'https://example.social/about');
    const engine = fakeEngine();
    const controller = startPageContentController({
      document,
      settings: settings(),
      engine,
    });
    const host = document.querySelector('[data-mt-host="button"]') as HTMLElement;
    expect(host.getAttribute('data-mt-style')).toBe('mastodon');
    const section = document.querySelector('.about__section') as HTMLElement;
    expect(section.previousElementSibling).toBe(host);
    const button = ourButtons()[0] as HTMLButtonElement;
    expect(button.textContent).toBe('翻译本页');

    button.click();
    await vi.waitFor(() => expect(button.textContent).toBe('显示原文'));
    const about = document.querySelector('.about') as HTMLElement;
    expect(about.textContent).toContain('译:Decentralized social media powered by Mastodon');
    expect(about.textContent).toContain('译:Welcome to example.social.');
    expect(about.textContent).toContain('译:Be kind.');
    expect(about.textContent).toContain('译:No spam.');
    expect(engine.calls).toHaveLength(4);

    button.click();
    await tick();
    expect(about.textContent).toContain('Welcome to example.social.');
    expect(about.textContent).not.toContain('译:');
    controller.destroy();
  });

  it('uses minimal per-block translations for a bilingual about page', async () => {
    loadIntoBody(MASTODON_ABOUT, 'https://example.social/about');
    const engine = fakeEngine();
    const controller = startPageContentController({
      document,
      settings: settings({ presentationMode: 'bilingual' }),
      engine,
    });
    const button = ourButtons()[0] as HTMLButtonElement;
    button.click();
    await vi.waitFor(() =>
      expect(document.querySelectorAll('[data-mt-host="translation"]')).toHaveLength(4),
    );
    const blocks = [...document.querySelectorAll('[data-mt-host="translation"]')];
    for (const block of blocks) {
      expect(block.shadowRoot?.querySelector('.head')).toBeNull();
      expect(block.shadowRoot?.textContent).toContain('译:');
    }
    const about = document.querySelector('.about') as HTMLElement;
    expect(about.textContent).toContain('Welcome to example.social.');
    expect(button.textContent).toBe('隐藏译文');

    button.click();
    await tick();
    expect(blocks.every((block) => (block as HTMLElement).hidden)).toBe(true);
    expect(button.textContent).toBe('显示译文');
    button.click();
    await tick();
    expect(blocks.every((block) => !(block as HTMLElement).hidden)).toBe(true);
    controller.destroy();
  });

  it('respects the profile/about toggles and updates them live', () => {
    loadIntoBody(MASTODON_PROFILE, 'https://example.social/@alice');
    const controller = startPageContentController({
      document,
      settings: settings({ translateProfileBio: false }),
      engine: fakeEngine(),
    });
    expect(ourButtons()).toHaveLength(0);
    controller.updateSettings(settings({ translateProfileBio: true }));
    expect(ourButtons()).toHaveLength(1);
    controller.updateSettings(settings({ translateProfileBio: false }));
    expect(ourButtons()).toHaveLength(0);
    controller.destroy();

    loadIntoBody(MASTODON_ABOUT, 'https://example.social/about');
    const aboutController = startPageContentController({
      document,
      settings: settings({ translateAboutPage: false }),
      engine: fakeEngine(),
    });
    expect(ourButtons()).toHaveLength(0);
    aboutController.updateSettings(settings({ translateAboutPage: true }));
    expect(ourButtons()).toHaveLength(1);
    aboutController.destroy();
  });

  it('force-show shows a same-language profile button and reports already translated', async () => {
    loadIntoBody(
      '<main><div class="_comp_account_bio__bio translate"><p>这是中文简介。</p></div></main>',
      'https://example.social/@alice',
    );
    const engine = fakeEngine();
    const controller = startPageContentController({
      document,
      settings: settings(),
      engine,
    });
    expect(ourButtons()).toHaveLength(0);
    controller.updateSettings(settings({ buttonVisibility: 'always' }));
    expect(ourButtons()).toHaveLength(1);
    const button = ourButtons()[0] as HTMLButtonElement;
    button.click();
    await vi.waitFor(() => {
      const host = document.querySelector('[data-mt-host="button"]') as Element;
      expect(host.shadowRoot?.textContent).toContain('内容已是目标语言');
    });
    expect(engine.calls).toHaveLength(0);
    controller.destroy();
  });

  it('samples the lead of a mixed-language about page', async () => {
    const germanTail = 'Die Daten können in den USA verarbeitet werden. '.repeat(30);
    loadIntoBody(
      `<main><h1>Friendica</h1><p>This is Friendica, version 2026.08-rc that is running at the web location https://libranet.de. Please visit Friendi.ca to learn more about the Friendica project.</p><p>${germanTail}</p></main>`,
      'https://friendica.example/friendica',
      'mod-friendica',
    );
    const engine = fakeEngine();
    const controller = startPageContentController({
      document,
      settings: settings(),
      engine,
    });
    const button = ourButtons()[0] as HTMLButtonElement;
    button.click();
    await vi.waitFor(() => expect(button.textContent).toBe('显示原文'));
    expect(engine.calls[0]?.[1]).toBe('en');
    controller.destroy();
  });

  it('keeps the about button when the translated root is the only block', async () => {
    loadIntoBody(
      '<main id="content"><div class="instance-description">A general-purpose platform managed by Framasoft.</div></main>',
      'https://peertube.example/about/instance/home',
    );
    const controller = startPageContentController({
      document,
      settings: settings(),
      engine: fakeEngine(),
    });
    const host = document.querySelector('[data-mt-host="button"]') as HTMLElement;
    expect(host.getAttribute('data-mt-style')).toBe('peertube');
    expect(host.nextElementSibling?.classList.contains('instance-description')).toBe(true);
    const button = ourButtons()[0] as HTMLButtonElement;
    button.click();
    await vi.waitFor(() => expect(button.textContent).toBe('显示原文'));
    expect(document.querySelector('.instance-description')?.textContent).toContain('译:');
    expect(document.querySelector('[data-mt-host="button"]')).toBe(host);
    controller.destroy();
  });

  it('applies the adapter button style on a Pixelfed profile', () => {
    loadIntoBody(
      `<main><div><header><img src="avatar.png"><h1>dansup</h1><p>@dansup · he, him</p><p>Hi, I'm the developer behind Pixelfed!</p></header></div></main>`,
      'https://pixelfed.example/@dansup',
    );
    const controller = startPageContentController({
      document,
      settings: settings(),
      engine: fakeEngine(),
    });
    const host = document.querySelector('[data-mt-host="button"]') as HTMLElement;
    expect(host.getAttribute('data-mt-style')).toBe('pixelfed');
    controller.destroy();
  });
});
