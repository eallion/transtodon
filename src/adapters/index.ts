import { akkomaAdapter } from './akkoma';
import { friendicaAdapter } from './friendica';
import { glitchAdapter } from './glitch';
import { lemmyAdapter } from './lemmy';
import { mastodonV4Adapter, mastodonV5Adapter } from './mastodon';
import { misskeyAdapter } from './misskey';
import { nodebbAdapter } from './nodebb';
import { peertubeAdapter } from './peertube';
import { pixelfedAdapter } from './pixelfed';
import { writefreelyAdapter } from './writefreely';
import type { Adapter } from './types';

/**
 * Registration order matters: the more specific detector first.
 * Glitch-soc before Mastodon (its DOM is Mastodon-shaped; the Glitch
 * fingerprint decides), URL-shape / custom-element adapters before the
 * Mastodon fallback so their permalinks and button styles win.
 */
export const adapters: readonly Adapter[] = [
  glitchAdapter,
  akkomaAdapter,
  misskeyAdapter,
  pixelfedAdapter,
  nodebbAdapter,
  lemmyAdapter,
  peertubeAdapter,
  writefreelyAdapter,
  friendicaAdapter,
  mastodonV4Adapter,
  mastodonV5Adapter,
];

const pageContentAdapters: readonly Adapter[] = [
  ...adapters.filter((adapter) => adapter.id !== 'pixelfed'),
  ...adapters.filter((adapter) => adapter.id === 'pixelfed'),
];

export function detectAdapter(doc: Document): Adapter | null {
  for (const adapter of adapters) {
    if (adapter.detect(doc)) return adapter;
  }
  for (const adapter of pageContentAdapters) {
    if (adapter.findPageContent?.(doc.body ?? doc, doc).length) return adapter;
  }
  return null;
}

export type {
  Adapter,
  PageButtonPlacement,
  PageContentHandle,
  PageContentKind,
  PostHandle,
} from './types';
