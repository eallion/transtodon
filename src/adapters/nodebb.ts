/**
 * NodeBB adapter. Forum posts are [component="post"] elements (usually
 * <li>) with [component="post/content"] as the body and data-pid as the
 * stable post id. NodeBB does not mark post language, so language is
 * engine-detected.
 */
import { nodebbPageContent } from './page-content';
import { enrichPostHandle, findContentElement, findOfficialButton } from './structure';
import type { Adapter, PostHandle } from './types';

export const nodebbAdapter: Adapter = {
  id: 'nodebb',
  buttonStyle: 'nodebb',
  detect(doc) {
    return doc.querySelector('[component="post"]') !== null;
  },
  findPosts(root) {
    const posts: PostHandle[] = [];
    for (const post of root.querySelectorAll('[component="post"]')) {
      const content = post.querySelector('[component="post/content"]') ?? findContentElement(post);
      if (!content) continue;
      posts.push(
        enrichPostHandle({
          element: post,
          id: post.getAttribute('data-pid'),
          contentElement: content,
          lang: content.getAttribute('lang') ?? post.getAttribute('lang'),
          officialButton: findOfficialButton(post),
        }),
      );
    }
    return posts;
  },
  findPageContent: nodebbPageContent,
};
