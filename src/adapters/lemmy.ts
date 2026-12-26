/**
 * Lemmy / PieFed adapter.
 *
 * Structural location only: posts are <article> blocks linked to
 * /post/<id> (plus the detail body block with id postContent*), and
 * comments are <article id="comment-<id>"> or blocks linked to
 * /comment/<id>. Lemmy/PieFed do not set a lang attribute on post bodies,
 * so language is engine-detected.
 */
import { lemmyPageContent } from './page-content';
import { enrichPostHandle, findContentElement, findOfficialButton } from './structure';
import type { Adapter, PostHandle } from './types';

export const LEMMY_POST_PERMALINK = /\/post\/(\d+)(?:[/?#]|$)/;
export const LEMMY_COMMENT_PERMALINK = /\/comment\/(\d+)(?:[/?#]|$)/;

function linkId(el: Element, pattern: RegExp): string | null {
  for (const a of el.querySelectorAll('a[href]')) {
    const match = (a.getAttribute('href') ?? '').match(pattern);
    if (match?.[1]) return match[1];
  }
  return null;
}

function nearestPostId(el: Element): string | null {
  let current: Element | null = el;
  while (current && current.tagName !== 'BODY') {
    const id = linkId(current, LEMMY_POST_PERMALINK);
    if (id) return id;
    current = current.parentElement;
  }
  return null;
}

function handleFor(container: Element, contentElement: Element, id: string | null): PostHandle {
  return enrichPostHandle({
    element: container,
    id,
    contentElement,
    lang: contentElement.getAttribute('lang') ?? container.getAttribute('lang'),
    officialButton: findOfficialButton(container),
  });
}

export const lemmyAdapter: Adapter = {
  id: 'lemmy-piefed',
  buttonStyle: 'lemmy',
  detect(doc) {
    if (doc.querySelector('[component="post"]')) return false;
    if (doc.querySelector('[id^="postContent"]')) return true;
    if (doc.querySelector('article[id^="comment-"]')) return true;
    return [...doc.querySelectorAll('article')].some((article) => {
      if (article.querySelector('time[datetime]')) return false;
      const hrefs = [...article.querySelectorAll('a[href]')].map(
        (a) => a.getAttribute('href') ?? '',
      );
      return hrefs.some(
        (href) => LEMMY_POST_PERMALINK.test(href) || LEMMY_COMMENT_PERMALINK.test(href),
      );
    });
  },
  findPosts(root) {
    const posts: PostHandle[] = [];
    const seen = new Set<Element>();
    const seenIds = new Set<string>();
    const add = (container: Element, content: Element, id: string | null): void => {
      if (seen.has(container)) return;
      seen.add(container);
      if (id) {
        if (seenIds.has(id)) return;
        seenIds.add(id);
      }
      posts.push(handleFor(container, content, id));
    };

    // Detail-page post body: <article id="postContent"> (or a wrapper with
    // that id) whose id comes from the surrounding /post/<id> link.
    for (const body of root.querySelectorAll('[id^="postContent"]')) {
      const content = findContentElement(body) ?? body;
      add(body, content, nearestPostId(body));
    }

    // Comments: <article id="comment-<id>"> or any article with a
    // /comment/<id> permalink.
    for (const article of root.querySelectorAll('article')) {
      const idAttr = article.getAttribute('id') ?? '';
      const commentId = idAttr.startsWith('comment-')
        ? idAttr.slice('comment-'.length)
        : article.querySelector('time[datetime]')
          ? null
          : linkId(article, LEMMY_COMMENT_PERMALINK);
      if (!commentId) continue;
      const content = findContentElement(article) ?? article;
      add(article, content, commentId);
    }

    // Feed cards / post titles: articles containing a /post/<id> link.
    for (const article of root.querySelectorAll('article')) {
      if (article.querySelector('time[datetime]')) continue;
      const id = linkId(article, LEMMY_POST_PERMALINK);
      if (!id) continue;
      if (article.querySelector('[id^="postContent"]')) continue;
      const content = findContentElement(article) ?? article;
      add(article, content, id);
    }
    return posts;
  },
  findPageContent: lemmyPageContent,
};
