/**
 * Placeholder protection for inline nodes that must not be translated
 * (PLAN §1.3): mentions, hashtags, URLs, custom emoji, code and line
 * breaks. Before translation they are replaced by tokens so the engine
 * sees full sentence context; afterwards the original nodes are restored
 * into the translated text as HTML.
 *
 * Two token forms are produced:
 * - `text`: plain text with `⟦n⟧` tokens (engines without HTML support);
 * - `html`: HTML-escaped text with `<x id="n"></x>` tags, used with
 *   engines that support HTML input (bergamot HTML mode, LibreTranslate
 *   `format=html`, OpenAI-compatible chat models). Bergamot's plain-text
 *   tokenizer mangles rare Unicode brackets in some sentences, while its
 *   HTML mode preserves the placeholder tags reliably.
 *
 * `restore()` reports whether every token survived exactly once; the
 * controller falls back to translating the plain-text parts between
 * protected nodes separately when an engine drops or rewrites tokens.
 *
 * Protected, structurally (no class names):
 * - every <a> (mention / hashtag / URL links), <img> (custom emoji),
 *   <code>/<pre>, <br>, and any element with translate="no";
 * - bare URLs, @mentions and #hashtags inside plain text nodes.
 * Other inline elements (span/em/strong…) are transparent: their text is
 * translated, the formatting wrapper is dropped.
 */

export interface RestoreResult {
  /** Safe HTML (protectElement) or plain text (protectPlainText). */
  value: string;
  /** True when every placeholder token survived exactly once. */
  ok: boolean;
}

export interface ProtectedText {
  /** Plain text with ⟦n⟧ tokens, ready for plain-text engines. */
  text: string;
  /** Escaped HTML with <x id="n"></x> tags, ready for HTML engines. */
  html: string;
  /** Original HTML per token index. */
  nodes: string[];
  /** Plain text chunks between tokens (length = nodes.length + 1). */
  parts: string[];
  restore(translated: string, mode?: 'text' | 'html'): RestoreResult;
}

export interface ProtectedPlainText {
  /** Plain text with ⟦n⟧ tokens. */
  text: string;
  /** Original plain-text fragments per token index. */
  nodes: string[];
  /** Plain text chunks between tokens (length = nodes.length + 1). */
  parts: string[];
  restore(translated: string): RestoreResult;
}

const TOKEN = (index: number): string => `⟦${index}⟧`;
const TOKEN_PATTERN = /⟦(\d+)⟧/g;
const HTML_TOKEN = (index: number): string => `<x id="${index}"></x>`;
const HTML_TOKEN_PATTERN = /<x\s+id=["']?(\d+)["']?\s*(?:\/>|><\/x>)/g;
// Bare URL / mention / hashtag inside a text node. Trailing punctuation
// stays outside the protected span.
const BARE_PATTERN =
  /(https?:\/\/[^\s<>"']+|www\.[^\s<>"']+|@[A-Za-z0-9_]+(?:@[A-Za-z0-9.-]+)?|#[\p{L}\p{N}_]+)/gu;

export function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

/** Decode the small set of entities an HTML-mode engine may emit. */
function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, entity: string) => {
    const lower = entity.toLowerCase();
    switch (lower) {
      case 'amp':
        return '&';
      case 'lt':
        return '<';
      case 'gt':
        return '>';
      case 'quot':
        return '"';
      case 'apos':
        return "'";
      case 'nbsp':
        return ' ';
      default:
        break;
    }
    if (lower.startsWith('#x')) {
      const code = Number.parseInt(lower.slice(2), 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : whole;
    }
    if (lower.startsWith('#')) {
      const code = Number.parseInt(lower.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : whole;
    }
    return whole;
  });
}

function isProtectedElement(el: Element): boolean {
  const tag = el.tagName.toLowerCase();
  if (tag === 'a' || tag === 'img' || tag === 'code' || tag === 'pre' || tag === 'br') {
    return true;
  }
  return el.getAttribute('translate') === 'no';
}

function restoreTokens(
  translated: string,
  nodes: string[],
  mode: 'text' | 'html',
  escapeChunks: boolean,
): RestoreResult {
  const pattern = mode === 'html' ? HTML_TOKEN_PATTERN : TOKEN_PATTERN;
  const used = new Set<number>();
  let ok = true;
  const renderChunk = (chunk: string): string => {
    if (!escapeChunks) return chunk;
    return escapeHtml(mode === 'html' ? decodeEntities(chunk) : chunk);
  };
  let html = '';
  let last = 0;
  for (const match of translated.matchAll(pattern)) {
    const start = match.index ?? 0;
    html += renderChunk(translated.slice(last, start));
    const index = Number(match[1]);
    const original = nodes[index];
    if (original === undefined || used.has(index)) {
      ok = false;
    } else {
      used.add(index);
      html += original;
    }
    last = start + match[0].length;
  }
  html += renderChunk(translated.slice(last));
  // Engine dropped a token: append the missing node(s) at the end
  // rather than losing the mention/link entirely.
  nodes.forEach((original, index) => {
    if (!used.has(index)) {
      ok = false;
      html += ` ${original}`;
    }
  });
  return { value: html.trim(), ok };
}

export function protectElement(root: Element): ProtectedText {
  const nodes: string[] = [];
  const parts: string[] = [];
  let currentPart = '';
  let text = '';
  let html = '';

  const pushText = (value: string): void => {
    text += value;
    html += escapeHtml(value);
    currentPart += value;
  };

  const pushProtectedHtml = (original: string): void => {
    const index = nodes.length;
    text += TOKEN(index);
    html += HTML_TOKEN(index);
    nodes.push(original);
    parts.push(currentPart);
    currentPart = '';
  };

  const walkText = (value: string): void => {
    let last = 0;
    for (const match of value.matchAll(BARE_PATTERN)) {
      const start = match.index ?? 0;
      let raw = match[0];
      // Keep trailing sentence punctuation out of URLs/mentions.
      const trailing = raw.match(/[.,;:!?。，；：！？、)）\]]+$/)?.[0] ?? '';
      if (trailing && !raw.startsWith('#')) raw = raw.slice(0, -trailing.length);
      pushText(value.slice(last, start));
      pushProtectedHtml(escapeHtml(raw));
      pushText(trailing);
      last = start + match[0].length;
    }
    pushText(value.slice(last));
  };

  const walk = (node: Node): void => {
    if (node.nodeType === Node.TEXT_NODE) {
      walkText(node.textContent ?? '');
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as Element;
    if (isProtectedElement(el)) {
      pushProtectedHtml(el.outerHTML);
      return;
    }
    for (const child of el.childNodes) walk(child);
  };

  for (const child of root.childNodes) walk(child);
  parts.push(currentPart);

  return {
    text: text.trim(),
    html: html.trim(),
    nodes,
    parts,
    restore(translated: string, mode: 'text' | 'html' = 'text'): RestoreResult {
      return restoreTokens(translated, nodes, mode, true);
    },
  };
}

/** Protect a plain-text string (CW / poll option / alt text). */
export function protectPlainText(value: string): ProtectedPlainText {
  const nodes: string[] = [];
  const parts: string[] = [];
  let currentPart = '';
  let text = '';
  let last = 0;
  for (const match of value.matchAll(BARE_PATTERN)) {
    const start = match.index ?? 0;
    let raw = match[0];
    const trailing = raw.match(/[.,;:!?。，；：！？、)）\]]+$/)?.[0] ?? '';
    if (trailing && !raw.startsWith('#')) raw = raw.slice(0, -trailing.length);
    text += value.slice(last, start);
    currentPart += value.slice(last, start);
    const index = nodes.length;
    text += TOKEN(index);
    nodes.push(raw);
    parts.push(currentPart);
    currentPart = trailing;
    last = start + match[0].length;
  }
  text += value.slice(last);
  currentPart += value.slice(last);
  parts.push(currentPart);
  return {
    text: text.trim(),
    nodes,
    parts,
    restore(translated: string): RestoreResult {
      return restoreTokens(translated, nodes, 'text', false);
    },
  };
}
