import {
  detectLanguage,
  needsTranslateButton,
  normalizeForTranslator,
  primarySubtag,
  resolvePostLanguage,
  resolveTargetLanguage,
  sameLanguage,
} from '../../src/utils/language';
import { resolveLocale, t } from '../../src/i18n';

describe('language utils', () => {
  it('extracts primary subtag', () => {
    expect(primarySubtag('zh-CN')).toBe('zh');
    expect(primarySubtag('en_US')).toBe('en');
  });

  it('normalises Chinese variants for the Translator API', () => {
    expect(normalizeForTranslator('zh')).toBe('zh-Hans');
    expect(normalizeForTranslator('zh-CN')).toBe('zh-Hans');
    expect(normalizeForTranslator('zh-TW')).toBe('zh-Hant');
    expect(normalizeForTranslator('en-US')).toBe('en');
  });

  it('sameLanguage treats regions as same but Hans/Hant as different', () => {
    expect(sameLanguage('en', 'en-GB')).toBe(true);
    expect(sameLanguage('zh-CN', 'zh')).toBe(true);
    expect(sameLanguage('zh-TW', 'zh-CN')).toBe(false);
    expect(sameLanguage('ja', 'zh-CN')).toBe(false);
  });

  it('resolves target language auto from browser', () => {
    expect(resolveTargetLanguage('auto', 'zh-CN')).toBe('zh-CN');
    expect(resolveTargetLanguage('ja', 'zh-CN')).toBe('ja');
  });

  it('detects languages with franc and maps ISO 639-3 to BCP-47', () => {
    expect(detectLanguage('Hello world, this is a test of language detection.')).toBe('en');
    expect(detectLanguage('你好，世界！这是一个中文句子。')).toBe('zh');
    expect(detectLanguage('こんにちは、これは日本語の文章です。')).toBe('ja');
    expect(detectLanguage('Bonjour tout le monde, ceci est un test.')).toBe('fr');
    expect(detectLanguage('Guten Tag, das ist ein Test.')).toBe('de');
    expect(detectLanguage('')).toBeNull();
    expect(detectLanguage('a')).toBeNull();
  });

  it('overrides a Chinese tag when the content is mostly or entirely English', () => {
    expect(
      resolvePostLanguage('zh-CN', 'This is an English post with a few Chinese words 你好'),
    ).toBe('en');
    expect(resolvePostLanguage('zh', 'Hello world, this is all English.')).toBe('en');
    expect(resolvePostLanguage('zh', 'Hello')).toBe('en');
    expect(
      resolvePostLanguage(
        'zh-CN',
        '今天天气很好，we went to the park and had a great time with friends.',
      ),
    ).toBe('en');
    expect(resolvePostLanguage('zh-CN', '今天天气很好，我们去公园散步吧。')).toBe('zh-CN');
    expect(resolvePostLanguage('zh', 'こんにちは、これは日本語の投稿です。')).toBe('ja');
    expect(resolvePostLanguage('en', 'Hello world')).toBe('en');
    expect(resolvePostLanguage(null, 'Hello world')).toBeNull();
  });

  it('applies Mastodon-style visibility: hide when declared or detected language matches viewer', () => {
    expect(needsTranslateButton('en', 'en', 'zh-CN')).toBe(true);
    expect(needsTranslateButton('zh-CN', 'zh-CN', 'zh-CN')).toBe(false);
    expect(needsTranslateButton('zh', 'zh', 'zh-CN')).toBe(false);
    expect(needsTranslateButton('zh-TW', 'zh-TW', 'zh-CN')).toBe(true);
    expect(needsTranslateButton('en', 'en', 'en-US')).toBe(false);
    expect(needsTranslateButton('ja', 'ja', 'zh-CN', ['ja'])).toBe(false);
    expect(needsTranslateButton(null, null, 'zh-CN')).toBe(true);
    expect(needsTranslateButton(null, 'zh', 'zh-CN')).toBe(false);
    // Mistagged zh post with English content: hidden for zh/en viewers, shown for ja.
    expect(needsTranslateButton('zh', 'en', 'zh-CN')).toBe(false);
    expect(needsTranslateButton('zh', 'en', 'en')).toBe(false);
    expect(needsTranslateButton('zh', 'en', 'ja')).toBe(true);
    // Global force-show bypasses language/known-language hiding.
    expect(needsTranslateButton('zh-CN', 'zh-CN', 'zh-CN', [], true)).toBe(true);
    expect(needsTranslateButton('ja', 'ja', 'zh-CN', ['ja'], true)).toBe(true);
  });

  it('detects mixed Latin + Japanese/Chinese/Korean posts by script', () => {
    expect(
      detectLanguage(
        'Pinky.st https://pinky.st/ #Misskey 2026.12.0 ユーザ数: 6 ノート数: 22854 Mammut for Mastodon instances https://mammut.cyou/ #Mastodon 5.0.4 ユーザ数: 7',
      ),
    ).toBe('ja');
    expect(detectLanguage('中文测试 with some English words mixed in here')).toBe('zh');
    expect(detectLanguage('안녕하세요 반갑습니다')).toBe('ko');
    expect(
      detectLanguage(
        'Epicurean Revolutionary Libertarian Socialist I make FOSS things: AI Horde Fediseer Pythörhead Lucid Creations wiki-user: db0',
      ),
    ).toBe('en');
    expect(detectLanguage('Writer. Director. Aretologist.')).toBe('en');
    expect(detectLanguage('A general-purpose platform managed by Framasoft.')).toBe('en');
    expect(detectLanguage('Olá, isto é um teste.')).toBe('pt');
    expect(detectLanguage('Hallo, dit is een test.')).toBe('nl');
  });
});

describe('i18n', () => {
  it('resolves locale from setting then browser across ten locales', () => {
    expect(resolveLocale('en', 'zh-CN')).toBe('en');
    expect(resolveLocale('auto', 'zh-TW')).toBe('zh-TW');
    expect(resolveLocale('auto', 'zh-HK')).toBe('zh-TW');
    expect(resolveLocale('auto', 'zh-CN')).toBe('zh-CN');
    expect(resolveLocale('auto', 'ja-JP')).toBe('ja');
    expect(resolveLocale('auto', 'ko-KR')).toBe('ko');
    expect(resolveLocale('auto', 'de-DE')).toBe('de');
    expect(resolveLocale('auto', 'fr-FR')).toBe('fr');
    expect(resolveLocale('auto', 'es-ES')).toBe('es');
    expect(resolveLocale('auto', 'pt-BR')).toBe('pt');
    expect(resolveLocale('auto', 'ru-RU')).toBe('ru');
    expect(resolveLocale('auto', 'sv-SE')).toBe('en');
    expect(resolveLocale('ja', 'zh-CN')).toBe('ja');
  });

  it('interpolates variables', () => {
    expect(t('zh-CN', 'downloadingModel', { percent: 42 })).toContain('42%');
    expect(t('en', 'translate')).toBe('Translate');
  });
});
