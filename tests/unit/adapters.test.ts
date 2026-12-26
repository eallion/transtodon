import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { detectAdapter } from '../../src/adapters/index';
import { findMastodonPosts, officialButtonPosition } from '../../src/adapters/mastodon';

function loadFixture(name: string): Document {
  const html = readFileSync(join(process.cwd(), 'tests', 'fixtures', name), 'utf8');
  return new DOMParser().parseFromString(html, 'text/html');
}

describe('mastodon v5 fixture', () => {
  const doc = loadFixture('mastodon-v5.html');

  it('detects as mastodon-v5 (official button above body)', () => {
    expect(officialButtonPosition(doc)).toBe('above');
    expect(detectAdapter(doc)?.id).toBe('mastodon-v5');
  });

  it('finds posts with id, lang, content and official button structurally', () => {
    const posts = findMastodonPosts(doc);
    expect(posts).toHaveLength(3);
    expect(posts[0]?.id).toBe('112233445566778899');
    expect(posts[0]?.lang).toBe('en');
    expect(posts[0]?.contentElement.textContent).toContain('Hello world');
    expect(posts[0]?.officialButton?.textContent).toBe('Translate');
    expect(posts[1]?.lang).toBe('zh-CN');
    expect(posts[1]?.officialButton).toBeNull();
    expect(posts[2]?.lang).toBe('ja');
  });
});

describe('mastodon v4 fixture', () => {
  const doc = loadFixture('mastodon-v4.html');

  it('detects as mastodon-v4 (official button below body)', () => {
    expect(officialButtonPosition(doc)).toBe('below');
    expect(detectAdapter(doc)?.id).toBe('mastodon-v4');
  });

  it('finds posts and ids', () => {
    const posts = findMastodonPosts(doc);
    expect(posts).toHaveLength(2);
    expect(posts[0]?.id).toBe('998877665544332211');
    expect(posts[1]?.lang).toBe('de');
    expect(posts[1]?.officialButton).toBeNull();
  });
});

describe('unknown language tags', () => {
  it('treats lang="und" as unknown so detection runs', () => {
    const doc = new DOMParser().parseFromString(
      '<article data-id="1"><header><a href="/@a/1"><time datetime="2026-12-25T10:00:00Z">1h</time></a></header><div lang="und"><p>Hello world</p></div></article>',
      'text/html',
    );
    expect(findMastodonPosts(doc)[0]?.lang).toBeNull();
  });
});

describe('non-mastodon page', () => {
  it('detects nothing', () => {
    const doc = new DOMParser().parseFromString(
      '<html><body><article><p>Just a blog post, no time, no lang block.</p></article></body></html>',
      'text/html',
    );
    expect(detectAdapter(doc)).toBeNull();
  });
});
