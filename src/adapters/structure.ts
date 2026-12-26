/**
 * Shared structural location helpers.
 *
 * No class names are consulted anywhere here. Posts are located from
 * semantic structure only: timestamp permalinks, <article>/[role=article],
 * [lang] text blocks, <details>/<summary> or aria-expanded spoiler toggles,
 * radio/checkbox poll labels, img[alt] media and button rows.
 *
 * Nested <article> elements (Mastodon v5 wraps each status in an outer
 * <article> around the inner status <article>; quote posts nest another
 * status) are scoped: helpers only consider elements owned by `container`,
 * i.e. not inside a nested <article>.
 */
import type { PostHandle } from './types';

export function accessibleName(el: Element): string {
  const label = el.getAttribute('aria-label')?.trim();
  if (label) return label;
  return (el.textContent ?? '').trim().replace(/\s+/g, ' ');
}

/** True when `el` lives inside a nested <article> within `container`. */
export function isInsideNestedArticle(container: Element, el: Element): boolean {
  const article = el.closest('article');
  return article !== null && article !== container && container.contains(article);
}

const TRANSLATE_WORDS =
  /^(translate|show original|翻译|顯示原文|显示原文|翻譯|traduire|afficher l'original|übersetzen|original anzeigen|traducir|mostrar original|tradurre|mostra originale|traduzir|翻訳|原文を表示|번역|원문 보기|перевести|показать оригинал|vertalen|przetłumacz|çevir|terjemahkan)/i;

/** Official translate button inside a post container, if any. */
export function findOfficialButton(container: Element): Element | null {
  for (const el of container.querySelectorAll('button, a[role="button"]')) {
    if (el.closest('[data-mt-host]')) continue;
    if (isInsideNestedArticle(container, el)) continue;
    if (TRANSLATE_WORDS.test(accessibleName(el))) return el;
  }
  return null;
}

/**
 * Body text container: the [lang] block with the most text outside
 * header/footer/nav/links/buttons and nested articles. When no [lang]
 * block exists (e.g. Misskey/Pleroma-FE may not mark language), fall back
 * to the largest text block that does not contain the timestamp,
 * header/footer or a button row — language is then detected by the engine.
 */
export function findContentElement(container: Element): Element | null {
  const langCandidates: Element[] = [];
  if (container.hasAttribute('lang')) langCandidates.push(container);
  langCandidates.push(...container.querySelectorAll('[lang]'));

  let best: Element | null = null;
  let bestScore = 0;
  for (const el of langCandidates) {
    if (el !== container && el.closest('a, button, header, footer, nav')) continue;
    if (isInsideNestedArticle(container, el)) continue;
    const text = (el.textContent ?? '').trim();
    if (text.length === 0) continue;
    // Prefer blocks containing paragraphs; then longest text wins.
    const score = text.length + (el.querySelector('p') ? 1000 : 0);
    if (score > bestScore) {
      best = el;
      bestScore = score;
    }
  }
  if (best) return best;

  // No lang marker: structural fallback.
  for (const el of container.querySelectorAll('div, section, p')) {
    if (el.closest('a, button, header, footer, nav, summary, label')) continue;
    if (isInsideNestedArticle(container, el)) continue;
    if (el.querySelector('time[datetime], header, footer')) continue;
    if (el.querySelectorAll('button').length > 1) continue;
    const text = (el.textContent ?? '').trim();
    if (text.length === 0) continue;
    // Penalise wrappers that also contain media/poll so the pure text
    // block wins over an ancestor that merely contains it.
    const containsExtras = el.querySelector('img, input, video') ? 500 : 0;
    const score = text.length + (el.querySelector(':scope > p') ? 1000 : 0) - containsExtras;
    if (score > bestScore) {
      best = el;
      bestScore = score;
    }
  }
  // A wrapper can win on total text length while most of that text lives
  // in one child (e.g. Mastodon v5's content root wraps the body text and
  // a link-preview card). Descend while a single child still holds most
  // of the text, so the body text block wins over the card/wrapper.
  let refined = best;
  while (refined) {
    const currentLength = (refined.textContent ?? '').trim().length;
    if (currentLength === 0) break;
    const child = [...refined.children].find((c) => {
      if (c.matches('a, button, header, footer, nav, summary, label')) return false;
      if (isInsideNestedArticle(container, c)) return false;
      if (c.querySelector('time[datetime], header, footer')) return false;
      if (c.querySelectorAll('button').length > 1) return false;
      const length = (c.textContent ?? '').trim().length;
      return length >= currentLength * 0.7;
    });
    if (!child) break;
    refined = child;
  }
  return refined;
}

/** Deepest text-bearing descendant of `root` that contains no button/input. */
function findTextOnlyDescendant(root: Element): Element | null {
  const candidates = [...root.querySelectorAll('*')].filter((el) => {
    if (el.matches('button, [role="button"], input, select, textarea, svg')) return false;
    if (el.closest('button, [role="button"]')) return false;
    if (el.querySelector('button, [role="button"], input, select, textarea')) return false;
    return (el.textContent ?? '').trim() !== '';
  });
  const deepest = candidates.filter(
    (el) => !candidates.some((other) => other !== el && el.contains(other)),
  );
  return deepest[0] ?? null;
}

const SPOILER_TOGGLE_WORDS =
  /^(show more|show less|show post|hide post|show thread|hide thread|显示更多|收起|展开|折叠|显示嘟文|隐藏嘟文|显示|隐藏|顯示|隱藏|afficher plus|afficher moins|mehr anzeigen|weniger anzeigen|mostrar más|mostrar menos)/i;

/**
 * Content-warning text element. Structural shapes recognised:
 * - <details><summary>CW text</summary>…</details>
 * - a spoiler toggle button[aria-expanded] whose preceding sibling (or
 *   parent's first text-bearing child) holds the CW text
 * - Mastodon v5 Callout: an element with [aria-controls] before the body
 *   that contains a toggle button and a text-only child (the CW text)
 * - Mastodon v4 spoiler: a "Show more"/"显示更多" toggle before the body
 *   with a preceding text sibling
 */
export function findCwElement(container: Element, content: Element): Element | null {
  const summary = container.querySelector('details > summary');
  if (
    summary &&
    (summary.textContent ?? '').trim() !== '' &&
    summary !== content &&
    !isInsideNestedArticle(container, summary)
  ) {
    return summary;
  }

  const isBeforeContent = (el: Element): boolean => {
    if (el.contains(content) || content.contains(el)) return false;
    const relation = content.compareDocumentPosition(el);
    return Boolean(relation & Node.DOCUMENT_POSITION_PRECEDING);
  };

  for (const toggle of container.querySelectorAll('button[aria-expanded]')) {
    if (toggle.closest('[data-mt-host]')) continue;
    if (isInsideNestedArticle(container, toggle)) continue;
    if (!isBeforeContent(toggle)) continue;
    const prev = toggle.previousElementSibling;
    if (prev && (prev.textContent ?? '').trim() !== '' && !prev.contains(content)) {
      return prev;
    }
    const parent = toggle.parentElement;
    if (parent && parent !== container) {
      for (const child of parent.children) {
        if (child === toggle || child.contains(toggle)) continue;
        if ((child.textContent ?? '').trim() !== '' && !child.contains(content)) return child;
      }
    }
  }

  // Mastodon v5 Callout (aria-controls pointing at the content wrapper).
  for (const callout of container.querySelectorAll('[aria-controls]')) {
    if (callout.closest('[data-mt-host]')) continue;
    if (isInsideNestedArticle(container, callout)) continue;
    if (!isBeforeContent(callout)) continue;
    if (!callout.querySelector('button, [role="button"]')) continue;
    const textEl = findTextOnlyDescendant(callout);
    if (textEl) return textEl;
  }

  // Mastodon v4 spoiler toggle ("Show more" / "显示更多").
  for (const toggle of container.querySelectorAll('button, [role="button"], a')) {
    if (toggle.closest('[data-mt-host]')) continue;
    if (isInsideNestedArticle(container, toggle)) continue;
    if (!isBeforeContent(toggle)) continue;
    if (!SPOILER_TOGGLE_WORDS.test(accessibleName(toggle))) continue;
    const prev = toggle.previousElementSibling;
    if (prev && (prev.textContent ?? '').trim() !== '' && !prev.contains(content)) {
      return prev;
    }
    const parent = toggle.parentElement;
    if (parent && parent !== container) {
      for (const child of parent.children) {
        if (child === toggle || child.contains(toggle)) continue;
        if ((child.textContent ?? '').trim() !== '' && !child.contains(content)) return child;
      }
    }
  }
  return null;
}

/**
 * Poll option elements: <label> wrapping a radio/checkbox input or a
 * [role=radio]/[role=checkbox] control (Mastodon v4/v5, Pleroma-FE,
 * Pixelfed shape), or [role=option] / [role=radio] items.
 */
export function findPollOptionElements(container: Element, content: Element): Element[] {
  const labels = [...container.querySelectorAll('label')].filter(
    (label) =>
      !isInsideNestedArticle(container, label) &&
      label.querySelector(
        'input[type="radio"], input[type="checkbox"], [role="radio"], [role="checkbox"]',
      ) &&
      !content.contains(label) &&
      (label.textContent ?? '').trim() !== '',
  );
  if (labels.length >= 2) return labels;
  const options = [...container.querySelectorAll('[role="option"], [role="radio"]')].filter(
    (el) =>
      !isInsideNestedArticle(container, el) &&
      !content.contains(el) &&
      (el.textContent ?? '').trim() !== '',
  );
  return options.length >= 2 ? options : [];
}

/**
 * Media with translatable alt text: img[alt] with non-empty alt that is
 * not an avatar (inside header / profile link) and not a custom emoji
 * (inside the body text). [role=img][aria-label] outside the body also
 * counts; its aria-label is the alt text.
 */
export function findMediaElements(container: Element, content: Element): Element[] {
  const media: Element[] = [];
  for (const img of container.querySelectorAll('img[alt]')) {
    const alt = (img.getAttribute('alt') ?? '').trim();
    if (alt === '') continue;
    if (content.contains(img)) continue; // custom emoji inside body text
    if (img.closest('header, nav')) continue; // avatar
    if (isInsideNestedArticle(container, img)) continue;
    const link = img.closest('a[href]');
    if (link && /^\/@[^/]+$/.test(link.getAttribute('href') ?? '')) continue; // avatar link
    media.push(img);
  }
  for (const el of container.querySelectorAll('[role="img"][aria-label]')) {
    if (content.contains(el) || el.closest('header, nav')) continue;
    if (isInsideNestedArticle(container, el)) continue;
    if ((el.getAttribute('aria-label') ?? '').trim() === '') continue;
    media.push(el);
  }
  return media;
}

/** Alt text of a media element (img alt attribute or aria-label). */
export function mediaAltText(el: Element): string {
  return (el.getAttribute('alt') ?? el.getAttribute('aria-label') ?? '').trim();
}

/** Write translated alt text back to the attribute it came from. */
export function setMediaAltText(el: Element, text: string): void {
  if (el.hasAttribute('alt')) el.setAttribute('alt', text);
  else el.setAttribute('aria-label', text);
}

/**
 * Action bar: the first row after the body that holds at least two
 * buttons (reply/boost/favourite…), preferring a <footer>. Our own
 * injected hosts are ignored so rescans stay stable.
 */
export function findActionBarElement(container: Element, content: Element): Element | null {
  const candidates: Element[] = [];
  const footer = container.querySelector('footer');
  if (footer && !isInsideNestedArticle(container, footer)) candidates.push(footer);
  candidates.push(...container.querySelectorAll('div, section, nav, ul'));
  for (const el of candidates) {
    if (el.contains(content) || content.contains(el)) continue;
    if (isInsideNestedArticle(container, el)) continue;
    const relation = content.compareDocumentPosition(el);
    if (!(relation & Node.DOCUMENT_POSITION_FOLLOWING)) continue;
    const buttons = [...el.querySelectorAll('button, a[role="button"]')].filter(
      (b) => !b.closest('[data-mt-host]') && !isInsideNestedArticle(container, b),
    );
    if (buttons.length >= 2) {
      // Prefer the innermost such row: descend while a child still
      // qualifies, so the button lands in the row itself, not a wrapper.
      let row = el;
      for (;;) {
        const child = [...row.children].find((c) => {
          if (c.contains(content) || isInsideNestedArticle(container, c)) return false;
          const inner = [...c.querySelectorAll('button, a[role="button"]')].filter(
            (b) => !b.closest('[data-mt-host]') && !isInsideNestedArticle(container, b),
          );
          return inner.length >= 2;
        });
        if (!child) break;
        row = child;
      }
      return row;
    }
  }
  return null;
}

/** Fill the extra fields of a handle from its container + content. */
export function enrichPostHandle(
  base: Omit<PostHandle, 'cwElement' | 'pollOptionElements' | 'mediaElements' | 'actionBarElement'>,
): PostHandle {
  const { element, contentElement } = base;
  const rawLang = base.lang?.trim() ?? '';
  // Mastodon uses lang="und" when the author/instance did not declare a
  // language; treat it (and similar non-language tags) as unknown so the
  // controller runs detection instead of asking engines for "und".
  const lang =
    rawLang && !['und', 'zxx', 'mul', 'unknown'].includes(rawLang.toLowerCase()) ? rawLang : null;
  return {
    ...base,
    lang,
    cwElement: findCwElement(element, contentElement),
    pollOptionElements: findPollOptionElements(element, contentElement),
    mediaElements: findMediaElements(element, contentElement),
    actionBarElement: findActionBarElement(element, contentElement),
  };
}

export interface GenericPostSpec {
  /** Permalink href pattern; capture group 1 is the post id. */
  permalinkPattern: RegExp;
}

/**
 * Generic post finder for software whose posts are not necessarily
 * <article>: start from timestamp permalinks matching the software's URL
 * shape, walk up to the smallest ancestor that still contains exactly
 * that one timestamp link (the post container), then locate the body
 * structurally.
 */
export function findGenericPosts(root: ParentNode, spec: GenericPostSpec): PostHandle[] {
  const anchors = [...root.querySelectorAll('a[href]')].filter((a) => {
    const href = a.getAttribute('href') ?? '';
    return spec.permalinkPattern.test(href) && a.querySelector('time[datetime]');
  });
  const seen = new Set<Element>();
  const posts: PostHandle[] = [];
  for (const anchor of anchors) {
    const href = anchor.getAttribute('href') ?? '';
    const id = href.match(spec.permalinkPattern)?.[1] ?? null;
    let container: Element | null =
      anchor.closest('article, [role="article"], li') ?? anchor.parentElement;
    if (!container) continue;
    if (!anchor.closest('article, [role="article"], li')) {
      // Walk up while the parent still contains only this timestamp link.
      let current: Element = container;
      while (current.parentElement && current.parentElement.tagName !== 'BODY') {
        const parent = current.parentElement;
        const times = parent.querySelectorAll('time[datetime]');
        if (times.length > 1) break;
        current = parent;
        if (current.querySelector('footer') || current.querySelectorAll('button').length >= 2) {
          break;
        }
      }
      container = current;
    }
    if (seen.has(container)) continue;
    seen.add(container);
    const contentElement = findContentElement(container);
    if (!contentElement) continue;
    posts.push(
      enrichPostHandle({
        element: container,
        id,
        contentElement,
        lang: contentElement.getAttribute('lang'),
        officialButton: findOfficialButton(container),
      }),
    );
  }
  return posts;
}

/** Whether any timestamp permalink under root matches the pattern. */
export function hasPermalink(root: ParentNode, pattern: RegExp): boolean {
  return [...root.querySelectorAll('a[href]')].some(
    (a) => pattern.test(a.getAttribute('href') ?? '') && a.querySelector('time[datetime]'),
  );
}
