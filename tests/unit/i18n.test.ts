import { LOCALE_LABELS, LOCALES, resolveLocale, t } from '../../src/i18n';
import { zhCN } from '../../src/i18n/locales/zh-CN';

describe('i18n locales', () => {
  it('ships ten locales with native labels', () => {
    expect(LOCALES).toHaveLength(10);
    expect(Object.keys(LOCALE_LABELS)).toEqual([...LOCALES]);
    for (const locale of LOCALES) {
      expect(LOCALE_LABELS[locale].length).toBeGreaterThan(0);
    }
  });

  it('has a non-empty translation for every key in every locale', () => {
    const keys = Object.keys(zhCN) as Array<keyof typeof zhCN>;
    for (const locale of LOCALES) {
      for (const key of keys) {
        expect(t(locale, key), `${locale}.${key}`).not.toBe('');
      }
    }
  });

  it('interpolates variables in every locale', () => {
    for (const locale of LOCALES) {
      expect(t(locale, 'downloadingModel', { percent: 42 })).toContain('42%');
      expect(t(locale, 'sitesBatchAdded', { count: 3 })).toContain('3');
    }
  });

  it('resolves explicit and browser locales', () => {
    expect(resolveLocale('ja', 'zh-CN')).toBe('ja');
    expect(resolveLocale('auto', 'zh-Hant-TW')).toBe('zh-TW');
    expect(resolveLocale('auto', 'pt-BR')).toBe('pt');
    expect(resolveLocale('auto', 'ru')).toBe('ru');
    expect(resolveLocale('auto', 'nl-NL')).toBe('en');
  });
});
