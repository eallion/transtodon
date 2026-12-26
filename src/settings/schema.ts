/**
 * Settings schema, defaults and sanitisation.
 *
 * Storage layering:
 * - `Settings`      -> browser sync storage (small, no secrets, browser-synced)
 * - `LocalSettings` -> local storage (API keys, server addresses, sites)
 *
 * Secrets must never be added to `Settings`.
 */

export const SCHEMA_VERSION = 1;

export const UI_LOCALES = [
  'zh-CN',
  'zh-TW',
  'en',
  'ja',
  'ko',
  'de',
  'fr',
  'es',
  'pt',
  'ru',
] as const;
export type UiLocale = (typeof UI_LOCALES)[number];
export type UiLanguage = 'auto' | UiLocale;
export type ButtonPosition = 'below' | 'above';
export type ButtonVisibility = 'language' | 'always';
export type PresentationMode = 'replace' | 'bilingual';
export type DecorationStyle = 'line' | 'background' | 'none';
export type EngineId = 'local' | 'server' | 'ai';
export type ServerProtocol = 'libretranslate';

export const BUTTON_POSITIONS: readonly ButtonPosition[] = ['below', 'above'];
export const BUTTON_VISIBILITY_MODES: readonly ButtonVisibility[] = ['language', 'always'];
export const ENGINE_IDS: readonly EngineId[] = ['local', 'server', 'ai'];

/** Languages offered in the options UI. Codes are BCP-47-ish. */
export const LANGUAGE_OPTIONS: readonly string[] = [
  'zh-CN',
  'zh-TW',
  'en',
  'ja',
  'ko',
  'de',
  'fr',
  'es',
  'pt',
  'it',
  'nl',
  'ru',
  'uk',
  'ar',
  'hi',
  'id',
  'vi',
  'th',
  'pl',
  'tr',
];

export interface Settings {
  schemaVersion: number;
  uiLanguage: UiLanguage;
  /** 'auto' = browser UI language. */
  targetLanguage: string;
  /** Languages the user understands; no translate button is shown for them. */
  knownLanguages: string[];
  buttonPosition: ButtonPosition;
  buttonVisibility: ButtonVisibility;
  /** Always show the extension's post translate button, even when the instance has its own. */
  forcePluginTranslation: boolean;
  presentationMode: PresentationMode;
  decorationStyle: DecorationStyle;
  /** Engine fallback order. */
  engineOrder: EngineId[];
  autoTranslate: boolean;
  autoTranslateShortOnly: boolean;
  autoTranslateConcurrency: number;
  translateCw: boolean;
  translatePoll: boolean;
  translateAlt: boolean;
  translateProfileBio: boolean;
  translateAboutPage: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  schemaVersion: SCHEMA_VERSION,
  uiLanguage: 'auto',
  targetLanguage: 'auto',
  knownLanguages: [],
  buttonPosition: 'below',
  buttonVisibility: 'language',
  forcePluginTranslation: false,
  presentationMode: 'replace',
  decorationStyle: 'line',
  engineOrder: ['local', 'server', 'ai'],
  autoTranslate: false,
  autoTranslateShortOnly: false,
  autoTranslateConcurrency: 2,
  translateCw: true,
  translatePoll: true,
  translateAlt: true,
  translateProfileBio: true,
  translateAboutPage: true,
};

export interface ServerConfig {
  protocol: ServerProtocol;
  baseUrl: string;
  apiKey: string;
}

export interface AiConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
}

/** Cached NodeInfo result for an instance origin. */
export interface InstanceInfo {
  origin: string;
  software: string;
  version: string;
  isFediverse: boolean;
  checkedAt: number;
}

export interface LocalSettings {
  schemaVersion: number;
  /** Authorized instance origins, e.g. "https://mastodon.social". */
  sites: string[];
  /** Origins the user disabled translation on (subset of sites). */
  disabledSites: string[];
  server: ServerConfig;
  ai: AiConfig;
  /** NodeInfo cache keyed by origin. */
  instances: Record<string, InstanceInfo>;
}

export const DEFAULT_LOCAL_SETTINGS: LocalSettings = {
  schemaVersion: SCHEMA_VERSION,
  sites: [],
  disabledSites: [],
  server: {
    protocol: 'libretranslate',
    baseUrl: '',
    apiKey: '',
  },
  ai: {
    baseUrl: '',
    apiKey: '',
    model: '',
  },
  instances: {},
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function pickEnum<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

function pickBool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function pickString(value: unknown, fallback: string): string {
  return typeof value === 'string' ? value : fallback;
}

function pickStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  for (const item of value) {
    if (typeof item === 'string' && item.trim() !== '') seen.add(item.trim());
  }
  return [...seen];
}

function pickEngineOrder(value: unknown): EngineId[] {
  const picked = pickStringArray(value).filter((id): id is EngineId =>
    (ENGINE_IDS as readonly string[]).includes(id),
  );
  // Keep every engine exactly once so the fallback chain is always complete.
  for (const id of ENGINE_IDS) {
    if (!picked.includes(id)) picked.push(id);
  }
  return picked;
}

function pickInstances(value: unknown): Record<string, InstanceInfo> {
  if (!isRecord(value)) return {};
  const out: Record<string, InstanceInfo> = {};
  for (const [origin, raw] of Object.entries(value)) {
    if (!isRecord(raw)) continue;
    out[origin] = {
      origin,
      software: pickString(raw.software, ''),
      version: pickString(raw.version, ''),
      isFediverse: pickBool(raw.isFediverse, false),
      checkedAt: typeof raw.checkedAt === 'number' ? raw.checkedAt : 0,
    };
  }
  return out;
}

/**
 * Merge an unknown stored/imported value over the defaults, dropping
 * anything invalid. Never throws; unknown keys are discarded so secrets
 * cannot leak into the sync layer via a crafted value.
 */
export function sanitizeSettings(value: unknown): Settings {
  const raw = isRecord(value) ? value : {};
  const concurrency =
    typeof raw.autoTranslateConcurrency === 'number' &&
    Number.isFinite(raw.autoTranslateConcurrency)
      ? Math.min(8, Math.max(1, Math.round(raw.autoTranslateConcurrency)))
      : DEFAULT_SETTINGS.autoTranslateConcurrency;
  return {
    schemaVersion: SCHEMA_VERSION,
    uiLanguage: pickEnum(raw.uiLanguage, ['auto', ...UI_LOCALES] as const, 'auto'),
    targetLanguage: pickString(raw.targetLanguage, 'auto') || 'auto',
    knownLanguages: pickStringArray(raw.knownLanguages),
    buttonPosition: pickEnum(raw.buttonPosition, BUTTON_POSITIONS, 'below'),
    buttonVisibility: pickEnum(raw.buttonVisibility, BUTTON_VISIBILITY_MODES, 'language'),
    forcePluginTranslation: pickBool(raw.forcePluginTranslation, false),
    presentationMode: pickEnum(raw.presentationMode, ['replace', 'bilingual'] as const, 'replace'),
    decorationStyle: pickEnum(raw.decorationStyle, ['line', 'background', 'none'] as const, 'line'),
    engineOrder: pickEngineOrder(raw.engineOrder),
    autoTranslate: pickBool(raw.autoTranslate, false),
    autoTranslateShortOnly: pickBool(raw.autoTranslateShortOnly, false),
    autoTranslateConcurrency: concurrency,
    translateCw: pickBool(raw.translateCw, true),
    translatePoll: pickBool(raw.translatePoll, true),
    translateAlt: pickBool(raw.translateAlt, true),
    translateProfileBio: pickBool(raw.translateProfileBio, true),
    translateAboutPage: pickBool(raw.translateAboutPage, true),
  };
}

export function sanitizeLocalSettings(value: unknown): LocalSettings {
  const raw = isRecord(value) ? value : {};
  const server = isRecord(raw.server) ? raw.server : {};
  const ai = isRecord(raw.ai) ? raw.ai : {};
  return {
    schemaVersion: SCHEMA_VERSION,
    sites: pickStringArray(raw.sites),
    disabledSites: pickStringArray(raw.disabledSites),
    server: {
      protocol: pickEnum(server.protocol, ['libretranslate'] as const, 'libretranslate'),
      baseUrl: pickString(server.baseUrl, ''),
      apiKey: pickString(server.apiKey, ''),
    },
    ai: {
      baseUrl: pickString(ai.baseUrl, ''),
      apiKey: pickString(ai.apiKey, ''),
      model: pickString(ai.model, ''),
    },
    instances: pickInstances(raw.instances),
  };
}
