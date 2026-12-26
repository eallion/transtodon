/**
 * Content controller: scans the timeline with the detected adapter,
 * inserts translate buttons at the configured position (above / below the
 * body text), runs replace-original or bilingual (original + translation
 * below) translation with placeholder protection
 * for mentions/hashtags/URLs/emoji, translates CW / poll / image-alt text
 * per settings, auto-translates visible posts when enabled
 * (IntersectionObserver + concurrency limit), watches DOM mutations, and
 * restores translated state by post id when the virtual list recycles DOM
 * nodes (validating the post id before reusing a binding).
 *
 * The official Mastodon translate button is left untouched; our button
 * and translation block are appended below the post text so both can
 * coexist.
 */
import { detectAdapter, type Adapter, type PostHandle } from '../adapters/index';
import { mediaAltText, setMediaAltText } from '../adapters/structure';
import type { TranslateEngine } from '../engines/types';
import { resolveLocale, t, type Locale } from '../i18n';
import { LANGUAGE_OPTIONS, type Settings } from '../settings/schema';
import { createTranslateButton, type TranslateButton } from '../ui/translate-button';
import { createTranslationBlock, type TranslationBlock } from '../ui/translation-block';
import {
  languageDisplayName,
  needsTranslateButton,
  resolvePostLanguage,
  resolveTargetLanguage,
  sameLanguage,
} from '../utils/language';
import { escapeHtml, protectElement, protectPlainText } from '../utils/placeholder';
import { ConcurrencyQueue, shouldAutoTranslate } from './auto-translate';
import { isShortContent } from './short-content';

export interface ContentController {
  updateSettings(settings: Settings): void;
  /** Update whether the current instance offers built-in post translation. */
  updateInstanceTranslation(enabled: boolean | null): void;
  destroy(): void;
  /** Force a rescan (also called by the MutationObserver). */
  scan(): void;
}

export interface ContentControllerOptions {
  document: Document;
  settings: Settings;
  engine: TranslateEngine;
  /** Defaults to auto-detection. */
  adapter?: Adapter | null;
  /** Whether the instance offers built-in post translation; null = unknown. */
  instanceTranslation?: boolean | null;
  browserLanguage?: string;
  /** Defaults to the global IntersectionObserver. Injectable for tests. */
  intersectionObserverFactory?: (
    callback: IntersectionObserverCallback,
  ) => IntersectionObserver | null;
}

interface ExtraTranslations {
  cwText: string | null;
  pollTexts: string[];
  altTexts: string[];
}

interface PostState {
  status: 'original' | 'translating' | 'translated';
  sourceLang: string | null;
  translatedHtml: string | null;
  provider: string | null;
  extras: ExtraTranslations;
  /** Bilingual mode: whether the translation block is currently shown. */
  blockVisible: boolean;
}

interface Binding {
  post: PostHandle;
  button: TranslateButton;
  block: TranslationBlock | null;
  originalHtml: string;
  originalCwHtml: string | null;
  originalPollHtml: string[];
  originalAlts: string[];
  sourceLang: string | null;
  /** State for posts without an id (id posts share stateById). */
  state: PostState | null;
  /** Removes hover/focus listeners for short-content reveal. */
  cleanup?: () => void;
}

const EMPTY_EXTRAS: ExtraTranslations = { cwText: null, pollTexts: [], altTexts: [] };

/** Element inside a poll label that carries the option text. */
function pollTextTarget(label: Element): Element {
  const candidates = [...label.querySelectorAll('*')].filter((el) => {
    if (el.matches('input, [role="radio"], [role="checkbox"], button')) return false;
    if (el.querySelector('input, [role="radio"], [role="checkbox"], button')) return false;
    return (el.textContent ?? '').trim() !== '';
  });
  const deepest = candidates.filter(
    (el) => !candidates.some((other) => other !== el && el.contains(other)),
  );
  return deepest[0] ?? label;
}

export function startContentController(options: ContentControllerOptions): ContentController {
  const doc = options.document;
  const engine = options.engine;
  let settings = options.settings;
  let adapter: Adapter | null =
    options.adapter !== undefined ? options.adapter : detectAdapter(doc);
  let instanceTranslation: boolean | null = options.instanceTranslation ?? null;

  /** Translated state keyed by post id, survives virtual-list recycling. */
  const stateById = new Map<string, PostState>();
  let bindings = new WeakMap<Element, Binding>();
  const boundElements = new Set<Element>();
  /** Elements we decided need no button, keyed to the post id they were judged for. */
  let skipped = new WeakMap<Element, string | null>();
  let destroyed = false;
  let generation = 0;
  let scanTimer: ReturnType<typeof setTimeout> | null = null;

  const autoQueue = new ConcurrencyQueue(settings.autoTranslateConcurrency);
  const autoQueued = new Set<Element>();
  let intersectionObserver: IntersectionObserver | null = null;

  const locale = (): Locale => resolveLocale(settings.uiLanguage, options.browserLanguage);
  const targetLanguage = (): string =>
    resolveTargetLanguage(settings.targetLanguage, options.browserLanguage);
  const bilingual = (): boolean => settings.presentationMode === 'bilingual';

  function forceShowButton(): boolean {
    return settings.buttonVisibility === 'always';
  }

  function needsButton(declaredLang: string | null, effectiveLang: string | null): boolean {
    return needsTranslateButton(
      declaredLang,
      effectiveLang,
      targetLanguage(),
      settings.knownLanguages,
      forceShowButton(),
    );
  }

  function postTextForLength(post: PostHandle): string {
    const parts: string[] = [post.contentElement.textContent ?? ''];
    if (settings.translateCw && post.cwElement) parts.push(post.cwElement.textContent ?? '');
    if (settings.translatePoll) {
      parts.push(...post.pollOptionElements.map((el) => el.textContent ?? ''));
    }
    if (settings.translateAlt) parts.push(...post.mediaElements.map((el) => mediaAltText(el)));
    return parts.join(' ').trim().replace(/\s+/g, ' ');
  }

  function bindShortHover(post: PostHandle, button: TranslateButton): () => void {
    let hovered = false;
    let focused = false;
    const sync = (): void => {
      if (hovered || focused) button.host.setAttribute('data-mt-revealed', 'true');
      else button.host.removeAttribute('data-mt-revealed');
    };
    const onEnter = (): void => {
      hovered = true;
      sync();
    };
    const onLeave = (): void => {
      hovered = false;
      sync();
    };
    const onFocusIn = (): void => {
      focused = true;
      sync();
    };
    const onFocusOut = (): void => {
      focused = false;
      sync();
    };
    post.element.addEventListener('mouseenter', onEnter);
    post.element.addEventListener('mouseleave', onLeave);
    button.host.addEventListener('focusin', onFocusIn);
    button.host.addEventListener('focusout', onFocusOut);
    return () => {
      post.element.removeEventListener('mouseenter', onEnter);
      post.element.removeEventListener('mouseleave', onLeave);
      button.host.removeEventListener('focusin', onFocusIn);
      button.host.removeEventListener('focusout', onFocusOut);
    };
  }

  function attributionText(state: PostState): string | null {
    if (!state.sourceLang) return null;
    const provider =
      state.provider === 'local' || !state.provider ? t(locale(), 'providerLocal') : state.provider;
    return t(locale(), 'attribution', {
      provider,
      language: languageDisplayName(state.sourceLang, locale()),
    });
  }

  function stateFor(binding: Binding): PostState {
    const id = binding.post.id;
    let state = (id ? stateById.get(id) : undefined) ?? binding.state ?? undefined;
    if (!state) {
      state = {
        status: 'original',
        sourceLang: binding.sourceLang,
        translatedHtml: null,
        provider: null,
        extras: { ...EMPTY_EXTRAS },
        blockVisible: true,
      };
      if (id) stateById.set(id, state);
    }
    binding.state = state;
    return state;
  }

  // ---- applying / reverting a translation -------------------------------

  function extraSpan(text: string): HTMLElement {
    const span = doc.createElement('span');
    span.setAttribute('data-mt-host', 'extra');
    span.textContent = ` ${text}`;
    span.style.opacity = '0.85';
    return span;
  }

  function removeExtraSpan(el: Element): void {
    el.querySelector('[data-mt-host="extra"]')?.remove();
  }

  function applyExtras(binding: Binding, state: PostState): void {
    const { post } = binding;
    if (settings.translateCw && post.cwElement && state.extras.cwText !== null) {
      if (bilingual()) {
        removeExtraSpan(post.cwElement);
        post.cwElement.append(extraSpan(state.extras.cwText));
      } else {
        post.cwElement.textContent = state.extras.cwText;
      }
    }
    if (settings.translatePoll) {
      post.pollOptionElements.forEach((el, i) => {
        const translated = state.extras.pollTexts[i];
        if (translated === undefined) return;
        const target = pollTextTarget(el);
        if (bilingual()) {
          removeExtraSpan(target);
          target.append(extraSpan(translated));
        } else if (target === el) {
          // Label with direct text nodes: replace the text, keep inputs.
          let replaced = false;
          for (const node of el.childNodes) {
            if (node.nodeType === Node.TEXT_NODE && (node.textContent ?? '').trim() !== '') {
              node.textContent = replaced ? '' : ` ${translated} `;
              replaced = true;
            }
          }
          if (!replaced) el.append(doc.createTextNode(translated));
        } else {
          target.textContent = translated;
        }
      });
    }
    if (settings.translateAlt) {
      post.mediaElements.forEach((el, i) => {
        const translated = state.extras.altTexts[i];
        if (translated !== undefined) setMediaAltText(el, translated);
      });
    }
  }

  function restoreExtras(binding: Binding): void {
    const { post } = binding;
    if (post.cwElement && binding.originalCwHtml !== null) {
      post.cwElement.innerHTML = binding.originalCwHtml;
    }
    post.pollOptionElements.forEach((el, i) => {
      const html = binding.originalPollHtml[i];
      if (html !== undefined) pollTextTarget(el).innerHTML = html;
    });
    post.mediaElements.forEach((el, i) => {
      const alt = binding.originalAlts[i];
      if (alt !== undefined) setMediaAltText(el, alt);
    });
  }

  function ensureBlock(binding: Binding, state: PostState): TranslationBlock {
    if (!binding.block) {
      const source = state.sourceLang ?? binding.sourceLang ?? 'en';
      const choices = [...new Set([source, ...LANGUAGE_OPTIONS])].map((code) => ({
        code,
        label: `${languageDisplayName(code, locale())} (${code})`,
      }));
      binding.block = createTranslationBlock({
        document: doc,
        decoration: settings.decorationStyle,
        sourceLanguages: choices,
        sourceLanguage: source,
        targetLabel: languageDisplayName(targetLanguage(), locale()),
        sourceLabel: t(locale(), 'sourceLanguage'),
        onSourceChange: (code) => {
          // Source re-judgement: force re-translation from the new source.
          const current = stateFor(binding);
          current.sourceLang = code;
          binding.sourceLang = code;
          current.translatedHtml = null;
          current.status = 'original';
          void translatePost(binding, current, code);
        },
      });
      if (
        settings.buttonPosition === 'below' &&
        binding.button.host.parentElement === binding.post.contentElement.parentElement
      ) {
        binding.button.host.after(binding.block.host);
      } else {
        binding.post.contentElement.after(binding.block.host);
      }
    }
    return binding.block;
  }

  function applyTranslated(binding: Binding, state: PostState): void {
    if (bilingual()) {
      const block = ensureBlock(binding, state);
      if (state.translatedHtml !== null) block.setHtml(state.translatedHtml);
      if (state.sourceLang) block.setSourceLanguage(state.sourceLang);
      block.setAttribution(attributionText(state));
      block.setBusy(false);
      block.setVisible(state.blockVisible);
      binding.button.setAttribution(null);
      binding.button.setLabel(
        t(locale(), state.blockVisible ? 'hideTranslation' : 'showTranslation'),
      );
    } else {
      if (state.translatedHtml !== null) {
        binding.post.contentElement.innerHTML = state.translatedHtml;
      }
      binding.button.setLabel(t(locale(), 'showOriginal'));
      binding.button.setAttribution(attributionText(state));
    }
    applyExtras(binding, state);
    binding.button.setStatus(null);
  }

  function applyOriginal(binding: Binding): void {
    if (bilingual()) {
      binding.block?.setVisible(false);
      binding.button.setLabel(t(locale(), 'showTranslation'));
    } else {
      binding.post.contentElement.innerHTML = binding.originalHtml;
      binding.button.setLabel(t(locale(), 'translate'));
    }
    restoreExtras(binding);
    binding.button.setAttribution(null);
    binding.button.setStatus(null);
  }

  // ---- translation ------------------------------------------------------

  function errorMessage(error: unknown): string {
    const raw = error instanceof Error ? error.message : String(error);
    if (raw.includes('transtodon:model-permission-required')) {
      return t(locale(), 'modelPermissionRequired');
    }
    if (raw.includes('transtodon:download-declined')) {
      return t(locale(), 'downloadDeclined');
    }
    return t(locale(), 'translateFailed', { reason: raw });
  }

  async function translatePost(
    binding: Binding,
    state: PostState,
    forcedSource?: string,
  ): Promise<void> {
    const runGeneration = generation;
    const stale = (): boolean => destroyed || runGeneration !== generation;
    const content = binding.post.contentElement;
    binding.button.setBusy(true);
    binding.button.setStatus(null);
    binding.button.setLabel(t(locale(), 'translating'));
    binding.block?.setBusy(true);
    state.status = 'translating';
    const onProgress = (fraction: number): void => {
      binding.button.setLabel(
        t(locale(), 'downloadingModel', { percent: Math.round(fraction * 100) }),
      );
    };
    try {
      let source = forcedSource ?? binding.sourceLang ?? state.sourceLang;
      if (!source && engine.detectLanguage) {
        source = await engine.detectLanguage(content.textContent ?? '');
      }
      if (stale()) return;
      if (!source) {
        throw new Error(t(locale(), 'unsupportedPair', { source: '?', target: targetLanguage() }));
      }
      state.sourceLang = source;
      binding.sourceLang = source;
      const sourceCode = source;
      if (sameLanguage(sourceCode, targetLanguage())) {
        state.status = 'original';
        binding.button.setLabel(t(locale(), 'translate'));
        binding.button.setStatus(t(locale(), 'alreadyTargetLanguage'));
        return;
      }

      // Body: per top-level paragraph, placeholders protecting inline
      // mentions/hashtags/URLs/emoji/code/<br>.
      const paragraphs = [...content.querySelectorAll(':scope > p')];
      const segments =
        paragraphs.length > 0
          ? paragraphs.map((p) => protectElement(p))
          : [protectElement(content)];
      const translatedHtmlParts: string[] = [];
      let provider = 'local';
      const translateSegment = async (
        segment: ReturnType<typeof protectElement>,
      ): Promise<string> => {
        const useHtml = segment.nodes.length > 0;
        const result = await engine.translate(
          useHtml ? segment.html : segment.text,
          sourceCode,
          targetLanguage(),
          { onDownloadProgress: onProgress, html: useHtml },
        );
        provider = result.provider;
        const restored = segment.restore(result.text, useHtml ? 'html' : 'text');
        if (restored.ok) return restored.value;
        // Engine dropped or rewrote placeholder tokens: translate the
        // plain-text parts between protected nodes separately instead.
        const out: string[] = [];
        for (let i = 0; i < segment.parts.length; i++) {
          const part = segment.parts[i] ?? '';
          if (part.trim() === '') {
            out.push(part);
          } else {
            const partResult = await engine.translate(part, sourceCode, targetLanguage(), {
              onDownloadProgress: onProgress,
            });
            provider = partResult.provider;
            out.push(escapeHtml(partResult.text));
          }
          if (i < segment.nodes.length) out.push(segment.nodes[i] ?? '');
        }
        return out.join('').trim();
      };
      for (const segment of segments) {
        if (segment.text === '') {
          translatedHtmlParts.push('');
          continue;
        }
        translatedHtmlParts.push(await translateSegment(segment));
        if (stale()) return;
      }
      if (paragraphs.length > 0) {
        const clone = content.cloneNode(true) as Element;
        // Start from the pristine original so re-translation (source
        // change) never stacks on already-translated markup.
        clone.innerHTML = binding.originalHtml;
        [...clone.querySelectorAll(':scope > p')].forEach((p, i) => {
          p.innerHTML = translatedHtmlParts[i] ?? '';
        });
        state.translatedHtml = clone.innerHTML;
      } else {
        state.translatedHtml = translatedHtmlParts[0] ?? '';
      }

      // Extras: CW / poll / alt, each behind its setting switch.
      const extras: ExtraTranslations = { cwText: null, pollTexts: [], altTexts: [] };
      const translatePlain = async (value: string): Promise<string> => {
        const protectedText = protectPlainText(value);
        if (protectedText.text === '') return value;
        const result = await engine.translate(protectedText.text, sourceCode, targetLanguage(), {
          onDownloadProgress: onProgress,
        });
        provider = result.provider;
        const restored = protectedText.restore(result.text);
        if (restored.ok) return restored.value;
        const out: string[] = [];
        for (let i = 0; i < protectedText.parts.length; i++) {
          const part = protectedText.parts[i] ?? '';
          if (part.trim() === '') {
            out.push(part);
          } else {
            const partResult = await engine.translate(part, sourceCode, targetLanguage(), {
              onDownloadProgress: onProgress,
            });
            provider = partResult.provider;
            out.push(partResult.text);
          }
          if (i < protectedText.nodes.length) out.push(protectedText.nodes[i] ?? '');
        }
        return out.join('').trim();
      };
      if (settings.translateCw && binding.post.cwElement) {
        extras.cwText = await translatePlain((binding.post.cwElement.textContent ?? '').trim());
        if (stale()) return;
      }
      if (settings.translatePoll) {
        for (const el of binding.post.pollOptionElements) {
          extras.pollTexts.push(await translatePlain(pollOptionText(el)));
          if (stale()) return;
        }
      }
      if (settings.translateAlt) {
        for (const el of binding.post.mediaElements) {
          extras.altTexts.push(await translatePlain(mediaAltText(el)));
          if (stale()) return;
        }
      }
      if (stale()) return;
      state.extras = extras;
      state.provider = provider;
      state.status = 'translated';
      state.blockVisible = true;
      applyTranslated(binding, state);
    } catch (error) {
      if (stale()) return;
      state.status = 'original';
      binding.button.setLabel(t(locale(), 'translate'));
      binding.button.setStatus(errorMessage(error));
    } finally {
      if (!stale()) {
        binding.button.setBusy(false);
        binding.block?.setBusy(false);
      }
    }
  }

  function pollOptionText(el: Element): string {
    return (pollTextTarget(el).textContent ?? '').trim().replace(/\s+/g, ' ');
  }

  function onButtonClick(binding: Binding): void {
    const state = stateFor(binding);
    if (state.status === 'translating') return;
    if (state.status === 'translated') {
      if (bilingual()) {
        state.blockVisible = !state.blockVisible;
        if (state.blockVisible) applyTranslated(binding, state);
        else applyOriginal(binding);
      } else {
        state.status = 'original';
        applyOriginal(binding);
      }
      return;
    }
    if (state.translatedHtml !== null) {
      state.status = 'translated';
      state.blockVisible = true;
      applyTranslated(binding, state);
      return;
    }
    void translatePost(binding, state);
  }

  // ---- button placement ---------------------------------------------------

  function insertButton(post: PostHandle, button: TranslateButton): void {
    if (settings.buttonPosition === 'above') {
      post.contentElement.before(button.host);
    } else {
      post.contentElement.after(button.host);
    }
  }

  // ---- auto-translate -----------------------------------------------------

  function ensureIntersectionObserver(): IntersectionObserver | null {
    if (intersectionObserver) return intersectionObserver;
    const factory =
      options.intersectionObserverFactory ??
      ((callback: IntersectionObserverCallback) =>
        typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver(callback) : null);
    intersectionObserver = factory((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const binding = bindings.get(entry.target);
        intersectionObserver?.unobserve(entry.target);
        if (binding) enqueueAutoTranslate(binding);
      }
    });
    return intersectionObserver;
  }

  function enqueueAutoTranslate(binding: Binding): void {
    if (destroyed || autoQueued.has(binding.post.element)) return;
    const state = stateFor(binding);
    if (state.status !== 'original' || state.translatedHtml !== null) return;
    if (!shouldAutoTranslate(binding.post.contentElement.textContent ?? '', settings)) return;
    autoQueued.add(binding.post.element);
    void autoQueue
      .run(async () => {
        if (destroyed || !binding.post.element.isConnected) return;
        if (bindings.get(binding.post.element) !== binding) return; // torn down
        const current = stateFor(binding);
        if (current.status === 'original' && current.translatedHtml === null) {
          await translatePost(binding, current);
        }
      })
      .catch(() => undefined);
  }

  function observeForAutoTranslate(binding: Binding): void {
    if (!settings.autoTranslate) return;
    const observer = ensureIntersectionObserver();
    if (observer) observer.observe(binding.post.element);
    else enqueueAutoTranslate(binding); // no IO support: translate eagerly
  }

  // ---- setup / scan / teardown -------------------------------------------

  function teardownBinding(element: Element, binding: Binding, restore: boolean): void {
    if (restore) {
      binding.post.contentElement.innerHTML = binding.originalHtml;
      restoreExtras(binding);
    }
    binding.cleanup?.();
    binding.block?.host.remove();
    binding.button.host.remove();
    bindings.delete(element);
    boundElements.delete(element);
    autoQueued.delete(element);
    skipped.delete(element);
  }

  function setupPost(post: PostHandle, skipDetect = false): void {
    const existing = bindings.get(post.element);
    if (existing) {
      const samePost =
        existing.post.id === post.id &&
        existing.post.contentElement === post.contentElement &&
        post.contentElement.isConnected;
      if (samePost) return;
      // Virtual list recycled this element for another post (or React
      // replaced its content): drop the stale binding without touching
      // the new content, then bind the new post.
      teardownBinding(post.element, existing, false);
    }
    const skippedFor = skipped.get(post.element);
    if (skippedFor !== undefined) {
      if (skippedFor === post.id) return;
      skipped.delete(post.element);
    }
    if (!settings.forcePluginTranslation && instanceTranslation === true) {
      skipped.set(post.element, post.id);
      return;
    }
    const rawText = post.contentElement.textContent ?? '';
    const effectiveLang = resolvePostLanguage(post.lang, rawText);
    if (!needsButton(post.lang, effectiveLang)) {
      skipped.set(post.element, post.id);
      return;
    }

    if (!post.lang && !skipDetect && engine.detectLanguage) {
      // No lang marker: detect first, only then decide about the button.
      skipped.set(post.element, post.id); // guard against duplicate async setups
      void engine
        .detectLanguage(rawText)
        .then((detected) => {
          if (destroyed || !post.element.isConnected) return;
          if (skipped.get(post.element) !== post.id) return;
          skipped.delete(post.element);
          if (detected && !needsButton(null, detected)) {
            skipped.set(post.element, post.id);
            return;
          }
          setupPost({ ...post, lang: detected }, true);
        })
        .catch(() => {
          if (skipped.get(post.element) === post.id) skipped.delete(post.element);
        });
      return;
    }

    const postText = postTextForLength(post);
    if (postText.trim() === '') {
      skipped.set(post.element, post.id);
      return;
    }
    const shortContent = !forceShowButton() && isShortContent(postText);
    const button = createTranslateButton({
      document: doc,
      label: t(locale(), 'translate'),
      style: adapter?.buttonStyle ?? 'default',
      short: shortContent,
      onClick: () => {
        const binding = bindings.get(post.element);
        if (binding) onButtonClick(binding);
      },
    });
    const binding: Binding = {
      post,
      button,
      block: null,
      originalHtml: post.contentElement.innerHTML,
      originalCwHtml: post.cwElement ? post.cwElement.innerHTML : null,
      originalPollHtml: post.pollOptionElements.map((el) => pollTextTarget(el).innerHTML),
      originalAlts: post.mediaElements.map((el) => mediaAltText(el)),
      sourceLang: effectiveLang,
      state: null,
      cleanup: shortContent ? bindShortHover(post, button) : undefined,
    };
    bindings.set(post.element, binding);
    boundElements.add(post.element);
    insertButton(post, button);

    // Virtual-list restore: this post id was translated before recycling.
    const state = post.id ? stateById.get(post.id) : undefined;
    if (state?.status === 'translated' && state.translatedHtml !== null) {
      binding.sourceLang = state.sourceLang ?? binding.sourceLang;
      applyTranslated(binding, state);
    } else {
      observeForAutoTranslate(binding);
    }
  }

  function scan(): void {
    if (destroyed) return;
    if (!adapter) adapter = detectAdapter(doc);
    if (!adapter || !doc.body) return;
    // Drop bindings whose elements left the DOM (virtual list unmount).
    for (const element of [...boundElements]) {
      if (element.isConnected) continue;
      const binding = bindings.get(element);
      if (binding) teardownBinding(element, binding, false);
      else boundElements.delete(element);
    }
    const posts = adapter.findPosts(doc.body);
    if (instanceTranslation !== true && posts.some((post) => post.officialButton)) {
      instanceTranslation = true;
      if (!settings.forcePluginTranslation) teardownBindings();
    }
    for (const post of posts) {
      setupPost(post);
    }
  }

  function teardownBindings(): void {
    intersectionObserver?.disconnect();
    intersectionObserver = null;
    for (const element of [...boundElements]) {
      const binding = bindings.get(element);
      if (binding) teardownBinding(element, binding, true);
    }
    boundElements.clear();
    bindings = new WeakMap();
    skipped = new WeakMap();
    autoQueued.clear();
  }

  const observer =
    typeof MutationObserver !== 'undefined' && doc.body
      ? new MutationObserver(() => {
          if (scanTimer) return;
          scanTimer = setTimeout(() => {
            scanTimer = null;
            scan();
          }, 150);
        })
      : null;
  observer?.observe(doc.body, { childList: true, subtree: true });

  scan();

  return {
    scan,
    updateInstanceTranslation(enabled) {
      if (enabled === true) {
        if (instanceTranslation === true) return;
        instanceTranslation = true;
        if (!settings.forcePluginTranslation) {
          teardownBindings();
          scan();
        }
        return;
      }
      if (enabled === false && instanceTranslation === null) {
        instanceTranslation = false;
      }
    },
    updateSettings(next) {
      const previousTarget = targetLanguage();
      const previousEngineOrder = settings.engineOrder.join('\n');
      settings = next;
      const nextTarget = resolveTargetLanguage(next.targetLanguage, options.browserLanguage);
      if (nextTarget !== previousTarget || next.engineOrder.join('\n') !== previousEngineOrder) {
        stateById.clear();
      }
      generation += 1;
      autoQueue.setLimit(next.autoTranslateConcurrency);
      teardownBindings();
      scan();
    },
    destroy() {
      destroyed = true;
      generation += 1;
      observer?.disconnect();
      if (scanTimer) clearTimeout(scanTimer);
      teardownBindings();
    },
  };
}
