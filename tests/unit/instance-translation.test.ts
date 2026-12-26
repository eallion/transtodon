import { fetchInstanceTranslation } from '../../src/utils/instance-translation';
import type { FetchLike } from '../../src/utils/nodeinfo';

describe('instance translation detection', () => {
  it('reads configuration.translation.enabled from /api/v2/instance', async () => {
    const urls: string[] = [];
    const fetchFn: FetchLike = async (url) => {
      urls.push(url);
      return new Response(JSON.stringify({ configuration: { translation: { enabled: true } } }));
    };
    await expect(fetchInstanceTranslation('https://mastodon.social/', fetchFn)).resolves.toBe(true);
    expect(urls).toEqual(['https://mastodon.social/api/v2/instance']);
  });

  it('returns false when the instance reports translation disabled', async () => {
    const fetchFn: FetchLike = async () =>
      new Response(JSON.stringify({ configuration: { translation: { enabled: false } } }));
    await expect(fetchInstanceTranslation('https://e5n.cc', fetchFn)).resolves.toBe(false);
  });

  it('returns null for missing fields, HTTP errors, malformed JSON, and network failures', async () => {
    const missing: FetchLike = async () => new Response(JSON.stringify({ configuration: {} }));
    const notFound: FetchLike = async () => new Response('nope', { status: 404 });
    const malformed: FetchLike = async () => new Response('not json');
    const network: FetchLike = async () => {
      throw new Error('offline');
    };
    await expect(fetchInstanceTranslation('https://example.com', missing)).resolves.toBeNull();
    await expect(fetchInstanceTranslation('https://example.com', notFound)).resolves.toBeNull();
    await expect(fetchInstanceTranslation('https://example.com', malformed)).resolves.toBeNull();
    await expect(fetchInstanceTranslation('https://example.com', network)).resolves.toBeNull();
  });
});
