import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { detectAdapter } from '../../src/adapters/index';

function loadFixture(name: string): Document {
  const html = readFileSync(join(process.cwd(), 'tests', 'fixtures', name), 'utf8');
  return new DOMParser().parseFromString(html, 'text/html');
}

describe('Lemmy / PieFed adapter', () => {
  const doc = loadFixture('lemmy.html');
  it('detects as lemmy-piefed with lemmy button style', () => {
    const adapter = detectAdapter(doc);
    expect(adapter?.id).toBe('lemmy-piefed');
    expect(adapter?.buttonStyle).toBe('lemmy');
  });
  it('finds post body and comment with ids', () => {
    const posts = detectAdapter(doc)?.findPosts(doc) ?? [];
    expect(posts.map((p) => p.id)).toEqual(['56968946', '29933942']);
    expect(posts[0]?.contentElement.textContent).toContain('Every time I need to print');
    expect(posts[1]?.contentElement.textContent).toContain('Brother');
  });
});

describe('PeerTube adapter', () => {
  const doc = loadFixture('peertube.html');
  it('detects as peertube with peertube button style', () => {
    const adapter = detectAdapter(doc);
    expect(adapter?.id).toBe('peertube');
    expect(adapter?.buttonStyle).toBe('peertube');
  });
  it('finds the video description and canonical id', () => {
    const posts = detectAdapter(doc)?.findPosts(doc) ?? [];
    expect(posts).toHaveLength(1);
    expect(posts[0]?.id).toBe('33VoDFxB3Jm7giJx5dGJuS');
    expect(posts[0]?.contentElement.textContent).toContain('Rogue is on guard');
  });
});

describe('WriteFreely adapter', () => {
  const doc = loadFixture('writefreely.html');
  it('detects as writefreely with writefreely button style', () => {
    const adapter = detectAdapter(doc);
    expect(adapter?.id).toBe('writefreely');
    expect(adapter?.buttonStyle).toBe('writefreely');
  });
  it('finds the post, lang and slug id', () => {
    const posts = detectAdapter(doc)?.findPosts(doc) ?? [];
    expect(posts).toHaveLength(1);
    expect(posts[0]?.id).toBe('testing-stuff');
    expect(posts[0]?.lang).toBe('fr');
    expect(posts[0]?.contentElement.textContent).toContain('Sur le lac');
  });
});

describe('Friendica adapter', () => {
  const doc = loadFixture('friendica.html');
  it('detects as friendica with friendica button style', () => {
    const adapter = detectAdapter(doc);
    expect(adapter?.id).toBe('friendica');
    expect(adapter?.buttonStyle).toBe('friendica');
  });
  it('finds the post, lang and aria-posinset id', () => {
    const posts = detectAdapter(doc)?.findPosts(doc) ?? [];
    expect(posts).toHaveLength(1);
    expect(posts[0]?.id).toBe('843372588');
    expect(posts[0]?.lang).toBe('en');
    expect(posts[0]?.contentElement.textContent).toContain('Raccoon for Friendica');
  });
});

describe('NodeBB adapter', () => {
  const doc = loadFixture('nodebb.html');
  it('detects as nodebb with nodebb button style', () => {
    const adapter = detectAdapter(doc);
    expect(adapter?.id).toBe('nodebb');
    expect(adapter?.buttonStyle).toBe('nodebb');
  });
  it('finds the post content and data-pid', () => {
    const posts = detectAdapter(doc)?.findPosts(doc) ?? [];
    expect(posts).toHaveLength(1);
    expect(posts[0]?.id).toBe('214506');
    expect(posts[0]?.contentElement.textContent).toContain('Storm and Rain alerts');
  });
});
