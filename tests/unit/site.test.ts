import {
  SUGGESTED_SITES,
  matchPatternForOrigin,
  normalizeOrigin,
  parseSiteImport,
  parseSiteList,
} from '../../src/utils/site';

describe('site origin helpers', () => {
  it('builds match patterns without ports', () => {
    expect(matchPatternForOrigin('https://hachyderm.io')).toBe('https://hachyderm.io/*');
    expect(matchPatternForOrigin('http://localhost:3000')).toBe('http://localhost/*');
    expect(matchPatternForOrigin('https://example.com:8443/path')).toBe('https://example.com/*');
    expect(matchPatternForOrigin('http://[::1]:3000')).toBe('http://[::1]/*');
  });

  it('falls back for non-URL input', () => {
    expect(matchPatternForOrigin('not a url/')).toBe('not a url/*');
  });

  it('normalises bare domains and full URLs to origins', () => {
    expect(normalizeOrigin('mastodon.social')).toBe('https://mastodon.social');
    expect(normalizeOrigin('https://e5n.cc/@eallion')).toBe('https://e5n.cc');
    expect(normalizeOrigin('http://localhost:3000/path')).toBe('http://localhost:3000');
    expect(normalizeOrigin('javascript:alert(1)')).toBeNull();
    expect(normalizeOrigin('')).toBeNull();
    expect(normalizeOrigin('not a url')).toBeNull();
  });

  it('suggests mastodon.social and e5n.cc by default', () => {
    expect(SUGGESTED_SITES).toEqual(['https://mastodon.social', 'https://e5n.cc']);
  });

  it('parses batch input separated by newlines, commas or spaces', () => {
    const parsed = parseSiteList('mastodon.social\ne5n.cc, https://fosstodon.org bad value');
    expect(parsed.origins).toEqual([
      'https://mastodon.social',
      'https://e5n.cc',
      'https://fosstodon.org',
    ]);
    expect(parsed.invalid).toEqual(['bad', 'value']);
  });

  it('parses exported JSON and plain-text imports', () => {
    const json = JSON.stringify({
      version: 1,
      sites: ['https://mastodon.social', { origin: 'https://e5n.cc', enabled: false }],
      disabledSites: ['https://e5n.cc'],
    });
    const parsed = parseSiteImport(json);
    expect(parsed.origins).toEqual(['https://mastodon.social', 'https://e5n.cc']);
    expect(parsed.disabledSites).toEqual(['https://e5n.cc']);
    expect(parsed.invalid).toEqual([]);

    const text = parseSiteImport('mastodon.social\nhttps://e5n.cc');
    expect(text.origins).toEqual(['https://mastodon.social', 'https://e5n.cc']);
    expect(text.disabledSites).toEqual([]);

    const array = parseSiteImport(JSON.stringify(['https://e5n.cc']));
    expect(array.origins).toEqual(['https://e5n.cc']);
  });

  it('reports malformed import content', () => {
    expect(parseSiteImport('').origins).toEqual([]);
    expect(parseSiteImport('{bad json').invalid.length).toBeGreaterThan(0);
  });
});
