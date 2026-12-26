/**
 * DOM adapter interface (PLAN §0.2). Each adapter detects its software,
 * locates post containers + body text, and finds the official translate
 * button when one exists. Adapters must locate by structure, not by
 * guessing class names (Mastodon v5 uses CSS-Modules hashed classes).
 */
export interface PostHandle {
  /** Post container element (e.g. <article>). */
  element: Element;
  /** Stable post id when extractable from the DOM, else null. */
  id: string | null;
  /** Body text container (the element carrying the post text). */
  contentElement: Element;
  /** Language from the content element's `lang` attribute, if present. */
  lang: string | null;
  /** Official translate button inside the post, if the instance offers one. */
  officialButton: Element | null;
  /** Content-warning / spoiler text element, if present (stage 3). */
  cwElement: Element | null;
  /** Poll option label elements, in DOM order (stage 3). */
  pollOptionElements: Element[];
  /** Media elements carrying translatable alt text (img[alt], stage 3). */
  mediaElements: Element[];
  /** Action-bar container (reply/boost/favourite row), if found (stage 3). */
  actionBarElement: Element | null;
}

import type { ButtonStyle } from '../ui/button-style';

export type PageContentKind = 'profile' | 'about';
export type PageButtonPlacement = 'before' | 'after' | 'prepend' | 'append';

/** A profile bio or instance about-page content block. */
export interface PageContentHandle {
  kind: PageContentKind;
  /** Stable key for state, e.g. profile:https://host/@user. */
  id: string;
  /** Container element (used for teardown / hover). */
  element: Element;
  /** Root content element (used for language and placement). */
  contentElement: Element;
  /** Block elements to translate in order. */
  blocks: Element[];
  /** Declared language on the content, if any. */
  lang: string | null;
  /** Optional anchor for the page-level button. */
  buttonAnchor?: Element;
  /** Where to place the page-level button relative to buttonAnchor. */
  buttonPlacement?: PageButtonPlacement;
}

export interface Adapter {
  id: string;
  /** Button styling variant aligned with this software's default UI. */
  buttonStyle?: ButtonStyle;
  /** Whether this document looks like the adapter's software. */
  detect(doc: Document): boolean;
  /** All posts currently in the DOM under `root`. */
  findPosts(root: ParentNode): PostHandle[];
  /** Profile bio / instance about-page content on non-post pages. */
  findPageContent?(root: ParentNode, doc: Document): PageContentHandle[];
}
