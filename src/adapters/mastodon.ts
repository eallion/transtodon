/**
 * Shared structural logic for Mastodon v4/v5 (PLAN stage 2).
 *
 * Location principles — no class names are consulted:
 * - a post is an <article> containing a <time datetime> and a text block;
 * - the body is the [lang] element inside the article with the most text
 *   that is not inside a link/button/header/footer/nav;
 * - the official translate button is a button whose accessible name starts
 *   with a known "Translate" / "Show original" word in some UI language;
 * - v5 vs v4 is distinguished by that button sitting above (v5) or below
 *   (v4) the body. When no official button exists the version cannot be
 *   told apart structurally; the v5 adapter then acts as the fallback
 *   (see README 待确认清单).
 */
import { mastodonPageContent } from './page-content';
import { enrichPostHandle, findContentElement, findOfficialButton } from './structure';
import type { Adapter, PostHandle } from './types';

export { findContentElement, findOfficialButton };

export function extractPostId(article: Element): string | null {
  const dataId = article.getAttribute('data-id');
  if (dataId && /^\d+$/.test(dataId)) return dataId;

  // Prefer the timestamp permalink: /@user/123456789 or /statuses/123456789
  const links = [...article.querySelectorAll('a[href]')];
  const ordered = [
    ...links.filter((a) => a.querySelector('time')),
    ...links.filter((a) => !a.querySelector('time')),
  ];
  for (const a of ordered) {
    const href = a.getAttribute('href') ?? '';
    const match = href.match(/\/(?:@[^/]+\/|statuses\/)(\d{5,})(?:[/?#]|$)/);
    if (match?.[1]) return match[1];
  }
  return null;
}

export function toPostHandle(article: Element): PostHandle | null {
  if (!article.querySelector('time[datetime]')) return null;
  const contentElement = findContentElement(article);
  if (!contentElement) return null;
  return enrichPostHandle({
    element: article,
    id: extractPostId(article),
    contentElement,
    lang: contentElement.getAttribute('lang'),
    officialButton: findOfficialButton(article),
  });
}

export function findMastodonPosts(root: ParentNode): PostHandle[] {
  const articles: Element[] = [];
  if (root instanceof Element && root.tagName === 'ARTICLE') articles.push(root);
  articles.push(...root.querySelectorAll('article'));
  const posts: PostHandle[] = [];
  const seenIds = new Set<string>();
  for (const article of articles) {
    // Mastodon v5 wraps each status in an outer <article> around the inner
    // status <article>; toPostHandle returns null for the wrapper because
    // its content lives inside a nested article.
    const handle = toPostHandle(article);
    if (!handle) continue;
    if (handle.id) {
      if (seenIds.has(handle.id)) continue;
      seenIds.add(handle.id);
    }
    posts.push(handle);
  }
  return posts;
}

export function isMastodonLike(doc: Document): boolean {
  return findMastodonPosts(doc).length > 0;
}

/** 'above' | 'below' | null (no official button to judge by). */
export function officialButtonPosition(doc: Document): 'above' | 'below' | null {
  for (const post of findMastodonPosts(doc)) {
    if (!post.officialButton) continue;
    const relation = post.contentElement.compareDocumentPosition(post.officialButton);
    // DOCUMENT_POSITION_PRECEDING (2): button comes before content.
    if (relation & Node.DOCUMENT_POSITION_PRECEDING) return 'above';
    if (relation & Node.DOCUMENT_POSITION_FOLLOWING) return 'below';
  }
  return null;
}

export const mastodonV4Adapter: Adapter = {
  id: 'mastodon-v4',
  buttonStyle: 'mastodon',
  detect(doc) {
    return officialButtonPosition(doc) === 'below';
  },
  findPosts: findMastodonPosts,
  findPageContent: mastodonPageContent,
};

export const mastodonV5Adapter: Adapter = {
  id: 'mastodon-v5',
  buttonStyle: 'mastodon',
  detect(doc) {
    // v5 when the official button is above the body; also the fallback for
    // Mastodon-like pages without an official button (version unknowable
    // structurally — button placement then follows user settings anyway).
    const position = officialButtonPosition(doc);
    return position === 'above' || (position === null && isMastodonLike(doc));
  },
  findPosts: findMastodonPosts,
  findPageContent: mastodonPageContent,
};
