/**
 * i18n: 10 UI locales, no hardcoded UI strings.
 * Locale resolution: explicit setting wins, otherwise browser language.
 */
import { UI_LOCALES, type UiLanguage, type UiLocale } from '../settings/schema';
import { de } from './locales/de';
import { en } from './locales/en';
import { es } from './locales/es';
import { fr } from './locales/fr';
import { ja } from './locales/ja';
import { ko } from './locales/ko';
import { pt } from './locales/pt';
import { ru } from './locales/ru';
import { zhCN, type MessageKey } from './locales/zh-CN';
import { zhTW } from './locales/zh-TW';

export type Locale = UiLocale;
export type { MessageKey };

export const LOCALES: readonly Locale[] = UI_LOCALES;

/** Native language names for the UI language selector. */
export const LOCALE_LABELS: Record<Locale, string> = {
  'zh-CN': '简体中文',
  'zh-TW': '繁體中文',
  en: 'English',
  ja: '日本語',
  ko: '한국어',
  de: 'Deutsch',
  fr: 'Français',
  es: 'Español',
  pt: 'Português',
  ru: 'Русский',
};

const MESSAGES: Record<Locale, Record<MessageKey, string>> = {
  'zh-CN': zhCN,
  'zh-TW': zhTW,
  en,
  ja,
  ko,
  de,
  fr,
  es,
  pt,
  ru,
};

function matchLocale(language: string): Locale {
  const lower = language.trim().toLowerCase().replace(/_/g, '-');
  if (lower.startsWith('zh')) {
    if (/^zh-(tw|hk|mo|hant)/.test(lower)) return 'zh-TW';
    return 'zh-CN';
  }
  const primary = lower.split('-')[0] ?? '';
  if ((LOCALES as readonly string[]).includes(primary)) return primary as Locale;
  return 'en';
}

export function resolveLocale(setting: UiLanguage, browserLanguage?: string): Locale {
  if (setting !== 'auto' && (LOCALES as readonly string[]).includes(setting)) {
    return setting as Locale;
  }
  return matchLocale(browserLanguage ?? globalThis.navigator?.language ?? 'en');
}

export function t(
  locale: Locale,
  key: MessageKey,
  vars: Record<string, string | number> = {},
): string {
  const template = MESSAGES[locale]?.[key] ?? MESSAGES.en[key] ?? key;
  return template.replace(/\{(\w+)\}/g, (_match, name: string) => String(vars[name] ?? ''));
}
