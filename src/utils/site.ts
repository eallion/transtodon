/**
 * Site-origin helpers.
 *
 * WebExtension match patterns (host permissions, content-script matches)
 * do not accept ports; a pattern like `http://localhost:3000/*` is
 * rejected. Sites are stored as full origins (so NodeInfo and display can
 * keep the port), but permission/match-pattern requests must strip it.
 */
export function matchPatternForOrigin(origin: string): string {
  try {
    const url = new URL(origin);
    return `${url.protocol}//${url.hostname}/*`;
  } catch {
    return `${origin.replace(/\/+$/, '')}/*`;
  }
}

/** Instances offered as one-click suggestions in the options page. */
export const SUGGESTED_SITES: readonly string[] = ['https://mastodon.social', 'https://e5n.cc'];

/**
 * Normalise user input ("mastodon.social", "https://e5n.cc/@user") to an
 * origin ("https://mastodon.social"). Returns null for non-http(s) or
 * malformed input.
 */
export function normalizeOrigin(input: string): string | null {
  const raw = input.trim();
  if (!raw) return null;
  const candidate = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    const url = new URL(candidate);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    if (!url.hostname || /[\s{}]/.test(url.hostname)) return null;
    if (
      !url.hostname.includes('.') &&
      url.hostname !== 'localhost' &&
      !url.hostname.startsWith('[')
    ) {
      return null;
    }
    return url.origin;
  } catch {
    return null;
  }
}

export interface ParsedSiteList {
  origins: string[];
  invalid: string[];
}

/** Parse a whitespace/comma/semicolon separated list of instance origins. */
export function parseSiteList(text: string): ParsedSiteList {
  const tokens = text
    .split(/[\s,;]+/)
    .map((token) => token.trim())
    .filter(Boolean);
  const origins: string[] = [];
  const invalid: string[] = [];
  for (const token of tokens) {
    const origin = normalizeOrigin(token);
    if (origin) {
      if (!origins.includes(origin)) origins.push(origin);
    } else {
      invalid.push(token);
    }
  }
  return { origins, invalid };
}

export interface ParsedSiteImport extends ParsedSiteList {
  disabledSites: string[];
}

function addOrigin(
  value: unknown,
  origins: string[],
  invalid: string[],
  disabledSites?: string[],
): void {
  if (typeof value === 'string') {
    const origin = normalizeOrigin(value);
    if (origin) {
      if (!origins.includes(origin)) origins.push(origin);
    } else if (value.trim()) {
      invalid.push(value.trim());
    }
    return;
  }
  if (typeof value === 'object' && value !== null) {
    const record = value as Record<string, unknown>;
    const raw = typeof record.origin === 'string' ? record.origin : record.url;
    if (typeof raw !== 'string') {
      invalid.push(JSON.stringify(value));
      return;
    }
    const origin = normalizeOrigin(raw);
    if (!origin) {
      invalid.push(raw);
      return;
    }
    if (!origins.includes(origin)) origins.push(origin);
    if (record.enabled === false && disabledSites && !disabledSites.includes(origin)) {
      disabledSites.push(origin);
    }
    return;
  }
  invalid.push(String(value));
}

/**
 * Parse an exported JSON file (`{ sites, disabledSites }` or an array of
 * origins/objects) or a plain-text list (one origin per line). Import is
 * additive; disabledSites only applies to origins present in the file.
 */
export function parseSiteImport(text: string): ParsedSiteImport {
  const trimmed = text.trim();
  if (!trimmed) return { origins: [], disabledSites: [], invalid: [] };
  const origins: string[] = [];
  const disabledSites: string[] = [];
  const invalid: string[] = [];
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        for (const item of parsed) addOrigin(item, origins, invalid, disabledSites);
      } else if (typeof parsed === 'object' && parsed !== null) {
        const record = parsed as Record<string, unknown>;
        if (Array.isArray(record.sites)) {
          for (const item of record.sites) addOrigin(item, origins, invalid, disabledSites);
        }
        if (Array.isArray(record.disabledSites)) {
          for (const item of record.disabledSites) {
            if (typeof item !== 'string') continue;
            const origin = normalizeOrigin(item);
            if (origin && origins.includes(origin) && !disabledSites.includes(origin)) {
              disabledSites.push(origin);
            }
          }
        }
      }
      return { origins, disabledSites, invalid };
    } catch {
      return { origins: [], disabledSites: [], invalid: [trimmed.slice(0, 80)] };
    }
  }
  const list = parseSiteList(trimmed);
  return { origins: list.origins, disabledSites: [], invalid: list.invalid };
}
