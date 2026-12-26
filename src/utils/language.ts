/**
 * Language code helpers and detection.
 *
 * Mastodon `lang` attributes are typically ISO 639-1 ("en", "zh-CN", "ja").
 * Chrome's Translator API expects BCP-47 and treats bare "zh" as Simplified
 * Chinese in practice, but we normalise explicitly to avoid surprises.
 * When a post carries no `lang` attribute we detect with `franc` (mature
 * trigram-based detector) and map its ISO 639-3 codes to BCP-47 primary
 * subtags.
 */
import { franc } from 'franc';
import { LANGUAGE_OPTIONS } from '../settings/schema';

/** Primary subtag, lower-cased: "zh-CN" -> "zh", "en-US" -> "en". */
export function primarySubtag(code: string): string {
  return code.trim().toLowerCase().split(/[-_]/)[0] ?? '';
}

/** Normalise a code for the Chrome Translator / Language Detector APIs. */
export function normalizeForTranslator(code: string): string {
  const trimmed = code.trim();
  const lower = trimmed.toLowerCase();
  if (lower === 'zh' || lower === 'zh-cn' || lower === 'zh-sg' || lower === 'zh-hans') {
    return 'zh-Hans';
  }
  if (lower === 'zh-tw' || lower === 'zh-hk' || lower === 'zh-mo' || lower === 'zh-hant') {
    return 'zh-Hant';
  }
  // Keep region for other languages only when it is meaningful to Chrome;
  // primary subtag is accepted for all supported languages.
  return primarySubtag(trimmed) || trimmed;
}

/**
 * Whether two codes refer to the same language for the purpose of hiding
 * the translate button. Simplified vs Traditional Chinese count as
 * different (users often want zh-Hant -> zh-Hans translation).
 */
export function sameLanguage(a: string, b: string): boolean {
  const na = normalizeForTranslator(a);
  const nb = normalizeForTranslator(b);
  if (na === nb) return true;
  return primarySubtag(na) === primarySubtag(nb) && primarySubtag(na) !== 'zh';
}

/**
 * Whether a translate button should be shown for a post.
 *
 * Mastodon's official translate button is only rendered when the status
 * language is supported as a source for the viewer's UI language; when
 * the status language matches the viewer's language (or a language the
 * user marked as known), no button is shown. We apply that rule to the
 * declared `lang` attribute first, and also to the content-detected
 * language so a mistagged post (e.g. `lang="zh"` with English text) is
 * not offered a no-op translation when the viewer already reads it.
 */
export function needsTranslateButton(
  declaredLang: string | null,
  effectiveLang: string | null,
  targetLanguage: string,
  knownLanguages: readonly string[] = [],
  forceShow = false,
): boolean {
  if (forceShow) return true;
  const matchesViewer = (lang: string): boolean =>
    sameLanguage(lang, targetLanguage) || knownLanguages.some((known) => sameLanguage(lang, known));
  if (declaredLang && matchesViewer(declaredLang)) return false;
  if (effectiveLang && matchesViewer(effectiveLang)) return false;
  return true;
}

/** Resolve the effective target language from the setting. */
export function resolveTargetLanguage(setting: string, browserLanguage?: string): string {
  if (setting && setting !== 'auto') return setting;
  return browserLanguage ?? globalThis.navigator?.language ?? 'en';
}

/** Human-readable language name in the given UI locale, e.g. "英语". */
export function languageDisplayName(code: string, locale: string): string {
  try {
    const names = new Intl.DisplayNames([locale], { type: 'language' });
    return names.of(code) ?? code;
  } catch {
    return code;
  }
}

/** ISO 639-3 (franc output) -> BCP-47 primary subtag. */
const ISO639_3_TO_BCP47: Record<string, string> = {
  afr: 'af',
  amh: 'am',
  ara: 'ar',
  arb: 'ar',
  aze: 'az',
  bel: 'be',
  ben: 'bn',
  bos: 'bs',
  bul: 'bg',
  cat: 'ca',
  ces: 'cs',
  cmn: 'zh',
  cym: 'cy',
  dan: 'da',
  deu: 'de',
  ell: 'el',
  eng: 'en',
  est: 'et',
  eus: 'eu',
  fas: 'fa',
  pes: 'fa',
  fin: 'fi',
  fra: 'fr',
  glg: 'gl',
  guj: 'gu',
  heb: 'he',
  hin: 'hi',
  hrv: 'hr',
  hun: 'hu',
  hye: 'hy',
  ind: 'id',
  isl: 'is',
  ita: 'it',
  jpn: 'ja',
  kan: 'kn',
  kat: 'ka',
  kaz: 'kk',
  khm: 'km',
  kir: 'ky',
  kor: 'ko',
  lao: 'lo',
  lav: 'lv',
  lit: 'lt',
  mal: 'ml',
  mar: 'mr',
  mkd: 'mk',
  mon: 'mn',
  msa: 'ms',
  zsm: 'ms',
  mya: 'my',
  nep: 'ne',
  nld: 'nl',
  nor: 'no',
  nob: 'nb',
  nno: 'nn',
  pan: 'pa',
  pol: 'pl',
  por: 'pt',
  ron: 'ro',
  rus: 'ru',
  sin: 'si',
  slk: 'sk',
  slv: 'sl',
  som: 'so',
  spa: 'es',
  sqi: 'sq',
  srp: 'sr',
  swa: 'sw',
  swe: 'sv',
  tam: 'ta',
  tel: 'te',
  tgk: 'tg',
  tha: 'th',
  tuk: 'tk',
  tur: 'tr',
  ukr: 'uk',
  urd: 'ur',
  uzb: 'uz',
  vie: 'vi',
  yid: 'yi',
  yor: 'yo',
  zho: 'zh',
  zul: 'zu',
};

const SUPPORTED_FRANC = [
  'eng',
  'fra',
  'deu',
  'spa',
  'por',
  'ita',
  'nld',
  'jpn',
  'cmn',
  'zho',
  'kor',
  'rus',
  'ukr',
  'arb',
  'ara',
  'hin',
  'ind',
  'vie',
  'tha',
  'pol',
  'tur',
];

// Short bios are hard for trigram models (e.g. "Writer. Director." is
// misread as German, and a standalone "I" pulls English toward Catalan).
// Common English/Dutch function and bio words give a cheap tie-breaker.
const ENGLISH_HINTS = new Set(
  (
    'a about account addict administrator after all also am an and are as at based be been ' +
    'before being best better bike biology born both build building built by can child children ' +
    'climber code coffee communities community computer conductor connect consultant cook cooking ' +
    'could created creating creator cycling dad day decentralized design designer developer ' +
    'different director dogs earth editor engineer enthusiast every expert family father ' +
    'favorite few follow foodie founder free french friend gardening geek general-purpose ' +
    'good great hacker hardware has have helping here high history hobby human husband i ' +
    'important in integration interested into is it its kid kids learner learning life like ' +
    'listen little living long love maker making man many math media mission more most mother ' +
    'music musician nature new news next no non-profit not of old on online open operator ' +
    'organization other our out over parent people person philosophy photographer photography ' +
    'physics platform playing politics powered primary professional project reading relaxing ' +
    'research researcher revolutionary rock runner running saxophonist science scientist ' +
    'server servers sharing social socialist software some source student stuff system ' +
    'teacher teaching tech technical than that the their them then there these they things ' +
    'this those thriving time to travel traveler traveling two updates user users very ' +
    'was way we well were what when where which who why will with woman work working world ' +
    'would writer writing year you your'
  ).split(' '),
);

const DUTCH_HINTS = new Set(
  (
    'al alle als andere bij daar dan dat deze die dit een elke er geen haar heb het hier hij ' +
    'hoe hun ik in is je jouw jullie kan maar meer meest met mijn naar niet nog om ons onze ' +
    'ook op sommige te uit van veel voor waar waarom wat wel wanneer wie wij zijn zij'
  ).split(' '),
);

function hintScore(sample: string, hints: ReadonlySet<string>): number {
  let score = 0;
  for (const match of sample.matchAll(/\p{L}[\p{L}'-]*/gu)) {
    if (hints.has(match[0].toLowerCase())) score += 1;
  }
  return score;
}

function francLanguage(sample: string): string | null {
  const code = franc(sample, { minLength: 3 });
  if (code !== 'und') {
    const mapped = ISO639_3_TO_BCP47[code];
    if (mapped) return mapped;
  }
  const fallback = franc(sample, { minLength: 3, only: SUPPORTED_FRANC });
  if (fallback === 'und') return null;
  return ISO639_3_TO_BCP47[fallback] ?? null;
}

/**
 * Detect the language of `text`. Kana/Hangul/CJK script heuristics run
 * before franc so mixed Latin + Japanese/Chinese/Korean posts (common on
 * the fediverse, where a link or product name can dominate the character
 * count) are not misclassified as English. Short Latin bios get a
 * function-word tie-breaker before franc. Returns a BCP-47 primary
 * subtag (e.g. "en", "zh", "ja") or null.
 */
export function detectLanguage(text: string): string | null {
  const sample = text.trim();
  if (sample.length < 2) return null;
  const letters = (sample.match(/\p{L}/gu) ?? []).length;
  if (letters > 0) {
    const kana = (sample.match(/[\u3040-\u30ff\u31f0-\u31ff\uff66-\uff9d]/g) ?? []).length;
    const hangul = (sample.match(/[\u1100-\u11ff\u3130-\u318f\uac00-\ud7af]/g) ?? []).length;
    const cjk = (sample.match(/[\u4e00-\u9fff]/g) ?? []).length;
    if (kana >= 2 && (kana + cjk) / letters >= 0.1) return 'ja';
    if (hangul >= 2 && hangul / letters >= 0.1) return 'ko';
    if (cjk >= 3 && kana === 0 && cjk / letters >= 0.1) return 'zh';
    const latin = (sample.match(/[A-Za-z]/g) ?? []).length;
    if (sample.length <= 600 && latin / letters >= 0.8) {
      const english = hintScore(sample, ENGLISH_HINTS);
      const dutch = hintScore(sample, DUTCH_HINTS);
      if (dutch >= 2 && dutch > english) return 'nl';
      if (english >= 2) return 'en';
    }
  }
  return francLanguage(sample);
}

export function isChineseLanguage(code: string): boolean {
  return primarySubtag(code) === 'zh';
}

/**
 * Resolve the language to use for a post. Posts are sometimes tagged
 * `zh`/`zh-*` while the actual text is mostly or entirely English (or
 * another language); in that case the declared tag would hide the
 * translate button for Chinese readers. When the declared language is
 * Chinese but the content is clearly not Chinese, prefer the detected
 * language so the post still gets a button and is translated from the
 * right source language.
 */
export function resolvePostLanguage(declared: string | null, text: string): string | null {
  if (!declared) return null;
  if (!isChineseLanguage(declared)) return declared;
  const sample = text.trim();
  if (sample.length < 2) return declared;
  const letters = (sample.match(/\p{L}/gu) ?? []).length;
  if (letters === 0) return declared;
  const kana = (sample.match(/[\u3040-\u30ff\u31f0-\u31ff\uff66-\uff9d]/g) ?? []).length;
  const hangul = (sample.match(/[\u1100-\u11ff\u3130-\u318f\uac00-\ud7af]/g) ?? []).length;
  if (kana >= 2 || hangul >= 2) {
    const detected = detectLanguage(sample);
    if (detected && !isChineseLanguage(detected)) return detected;
  }
  const cjk = (sample.match(/[\u4e00-\u9fff]/g) ?? []).length;
  const latin = (sample.match(/[A-Za-z]/g) ?? []).length;
  if (latin >= 4 && cjk / (cjk + latin) < 0.3) {
    // Short mixed text is unreliable for franc; when Latin dominates and
    // there are only a few Chinese characters, English is the safer guess.
    if (cjk > 0 && latin < 20) return 'en';
    const code = franc(sample, { minLength: 3 });
    const detected = code === 'und' ? null : (ISO639_3_TO_BCP47[code] ?? null);
    if (detected && !isChineseLanguage(detected)) {
      const primary = primarySubtag(detected);
      if (LANGUAGE_OPTIONS.some((option) => primarySubtag(option) === primary)) return detected;
      return 'en';
    }
    if (cjk === 0) return 'en';
  }
  return declared;
}
