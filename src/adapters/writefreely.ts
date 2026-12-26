/**
 * WriteFreely adapter. Blog posts are schema.org BlogPosting <article>
 * elements with a <time datetime> and an articleBody/e-content block.
 * The post id is taken from the u-url permalink.
 */
import { writefreelyPageContent } from './page-content';
import { enrichPostHandle, findContentElement, findOfficialButton } from './structure';
import type { Adapter, PostHandle } from './types';

function postId(article: Element): string | null {
  const url = article.querySelector('a[itemprop="url"]')?.getAttribute('href') ?? '';
  if (url)
    return (
      url
        .replace(/[?#].*$/, '')
        .split('/')
        .filter(Boolean)
        .pop() ?? url
    );
  const timeLink = article
    .querySelector('time[datetime]')
    ?.closest('a[href]')
    ?.getAttribute('href');
  if (timeLink)
    return (
      timeLink
        .replace(/[?#].*$/, '')
        .split('/')
        .filter(Boolean)
        .pop() ?? timeLink
    );
  return null;
}

export const writefreelyAdapter: Adapter = {
  id: 'writefreely',
  buttonStyle: 'writefreely',
  detect(doc) {
    return doc.querySelector('article[itemtype*="BlogPosting"] time[datetime]') !== null;
  },
  findPosts(root) {
    const posts: PostHandle[] = [];
    for (const article of root.querySelectorAll('article[itemtype*="BlogPosting"]')) {
      if (!article.querySelector('time[datetime]')) continue;
      const content =
        article.querySelector('[itemprop="articleBody"]') ?? findContentElement(article);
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
  findPageContent: writefreelyPageContent,
};
