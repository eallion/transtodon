import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { detectAdapter } from '../../src/adapters/index';
import { findMastodonPosts } from '../../src/adapters/mastodon';
import { findCwElement, findPollOptionElements } from '../../src/adapters/structure';

function loadFixture(name: string): void {
  const html = readFileSync(join(process.cwd(), 'tests', 'fixtures', name), 'utf8');
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  document.body.innerHTML = parsed.body.innerHTML;
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('real Mastodon v5 DOM (captured 2026-12-25 from mastodon.social 5.0.4)', () => {
  beforeEach(() => loadFixture('mastodon-v5-real.html'));

  it('finds one post per status despite the outer/inner nested <article> wrapper', () => {
    const posts = findMastodonPosts(document);
    expect(posts).toHaveLength(1);
    const post = posts[0];
    expect(post?.id).toBe('117847006054206956');
    expect(post?.lang).toBe('zh');
    expect(post?.contentElement.textContent).toContain('很久以来一直很困扰这个问题');
    expect(post?.contentElement.querySelectorAll('p').length).toBeGreaterThan(1);
    expect(post?.officialButton).toBeNull();
  });

  it('finds the poll options and action bar structurally', () => {
    const post = findMastodonPosts(document)[0];
    expect(post?.pollOptionElements).toHaveLength(4);
    expect(post?.pollOptionElements[0]?.textContent).toContain('和人绝交时，会告知对方原因');
    expect(post?.pollOptionElements[0]?.querySelector('[role="checkbox"]')).not.toBeNull();
    expect(post?.actionBarElement).not.toBeNull();
    expect(post?.actionBarElement?.querySelectorAll('button').length).toBeGreaterThanOrEqual(2);
  });

  it('detects the Mastodon adapter', () => {
    expect(detectAdapter(document)?.id).toBe('mastodon-v5');
  });
});

describe('real Mastodon v4 DOM (captured 2026-12-25 from hachyderm.io 4.7.10)', () => {
  beforeEach(() => loadFixture('mastodon-v4-real.html'));

  it('finds the post, content and action bar', () => {
    const posts = findMastodonPosts(document);
    expect(posts).toHaveLength(1);
    const post = posts[0];
    expect(post?.id).toBe('117847177790007031');
    expect(post?.lang).toBe('en');
    expect(post?.contentElement.textContent).toContain('Muppets');
    expect(post?.actionBarElement).not.toBeNull();
    expect(post?.actionBarElement?.querySelectorAll('button').length).toBeGreaterThanOrEqual(2);
  });
});

describe('CW and poll structural variants', () => {
  it('finds Mastodon v5 Callout CW text (aria-controls + toggle button)', () => {
    document.body.innerHTML = `
      <article data-id="1">
        <div aria-controls="cw-body">
          <div><span>Food photo inside</span></div>
          <div><button type="button">Show post</button></div>
        </div>
        <div id="cw-body" lang="en"><p>Body text here</p></div>
      </article>`;
    const article = document.querySelector('article') as Element;
    const content = article.querySelector('[lang="en"]') as Element;
    const cw = findCwElement(article, content);
    expect(cw?.textContent).toBe('Food photo inside');
  });

  it('finds poll options that use role=radio without an <input>', () => {
    document.body.innerHTML = `
      <article data-id="2">
        <div lang="en"><p>Pick one</p></div>
        <ul>
          <li><label><span role="radio" aria-checked="false"></span><div>Option A</div></label></li>
          <li><label><span role="radio" aria-checked="false"></span><div>Option B</div></label></li>
        </ul>
      </article>`;
    const article = document.querySelector('article') as Element;
    const content = article.querySelector('[lang="en"]') as Element;
    const options = findPollOptionElements(article, content);
    expect(options).toHaveLength(2);
    expect(options[0]?.textContent).toContain('Option A');
  });
});
