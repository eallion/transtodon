/**
 * PeerTube adapter. Video watch pages expose the description in a
 * <my-video-description> custom element; the video id comes from the
 * /w/<id> URL or canonical link. PeerTube does not mark the description
 * language, so language is engine-detected.
 */
import { peertubePageContent } from './page-content';
import { enrichPostHandle, findContentElement } from './structure';
import type { Adapter, PostHandle } from './types';

export const PEERTUBE_WATCH_PERMALINK = /\/w\/([A-Za-z0-9]+)(?:[/?#]|$)/;

function videoId(doc: Document): string | null {
  const canonical = doc.querySelector('link[rel="canonical"]')?.getAttribute('href') ?? '';
  const fromCanonical = canonical.match(PEERTUBE_WATCH_PERMALINK)?.[1];
  if (fromCanonical) return fromCanonical;
  const path = doc.location?.pathname ?? '';
  return path.match(PEERTUBE_WATCH_PERMALINK)?.[1] ?? null;
}

export const peertubeAdapter: Adapter = {
  id: 'peertube',
  buttonStyle: 'peertube',
  detect(doc) {
    return doc.querySelector('my-video-watch, my-video-description') !== null;
  },
  findPosts(root) {
    const doc = (root as Document).ownerDocument ?? (root as Document);
    const id = videoId(doc);
    const posts: PostHandle[] = [];
    for (const description of root.querySelectorAll('my-video-description')) {
      const content = findContentElement(description) ?? description;
      const container =
        description.closest('my-video-watch') ?? description.parentElement ?? description;
      posts.push(
        enrichPostHandle({
          element: container,
          id,
          contentElement: content,
          lang: content.getAttribute('lang') ?? description.getAttribute('lang'),
          officialButton: null,
        }),
      );
    }
    return posts;
  },
  findPageContent: peertubePageContent,
};
