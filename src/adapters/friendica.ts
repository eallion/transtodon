/**
 * Friendica adapter. Posts and comments are <article aria-posinset>
 * blocks with a <time datetime> and a [lang] content block. The id is
 * the aria-posinset value (or a /display/<guid> permalink).
 */
import { friendicaPageContent } from './page-content';
import { enrichPostHandle, findContentElement, findOfficialButton } from './structure';
import type { Adapter, PostHandle } from './types';

export const FRIENDICA_DISPLAY_PERMALINK = /\/display\/([A-Za-z0-9-]+)(?:[/?#]|$)/;

function postId(article: Element): string | null {
  const pos = article.getAttribute('aria-posinset');
  if (pos) return pos;
  for (const a of article.querySelectorAll('a[href]')) {
    const match = (a.getAttribute('href') ?? '').match(FRIENDICA_DISPLAY_PERMALINK);
    if (match?.[1]) return match[1];
  }
  return null;
}

export const friendicaAdapter: Adapter = {
  id: 'friendica',
  buttonStyle: 'friendica',
  detect(doc) {
    return (
      doc.querySelector('article[aria-posinset] [id^="wall-item-content-"]') !== null ||
      doc.querySelector('article[aria-posinset] time[datetime]:not([datetime*="T"])') !== null
    );
  },
  findPosts(root) {
    const posts: PostHandle[] = [];
    for (const article of root.querySelectorAll('article[aria-posinset]')) {
      if (!article.querySelector('time[datetime]')) continue;
      if (
        !article.querySelector('[id^="wall-item-content-"]') &&
        article.querySelector('time[datetime*="T"]')
      ) {
        continue;
      }
      const content = findContentElement(article);
      if (!content) continue;
      posts.push(
        enrichPostHandle({
          element: article,
          id: postId(article),
          contentElement: content,
          lang: content.getAttribute('lang') ?? article.getAttribute('lang'),
          officialButton: findOfficialButton(article),
        }),
      );
    }
    return posts;
  },
  findPageContent: friendicaPageContent,
};
