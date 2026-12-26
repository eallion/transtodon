/**
 * Misskey / Sharkey adapter (PLAN stage 6).
 *
 * Structural location only, no class names: notes are found from their
 * timestamp permalinks, whose URL shape is /notes/<id> (alphanumeric
 * ids). The note container is the smallest ancestor holding exactly
 * that one timestamp; body/poll/alt/action-bar come from the shared
 * structural helpers. Misskey notes typically carry no `lang`
 * attribute — language is engine-detected. CW is a <details>-like
 * spoiler in the synthetic fixture; the real shape needs verification.
 *
 * Fixtures are synthetic; verify against a real Misskey/Sharkey
 * instance (README 待确认清单）.
 */
import { misskeyPageContent } from './page-content';
import { findGenericPosts, hasPermalink } from './structure';
import type { Adapter } from './types';

export const MISSKEY_PERMALINK = /\/notes\/([A-Za-z0-9]+)(?:[/?#]|$)/;

export const misskeyAdapter: Adapter = {
  id: 'misskey-sharkey',
  buttonStyle: 'misskey',
  detect(doc) {
    const friendica =
      doc.body?.classList.contains('mod-friendica') ||
      doc.body?.classList.contains('mod-profile') ||
      Boolean(doc.querySelector('#nav-about, #about_blocklist'));
    if (friendica) return false;
    return hasPermalink(doc, MISSKEY_PERMALINK);
  },
  findPosts(root) {
    return findGenericPosts(root, { permalinkPattern: MISSKEY_PERMALINK });
  },
  findPageContent: misskeyPageContent,
};
