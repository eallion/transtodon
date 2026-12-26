/**
 * Akkoma / Pleroma (Pleroma-FE) adapter (PLAN stage 6).
 *
 * Structural location only, no class names: posts are found from their
 * timestamp permalinks, whose URL shape is /notice/<id> (Pleroma-FE
 * route; ids are alphanumeric). Body/CW/poll/alt/action-bar come from
 * the shared structural helpers. Pleroma-FE may not set a `lang`
 * attribute on the body — language is then engine-detected.
 *
 * Fixtures are synthetic; verify against a real Akkoma/Pleroma instance
 * (README 待确认清单）.
 */
import { pleromaPageContent } from './page-content';
import { findGenericPosts, hasPermalink } from './structure';
import type { Adapter } from './types';

export const AKKOMA_PERMALINK = /\/notice\/([A-Za-z0-9]+)(?:[/?#]|$)/;

export const akkomaAdapter: Adapter = {
  id: 'akkoma-pleroma',
  buttonStyle: 'pleroma',
  detect(doc) {
    return hasPermalink(doc, AKKOMA_PERMALINK);
  },
  findPosts(root) {
    return findGenericPosts(root, { permalinkPattern: AKKOMA_PERMALINK });
  },
  findPageContent: pleromaPageContent,
};
