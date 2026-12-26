import { protectElement, protectPlainText } from '../../src/utils/placeholder';

function element(html: string): Element {
  const div = document.createElement('div');
  div.innerHTML = html;
  return div;
}

describe('placeholder protection (stage 3)', () => {
  it('protects mention/hashtag/URL links and custom emoji, restores them', () => {
    const p = element(
      'Lunch with <a href="/@bob" translate="no">@bob</a> was great ' +
        '<a href="/tags/food">#food</a> see <a href="https://example.com/menu">example.com/menu</a> ' +
        '<img src="/emoji/blobcat.png" alt=":blobcat:"> yummy',
    );
    const protectedText = protectElement(p);
    expect(protectedText.text).not.toContain('@bob');
    expect(protectedText.text).not.toContain('#food');
    expect(protectedText.text).not.toContain('example.com');
    expect(protectedText.nodes).toHaveLength(4);

    const restored = protectedText.restore(`译:${protectedText.text}`);
    expect(restored.ok).toBe(true);
    expect(restored.value).toContain('<a href="/@bob" translate="no">@bob</a>');
    expect(restored.value).toContain('<a href="/tags/food">#food</a>');
    expect(restored.value).toContain('href="https://example.com/menu"');
    expect(restored.value).toContain('alt=":blobcat:"');
  });

  it('protects code, <br> and translate="no" elements', () => {
    const p = element('Run <code>npm test</code> now<br>then <span translate="no">ProxiHub</span>');
    const protectedText = protectElement(p);
    expect(protectedText.text).not.toContain('npm test');
    expect(protectedText.text).not.toContain('ProxiHub');
    const restored = protectedText.restore(protectedText.text);
    expect(restored.ok).toBe(true);
    expect(restored.value).toContain('<code>npm test</code>');
    expect(restored.value).toContain('<br>');
    expect(restored.value).toContain('ProxiHub');
  });

  it('protects bare URLs, mentions and hashtags in plain text', () => {
    const protectedText = protectPlainText('Hi @alice check https://example.com/x. #news');
    expect(protectedText.text).not.toContain('@alice');
    expect(protectedText.text).not.toContain('example.com');
    expect(protectedText.text).not.toContain('#news');
    const restored = protectedText.restore(`译 ${protectedText.text}`);
    expect(restored.ok).toBe(true);
    expect(restored.value).toContain('@alice');
    expect(restored.value).toContain('https://example.com/x');
    expect(restored.value).toContain('#news');
  });

  it('escapes engine output and appends nodes whose token was dropped', () => {
    const p = element('Hi <a href="/@bob">@bob</a>');
    const protectedText = protectElement(p);
    const restored = protectedText.restore('<script>alert(1)</script> 你好');
    expect(restored.ok).toBe(false);
    expect(restored.value).not.toContain('<script>');
    expect(restored.value).toContain('&lt;script&gt;');
    expect(restored.value).toContain('<a href="/@bob">@bob</a>'); // appended, not lost
  });

  it('deduplicates repeated tokens', () => {
    const p = element('Hi <a href="/@bob">@bob</a>');
    const protectedText = protectElement(p);
    const restored = protectedText.restore('⟦0⟧ ⟦0⟧');
    expect(restored.ok).toBe(false);
    expect(restored.value.match(/<a /g)).toHaveLength(1);
  });

  it('builds HTML-mode input with escaped text and <x id="n"></x> tags', () => {
    const p = element('Fish & chips <a href="/@bob">@bob</a> <code>a < b</code>');
    const protectedText = protectElement(p);
    expect(protectedText.html).toContain('Fish &amp; chips');
    expect(protectedText.html).toContain('<x id="0"></x>');
    expect(protectedText.html).toContain('<x id="1"></x>');
    expect(protectedText.html).not.toContain('@bob');
    expect(protectedText.html).not.toContain('a < b');
    expect(protectedText.parts).toHaveLength(3);
  });

  it('restores HTML-mode output, decodes entities and keeps nodes safe', () => {
    const p = element('Fish & chips <a href="/@bob">@bob</a> <code>a < b</code>');
    const protectedText = protectElement(p);
    const restored = protectedText.restore(
      '鱼和薯条 <x id="0"></x> &lt;script&gt; <x id="1"></x>',
      'html',
    );
    expect(restored.ok).toBe(true);
    expect(restored.value).toContain('鱼和薯条');
    expect(restored.value).toContain('<a href="/@bob">@bob</a>');
    expect(restored.value).toContain('<code>a &lt; b</code>');
    expect(restored.value).not.toContain('<script>');
    expect(restored.value).toContain('&lt;script&gt;');
  });

  it('reports missing HTML tokens so the controller can fall back', () => {
    const p = element('Pinky.st <a href="/tags/Misskey">#Misskey</a> 2026');
    const protectedText = protectElement(p);
    const restored = protectedText.restore('平基.斯特 ⦦0⟧ 2026', 'html');
    expect(restored.ok).toBe(false);
    expect(restored.value).toContain('<a href="/tags/Misskey">#Misskey</a>');
  });

  it('keeps plain-text parts between protected nodes for fallback translation', () => {
    const protectedText = protectPlainText('Hi @alice check https://example.com/x. #news');
    expect(protectedText.parts).toEqual(['Hi ', ' check ', '. ', '']);
    expect(protectedText.nodes).toEqual(['@alice', 'https://example.com/x', '#news']);
  });
});
