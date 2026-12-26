import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { detectAdapter } from '../../src/adapters/index';
import { mediaAltText } from '../../src/adapters/structure';

function loadFixture(name: string): Document {
  const html = readFileSync(join(process.cwd(), 'tests', 'fixtures', name), 'utf8');
  return new DOMParser().parseFromString(html, 'text/html');
}

describe('glitch-soc fixture (synthetic)', () => {
  const doc = loadFixture('glitch.html');
  it('detects as glitch-soc via local-only fingerprint', () => {
    expect(detectAdapter(doc)?.id).toBe('glitch-soc');
  });
  it('finds the post with id/lang/action bar', () => {
    const posts = detectAdapter(doc)?.findPosts(doc) ?? [];
    expect(posts).toHaveLength(1);
    expect(posts[0]?.id).toBe('112233445566778811');
    expect(posts[0]?.lang).toBe('en');
    expect(posts[0]?.actionBarElement?.tagName).toBe('FOOTER');
  });
});

describe('akkoma/pleroma fixture (synthetic)', () => {
  const doc = loadFixture('akkoma.html');
  it('detects as akkoma-pleroma via /notice/ permalinks', () => {
    expect(detectAdapter(doc)?.id).toBe('akkoma-pleroma');
  });
  it('finds posts in plain divs, lang may be absent', () => {
    const posts = detectAdapter(doc)?.findPosts(doc) ?? [];
    expect(posts).toHaveLength(2);
    expect(posts[0]?.id).toBe('A1b2C3d4E5');
    expect(posts[0]?.lang).toBeNull();
    expect(posts[0]?.contentElement.textContent).toContain('Hello from Pleroma-FE');
    expect(posts[0]?.actionBarElement?.querySelectorAll('button')).toHaveLength(3);
    expect(posts[1]?.id).toBe('F6g7H8i9J0');
    expect(posts[1]?.lang).toBe('fr');
  });
});

describe('misskey/sharkey fixture (synthetic)', () => {
  const doc = loadFixture('misskey.html');
  it('detects as misskey-sharkey via /notes/ permalinks', () => {
    expect(detectAdapter(doc)?.id).toBe('misskey-sharkey');
  });
  it('finds notes, CW summary and action bar', () => {
    const posts = detectAdapter(doc)?.findPosts(doc) ?? [];
    expect(posts).toHaveLength(2);
    expect(posts[0]?.id).toBe('9aBcDeFgHi');
    expect(posts[0]?.contentElement.textContent).toContain('ミスキー');
    expect(posts[0]?.cwElement?.textContent).toContain('ネタバレ注意');
    expect(posts[0]?.actionBarElement?.querySelectorAll('button')).toHaveLength(3);
    expect(posts[1]?.id).toBe('8jKlMnOpQr');
    expect(posts[1]?.cwElement).toBeNull();
  });
});

describe('pixelfed fixture (synthetic)', () => {
  const doc = loadFixture('pixelfed.html');
  it('detects as pixelfed via /p/<user>/<id> permalink', () => {
    expect(detectAdapter(doc)?.id).toBe('pixelfed');
  });
  it('finds caption and media alt, excluding the avatar', () => {
    const posts = detectAdapter(doc)?.findPosts(doc) ?? [];
    expect(posts).toHaveLength(1);
    expect(posts[0]?.id).toBe('445566778899001122');
    expect(posts[0]?.contentElement.textContent).toContain('Sunset at the harbour');
    expect(posts[0]?.mediaElements).toHaveLength(1);
    expect(mediaAltText(posts[0]?.mediaElements[0] as Element)).toBe(
      'A red sunset over the harbour',
    );
  });
});

describe('mastodon stage-3 fixture extras', () => {
  const doc = loadFixture('mastodon-stage3.html');
  it('locates CW, poll options, media alt and action bar structurally', () => {
    const posts = detectAdapter(doc)?.findPosts(doc) ?? [];
    expect(posts).toHaveLength(1);
    expect(posts[0]?.cwElement?.textContent).toContain('Food photo inside');
    expect(posts[0]?.pollOptionElements).toHaveLength(2);
    expect(posts[0]?.mediaElements).toHaveLength(1); // emoji img in body excluded
    expect(mediaAltText(posts[0]?.mediaElements[0] as Element)).toContain('ramen');
    expect(posts[0]?.actionBarElement?.tagName).toBe('FOOTER');
  });
});
