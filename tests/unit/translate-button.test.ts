import { createTranslateButton } from '../../src/ui/translate-button';

describe('translate button UI', () => {
  it('renders a styled button at rest with a translate icon and per-software variant', () => {
    const button = createTranslateButton({
      document,
      label: '翻译',
      onClick: () => undefined,
      style: 'misskey',
      short: true,
    });
    expect(button.host.getAttribute('data-mt-style')).toBe('misskey');
    expect(button.host.getAttribute('data-mt-short')).toBe('true');
    const shadow = button.host.shadowRoot as ShadowRoot;
    const style = shadow.querySelector('style')?.textContent ?? '';
    expect(style).toContain('background: color-mix');
    expect(style).toContain('border: 1px solid');
    expect(style).toContain("content: '文A'");
    expect(style).toContain("data-mt-style='misskey'");
    expect(style).toContain('data-mt-short');
    expect(shadow.querySelector('button')?.textContent).toBe('翻译');
  });

  it('updates label, busy, attribution and status', () => {
    const button = createTranslateButton({ document, label: '翻译', onClick: () => undefined });
    const shadow = button.host.shadowRoot as ShadowRoot;
    const el = shadow.querySelector('button') as HTMLButtonElement;
    button.setLabel('显示原文');
    expect(el.textContent).toBe('显示原文');
    expect(el.getAttribute('aria-label')).toBe('显示原文');
    button.setBusy(true);
    expect(el.disabled).toBe(true);
    button.setAttribution('由本地模型翻译自英语');
    expect(shadow.querySelector('.attribution')?.textContent).toBe('由本地模型翻译自英语');
    button.setStatus('翻译失败');
    expect(shadow.querySelector('.status')?.textContent).toBe('翻译失败');
  });
});
