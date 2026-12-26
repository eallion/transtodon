/**
 * Pixelfed adapter (PLAN stage 6). Image-first: the translatable text
 * is the caption plus image alt text (alt handling is in the shared
 * structural helpers / controller).
 *
 * Structural location only, no class names: posts are found from their
 * timestamp permalinks, whose URL shape is /p/<user>/<numeric id>.
 *
 * Fixtures are synthetic; verify against a real Pixelfed instance
 * (README 待确认清单）.
 */
import { pixelfedPageContent } from './page-content';
import { findGenericPosts, hasPermalink } from './structure';
import type { Adapter } from './types';

export const PIXELFED_PERMALINK = /\/p\/[^/]+\/(\d+)(?:[/?#]|$)/;

export const pixelfedAdapter: Adapter = {
  id: 'pixelfed',
  buttonStyle: 'pixelfed',
  detect(doc) {
    return hasPermalink(doc, PIXELFED_PERMALINK);
  },
  findPosts(root) {
    return findGenericPosts(root, { permalinkPattern: PIXELFED_PERMALINK });
  },
  findPageContent: pixelfedPageContent,
};
