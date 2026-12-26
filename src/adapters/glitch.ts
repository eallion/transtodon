/**
 * Glitch-soc adapter (PLAN stage 6). Glitch-soc is a Mastodon fork whose
 * DOM is Mastodon-shaped, so post location reuses the Mastodon logic.
 * Detection needs a Glitch-only fingerprint on top of Mastodon-likeness;
 * without one the page falls through to the Mastodon adapters, which
 * still work — the fingerprint only decides the adapter id.
 *
 * Fingerprint (synthetic, NOT verified on a real Glitch instance — see
 * README 待确认清单): a local-only visibility marker (aria-label/title
 * mentioning "local-only" / 仅本地）, a Glitch feature Mastodon lacks.
 */
import { isMastodonLike, findMastodonPosts } from './mastodon';
import { mastodonPageContent } from './page-content';
import type { Adapter } from './types';

const LOCAL_ONLY = /local[- ]only|仅本地|本地限定|僅限本地/i;

export function hasGlitchFingerprint(doc: Document): boolean {
  for (const el of doc.querySelectorAll('[aria-label], [title]')) {
    const name = `${el.getAttribute('aria-label') ?? ''} ${el.getAttribute('title') ?? ''}`;
    if (LOCAL_ONLY.test(name)) return true;
  }
  return false;
}

export const glitchAdapter: Adapter = {
  id: 'glitch-soc',
  buttonStyle: 'mastodon',
  detect(doc) {
    return isMastodonLike(doc) && hasGlitchFingerprint(doc);
  },
  findPosts: findMastodonPosts,
  findPageContent(root, doc) {
    return hasGlitchFingerprint(doc) ? mastodonPageContent(root, doc) : [];
  },
};
