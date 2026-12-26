import { fetchNodeInfo, instanceLabel } from '../../src/utils/nodeinfo';
import type { FetchLike } from '../../src/utils/nodeinfo';

describe('NodeInfo client', () => {
  it('discovers the 2.0 document and returns software/version/isFediverse', async () => {
    const urls: string[] = [];
    const fetchFn: FetchLike = async (url) => {
      urls.push(url);
      if (url.endsWith('/.well-known/nodeinfo')) {
        return new Response(
          JSON.stringify({
            links: [
              {
                rel: 'http://nodeinfo.diaspora.software/ns/schema/2.0',
                href: 'https://e5n.cc/nodeinfo/2.0',
              },
            ],
          }),
        );
      }
      return new Response(
        JSON.stringify({
          software: { name: 'mastodon', version: '5.0.4+glitch' },
          protocols: ['activitypub'],
        }),
      );
    };
    const info = await fetchNodeInfo('https://e5n.cc/', fetchFn);
    expect(urls).toEqual(['https://e5n.cc/.well-known/nodeinfo', 'https://e5n.cc/nodeinfo/2.0']);
    expect(info.software).toBe('mastodon');
    expect(info.version).toBe('5.0.4+glitch');
    expect(info.isFediverse).toBe(true);
    expect(info.origin).toBe('https://e5n.cc');
    expect(instanceLabel(info)).toBe('Mastodon 5.0.4+glitch');
  });

  it('reports non-ActivityPub software as not Fediverse', async () => {
    const fetchFn: FetchLike = async (url) => {
      if (url.endsWith('/.well-known/nodeinfo')) {
        return new Response(
          JSON.stringify({ links: [{ rel: 'x', href: 'https://example.com/nodeinfo' }] }),
        );
      }
      return new Response(JSON.stringify({ software: { name: 'wordpress' }, protocols: [] }));
    };
    const info = await fetchNodeInfo('https://example.com', fetchFn);
    expect(info.isFediverse).toBe(false);
    expect(instanceLabel(info)).toBe('Wordpress');
  });

  it('throws on HTTP errors', async () => {
    const fetchFn: FetchLike = async () => new Response('nope', { status: 404 });
    await expect(fetchNodeInfo('https://example.com', fetchFn)).rejects.toThrow(/HTTP 404/);
  });
});
