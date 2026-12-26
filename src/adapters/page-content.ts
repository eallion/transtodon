/**
 * Profile bio and instance about-page location helpers.
 *
 * These pages are not post timelines, so they use semantic block
 * structure (headings, paragraphs, list items, quotes) and stable
 * per-software landmarks instead of post permalinks. Class-name hints
 * are only fallbacks; the primary path is URL shape + semantic DOM.
 */
import type { PageButtonPlacement, PageContentHandle, PageContentKind } from './types';

const BLOCK_SELECTOR = 'h1,h2,h3,h4,h5,h6,p,li,blockquote,dt,dd,figcaption';
const SKIP_BASE =
  'nav,footer,aside,button,form,script,style,noscript,svg,code,pre,[data-mt-host],[translate="no"],[role="button"]';

function textOf(el: Element | null | undefined): string {
  return (el?.textContent ?? '').trim().replace(/\s+/g, ' ');
}

function textLength(el: Element): number {
  return textOf(el).length;
}

export function pagePath(doc: Document): string {
  try {
    return new URL(doc.URL).pathname;
  } catch {
    return '';
  }
}

function unknownPath(path: string): boolean {
  return path === '' || path === '/' || path === 'blank';
}

export function pathMatches(doc: Document, pattern: RegExp): boolean {
  const path = pagePath(doc);
  if (unknownPath(path)) return false;
  return pattern.test(path);
}

export function pageContentId(kind: PageContentKind, doc: Document): string {
  const url = doc.URL && doc.URL !== 'about:blank' ? doc.URL : `${kind}:${pagePath(doc)}`;
  return `${kind}:${url}`;
}

/** Language on the content or a non-root ancestor (never <html>/<body>). */
export function contentLang(el: Element): string | null {
  const own = el.getAttribute('lang');
  if (own) return own;
  let parent = el.parentElement;
  while (parent && parent.tagName !== 'BODY' && parent.tagName !== 'HTML') {
    const lang = parent.getAttribute('lang');
    if (lang) return lang;
    parent = parent.parentElement;
  }
  return null;
}

/**
 * Collect leaf block elements under `root` in DOM order. Nested blocks
 * (e.g. a <p> inside an <li>) are represented by the deepest block only.
 */
export function collectBlocks(root: Element, options: { skipHeader?: boolean } = {}): Element[] {
  const skip = options.skipHeader === false ? SKIP_BASE : `${SKIP_BASE},header`;
  const candidates: Element[] = [];
  if (root.matches(BLOCK_SELECTOR)) candidates.push(root);
  candidates.push(...root.querySelectorAll(BLOCK_SELECTOR));
  const filtered = candidates.filter((el) => {
    if (el.closest(skip)) return false;
    if (el.closest('[data-mt-host]')) return false;
    if (el.getAttribute('translate') === 'no') return false;
    return textOf(el) !== '';
  });
  return filtered.filter((el) => !filtered.some((other) => other !== el && el.contains(other)));
}

/** Largest text container outside navigation/header/footer and post lists. */
export function findLargestTextRoot(doc: Document): Element | null {
  const body = doc.body;
  if (!body) return null;
  const preferred = doc.querySelector('main, [role="main"]');
  if (
    preferred &&
    textLength(preferred) >= 40 &&
    !preferred.querySelector('article') &&
    !preferred.closest('nav, footer, aside')
  ) {
    return preferred;
  }
  const candidates = [...body.querySelectorAll('main, [role="main"], section, div')].filter(
    (el) => {
      if (el.closest('nav,header,footer,aside,script,style,noscript,form,button,[data-mt-host]')) {
        return false;
      }
      if (el.querySelector('article')) return false;
      return textLength(el) >= 40;
    },
  );
  return candidates.sort((a, b) => textLength(b) - textLength(a))[0] ?? null;
}

function makeProfileHandle(doc: Document, bio: Element, blocks?: Element[]): PageContentHandle {
  const collected = blocks ?? collectBlocks(bio, { skipHeader: false });
  return {
    kind: 'profile',
    id: pageContentId('profile', doc),
    element: bio,
    contentElement: bio,
    blocks: collected.length > 0 ? collected : [bio],
    lang: contentLang(bio),
  };
}

function aboutBlocks(root: Element): Element[] {
  const blocks = collectBlocks(root);
  if (blocks.length > 0) return blocks;
  return textOf(root) !== '' ? [root] : [];
}

function makeAboutHandle(
  doc: Document,
  root: Element,
  blocks: Element[],
  buttonAnchor?: Element,
  buttonPlacement: PageButtonPlacement = 'prepend',
): PageContentHandle {
  return {
    kind: 'about',
    id: pageContentId('about', doc),
    element: root,
    contentElement: root,
    blocks,
    lang: contentLang(root),
    buttonAnchor: buttonAnchor ?? root,
    buttonPlacement,
  };
}

function findMastodonBio(doc: Document): Element | null {
  const direct = doc.querySelector(
    '[class*="account_bio"], .account__header__content, .account__header__bio',
  );
  if (direct && textOf(direct) !== '') return direct;
  if (!doc.querySelector('h1')) return null;
  if (!doc.querySelector('[class*="account_header"], .account__header')) return null;
  const candidates = [...doc.querySelectorAll('div')].filter((el) => {
    if (el.closest('article, nav, footer, aside, button, form, [data-mt-host]')) return false;
    if (el.querySelector('h1, h2, h3, dl, form, button, input, textarea, select')) return false;
    const paragraphs = [...el.children].filter((child) => child.tagName === 'P');
    return paragraphs.length > 0 && textOf(el) !== '';
  });
  return candidates.sort((a, b) => textLength(b) - textLength(a))[0] ?? null;
}

export function mastodonPageContent(_root: ParentNode, doc: Document): PageContentHandle[] {
  if (pathMatches(doc, /^\/about(?:\/.*)?$/)) {
    const about = doc.querySelector('.about');
    if (!about) return [];
    if (!about.querySelector('.about__header, .about__section__body, .about__meta')) return [];
    const headerBlocks = [...about.querySelectorAll('.about__header p')];
    const bodies = [...about.querySelectorAll('.about__section__body')];
    const blocks = [...headerBlocks, ...bodies.flatMap((body) => collectBlocks(body))];
    const collected = blocks.length > 0 ? blocks : aboutBlocks(about);
    if (collected.length === 0) return [];
    const anchor = about.querySelector('.about__section') ?? about;
    return [
      makeAboutHandle(doc, about, collected, anchor, anchor === about ? 'prepend' : 'before'),
    ];
  }
  if (
    pathMatches(doc, /^\/@[^/]+(?:\/(?:with_replies|media|tagged))?\/?$/) ||
    pathMatches(doc, /^\/users\/[^/]+\/?$/)
  ) {
    const bio = findMastodonBio(doc);
    if (!bio) return [];
    return [makeProfileHandle(doc, bio)];
  }
  return [];
}

export function misskeyPageContent(_root: ParentNode, doc: Document): PageContentHandle[] {
  if (pathMatches(doc, /^\/about\/?$/)) {
    const app = doc.querySelector('#misskey_app');
    if (!app) return [];
    let description = '';
    const meta = doc.querySelector('#misskey_meta')?.textContent ?? '';
    if (meta) {
      try {
        const parsed = JSON.parse(meta) as { description?: unknown };
        if (typeof parsed.description === 'string') description = parsed.description;
      } catch {
        // ignore malformed metadata
      }
    }
    const plain = description
      .replace(/<[^>]*>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const prefix = plain.slice(0, 24);
    const container = app.querySelector('h1')?.parentElement;
    let target: Element | null =
      [...(container?.children ?? [])].find(
        (el) => el.tagName === 'DIV' && !el.querySelector('button') && textOf(el) !== '',
      ) ?? null;
    if (!target && prefix) {
      const candidates = [...app.querySelectorAll('div, p, span')].filter((el) =>
        textOf(el).includes(prefix),
      );
      target = candidates.sort((a, b) => textLength(a) - textLength(b))[0] ?? null;
    }
    if (!target) target = app.querySelector('.description');
    if (!target) return [];
    const root = target;
    const blocks = aboutBlocks(root);
    if (blocks.length === 0) return [];
    return [makeAboutHandle(doc, root, blocks, root, 'prepend')];
  }
  if (pathMatches(doc, /^\/@[^/]+\/?$/)) {
    const bio =
      doc.querySelector('.profile .description') ??
      doc.querySelector('[class*="profile"] .description');
    if (!bio) return [];
    return [makeProfileHandle(doc, bio)];
  }
  return [];
}

export function pixelfedPageContent(_root: ParentNode, doc: Document): PageContentHandle[] {
  if (pathMatches(doc, /^\/(?:site\/)?about\/?$/)) {
    const marker = doc.querySelector('#about-card-title, #about-contact');
    if (!marker && !/^\/site\/about\/?$/.test(pagePath(doc))) return [];
    const root = doc.querySelector('main');
    if (!root) return [];
    const blocks = aboutBlocks(root);
    if (blocks.length === 0) return [];
    return [makeAboutHandle(doc, root, blocks, root, 'prepend')];
  }
  if (pathMatches(doc, /^\/@[^/]+\/?$/)) {
    const headers = [...doc.querySelectorAll('main header')].filter(
      (header) => header.querySelector('h1') && header.querySelector('p'),
    );
    const header = headers[0] ?? null;
    if (!header) return [];
    const paragraphs = [...header.querySelectorAll('p')].filter((p) => textOf(p) !== '');
    const bio = paragraphs[paragraphs.length - 1] ?? null;
    if (!bio) return [];
    return [makeProfileHandle(doc, bio, [bio])];
  }
  return [];
}

export function pleromaPageContent(_root: ParentNode, doc: Document): PageContentHandle[] {
  if (pathMatches(doc, /^\/about\/?$/)) {
    const root = doc.querySelector('.tos-content') ?? doc.querySelector('.column-inner');
    if (!root) return [];
    const blocks = aboutBlocks(root);
    if (blocks.length === 0) return [];
    return [makeAboutHandle(doc, root, blocks, root, 'prepend')];
  }
  if (pathMatches(doc, /^\/(?:users\/[^/]+|@[^/]+)\/?$/)) {
    const bio =
      doc.querySelector('.user-card-bio') ?? doc.querySelector('[class*="user-card-bio"]');
    if (!bio) return [];
    return [makeProfileHandle(doc, bio, [bio])];
  }
  return [];
}

export function lemmyPageContent(_root: ParentNode, doc: Document): PageContentHandle[] {
  // Lemmy UI has no standard /about route; only the profile bio is supported.
  if (pathMatches(doc, /^\/(?:u|user)\/[^/]+\/?$/)) {
    const bio =
      doc.querySelector('.person-profile .md-div') ??
      doc.querySelector('[class*="person-profile"] .md-div');
    if (!bio) return [];
    return [makeProfileHandle(doc, bio)];
  }
  return [];
}

export function peertubePageContent(_root: ParentNode, doc: Document): PageContentHandle[] {
  if (pathMatches(doc, /^\/about(?:\/.*)?$/)) {
    const root =
      doc.querySelector('.instance-description') ??
      doc.querySelector('.description-html') ??
      doc.querySelector('main#content');
    if (!root) return [];
    const blocks = aboutBlocks(root);
    if (blocks.length === 0) return [];
    return [makeAboutHandle(doc, root, blocks, root, 'prepend')];
  }
  if (pathMatches(doc, /^\/(?:a|c|accounts|video-channels)\/[^/]+(?:\/.*)?$/)) {
    const bio =
      doc.querySelector('.account-info .description-html') ??
      doc.querySelector('.description-html');
    if (!bio) return [];
    return [makeProfileHandle(doc, bio)];
  }
  return [];
}

export function writefreelyPageContent(_root: ParentNode, doc: Document): PageContentHandle[] {
  if (pathMatches(doc, /^\/about\/?$/)) {
    const root = doc.querySelector('#official-writing');
    if (!root) return [];
    const blocks = aboutBlocks(root);
    if (blocks.length === 0) return [];
    return [makeAboutHandle(doc, root, blocks, root, 'prepend')];
  }
  return [];
}

export function friendicaPageContent(_root: ParentNode, doc: Document): PageContentHandle[] {
  if (pathMatches(doc, /^\/(?:about|friendica)\/?$/)) {
    const isFriendica =
      doc.body?.classList.contains('mod-friendica') ||
      Boolean(doc.querySelector('#about_blocklist, #nav-about'));
    if (!isFriendica) return [];
    const root = doc.querySelector('main');
    if (!root) return [];
    const blocks = aboutBlocks(root);
    if (blocks.length === 0) return [];
    return [makeAboutHandle(doc, root, blocks, root, 'prepend')];
  }
  if (pathMatches(doc, /^\/profile\/[^/]+\/?$/)) {
    const bio = doc.querySelector('.profile-header .p-about') ?? doc.querySelector('.p-about');
    if (!bio) return [];
    return [makeProfileHandle(doc, bio, [bio])];
  }
  return [];
}

export function nodebbPageContent(_root: ParentNode, doc: Document): PageContentHandle[] {
  if (pathMatches(doc, /^\/about\/?$/)) {
    const body = doc.body;
    if (
      !body ||
      !body.classList.contains('page-about') ||
      body.classList.contains('template-404')
    ) {
      return [];
    }
    const root = doc.querySelector('main#panel');
    if (!root) return [];
    const blocks = aboutBlocks(root);
    if (blocks.length === 0) return [];
    return [makeAboutHandle(doc, root, blocks, root, 'prepend')];
  }
  if (pathMatches(doc, /^\/user\/[^/]+\/?$/)) {
    const bio = doc.querySelector('[component="aboutme"]');
    if (!bio) return [];
    return [makeProfileHandle(doc, bio)];
  }
  return [];
}

/** Generic about-page fallback for software without a dedicated locator. */
export function genericAboutPageContent(_root: ParentNode, doc: Document): PageContentHandle[] {
  if (!pathMatches(doc, /^\/about(?:\/.*)?$/)) return [];
  const root = findLargestTextRoot(doc);
  if (!root) return [];
  const blocks = aboutBlocks(root);
  if (blocks.length === 0) return [];
  return [makeAboutHandle(doc, root, blocks, root, 'prepend')];
}
