/**
 * Page-level content controller: profile bios and instance about pages.
 *
 * Kept separate from the post controller so timeline behavior stays
 * stable. It reuses the same engine chain, cache, placeholder
 * protection, translate button and translation block UI.
 */
import { detectAdapter, type Adapter, type PageContentHandle } from '../adapters/index';
import type { TranslateEngine } from '../engines/types';
import { resolveLocale, t, type Locale } from '../i18n';
import { LANGUAGE_OPTIONS, type Settings } from '../settings/schema';
import { createTranslateButton, type TranslateButton } from '../ui/translate-button';
import { createTranslationBlock, type TranslationBlock } from '../ui/translation-block';
import {
  detectLanguage,
  languageDisplayName,
  needsTranslateButton,
  resolvePostLanguage,
  resolveTargetLanguage,
  sameLanguage,
} from '../utils/language';
import { escapeHtml, protectElement } from '../utils/placeholder';

export interface PageContentController {
  updateSettings(settings: Settings): void;
  destroy(): void;
  scan(): void;
}

export interface PageContentControllerOptions {
  document: Document;
  settings: Settings;
  engine: TranslateEngine;
  adapter?: Adapter | null;
  browserLanguage?: string;
}

interface BlockState {
  element: Element;
  originalHtml: string;
  translatedHtml: string | null;
  block: TranslationBlock | null;
}

interface PageBinding {
  handle: PageContentHandle;
  button: TranslateButton;
  /** Profile bilingual block (one block for the whole bio). */
  block: TranslationBlock | null;
  blocks: BlockState[];
  sourceLang: string | null;
  status: 'original' | 'translating' | 'translated';
  provider: string | null;
  blockVisible: boolean;
  runId: number;
}

function errorMessage(error: unknown, locale: Locale): string {
  const raw = error instanceof Error ? error.message : String(error);
  if (raw.includes('transtodon:model-permission-required')) {
    return t(locale, 'modelPermissionRequired');
  }
  if (raw.includes('transtodon:download-declined')) {
    return t(locale, 'downloadDeclined');
  }
  return t(locale, 'translateFailed', { reason: raw });
}

export function startPageContentController(
  options: PageContentControllerOptions,
): PageContentController {
  const doc = options.document;
  const engine = options.engine;
  let settings = options.settings;
  let adapter: Adapter | null =
    options.adapter !== undefined ? options.adapter : detectAdapter(doc);
  let destroyed = false;
  let generation = 0;
  let scanTimer: ReturnType<typeof setTimeout> | null = null;
  const bindings = new Map<Element, PageBinding>();

  const locale = (): Locale => resolveLocale(settings.uiLanguage, options.browserLanguage);
  const targetLanguage = (): string =>
    resolveTargetLanguage(settings.targetLanguage, options.browserLanguage);
  const bilingual = (): boolean => settings.presentationMode === 'bilingual';
  const forceShow = (): boolean => settings.buttonVisibility === 'always';

  function textOfBlocks(blocks: readonly Element[]): string {
    return blocks
      .map((el) => (el.textContent ?? '').trim())
      .filter(Boolean)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /** About pages often append legal text in another language; sample the lead. */
  function detectionSample(text: string): string {
    return text.length > 600 ? text.slice(0, 600) : text;
  }

  function attributionText(binding: PageBinding): string | null {
    if (!binding.sourceLang) return null;
    const provider =
      binding.provider === 'local' || !binding.provider
        ? t(locale(), 'providerLocal')
        : binding.provider;
    return t(locale(), 'attribution', {
      provider,
      language: languageDisplayName(binding.sourceLang, locale()),
    });
  }

  function placeButton(handle: PageContentHandle, button: TranslateButton): void {
    if (handle.kind === 'profile') {
      if (settings.buttonPosition === 'above') handle.contentElement.before(button.host);
      else handle.contentElement.after(button.host);
      return;
    }
    const anchor = handle.buttonAnchor ?? handle.contentElement;
    if (handle.blocks.length === 1 && handle.blocks[0] === handle.contentElement) {
      anchor.before(button.host);
      return;
    }
    switch (handle.buttonPlacement ?? 'prepend') {
      case 'before':
        anchor.before(button.host);
        break;
      case 'after':
        anchor.after(button.host);
        break;
      case 'append':
        anchor.append(button.host);
        break;
      default:
        anchor.prepend(button.host);
        break;
    }
  }

  function ensureProfileBlock(binding: PageBinding, source: string): TranslationBlock {
    if (!binding.block) {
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
          binding.sourceLang = code;
          for (const block of binding.blocks) block.translatedHtml = null;
          binding.status = 'original';
          void translateBinding(binding, code);
        },
      });
      if (settings.buttonPosition === 'below') binding.button.host.after(binding.block.host);
      else binding.handle.contentElement.after(binding.block.host);
    }
    return binding.block;
  }

  function createMinimalBlock(source: string): TranslationBlock {
    return createTranslationBlock({
      document: doc,
      decoration: settings.decorationStyle,
      sourceLanguages: [{ code: source, label: source }],
      sourceLanguage: source,
      targetLabel: languageDisplayName(targetLanguage(), locale()),
      sourceLabel: t(locale(), 'sourceLanguage'),
      onSourceChange: () => undefined,
      minimal: true,
    });
  }

  function applyTranslated(binding: PageBinding): void {
    if (bilingual()) {
      if (binding.handle.kind === 'profile') {
        const block = ensureProfileBlock(binding, binding.sourceLang ?? 'en');
        const html = binding.blocks.map((state) => `<p>${state.translatedHtml ?? ''}</p>`).join('');
        block.setHtml(html);
        if (binding.sourceLang) block.setSourceLanguage(binding.sourceLang);
        block.setAttribution(attributionText(binding));
        block.setBusy(false);
        block.setVisible(binding.blockVisible);
        binding.button.setAttribution(null);
        binding.button.setLabel(
          t(locale(), binding.blockVisible ? 'hideTranslation' : 'showTranslation'),
        );
      } else {
        for (const state of binding.blocks) {
          if (state.translatedHtml === null) continue;
          if (!state.block) {
            state.block = createMinimalBlock(binding.sourceLang ?? 'en');
            if (state.element.tagName === 'LI') state.element.append(state.block.host);
            else state.element.after(state.block.host);
          }
          state.block.setHtml(state.translatedHtml);
          state.block.setBusy(false);
          state.block.setVisible(binding.blockVisible);
        }
        binding.button.setAttribution(attributionText(binding));
        binding.button.setLabel(
          t(locale(), binding.blockVisible ? 'hideTranslation' : 'showTranslation'),
        );
      }
    } else {
      for (const state of binding.blocks) {
        if (state.translatedHtml !== null) state.element.innerHTML = state.translatedHtml;
      }
      binding.button.setLabel(t(locale(), 'showOriginal'));
      binding.button.setAttribution(attributionText(binding));
    }
    binding.button.setStatus(null);
  }

  function applyOriginal(binding: PageBinding): void {
    if (bilingual()) {
      if (binding.block) {
        binding.block.setVisible(false);
      }
      for (const state of binding.blocks) {
        state.block?.setVisible(false);
      }
      binding.button.setLabel(t(locale(), 'showTranslation'));
    } else {
      for (const state of binding.blocks) {
        state.element.innerHTML = state.originalHtml;
      }
      binding.button.setLabel(t(locale(), 'translate'));
    }
    binding.button.setAttribution(null);
    binding.button.setStatus(null);
  }

  async function translateElementHtml(
    element: Element,
    source: string,
    target: string,
    onProgress: (fraction: number) => void,
  ): Promise<{ html: string; provider: string }> {
    const segment = protectElement(element);
    if (segment.text.replace(/⟦\d+⟧/g, '').trim() === '') {
      return { html: element.innerHTML, provider: 'local' };
    }
    const useHtml = segment.nodes.length > 0;
    const result = await engine.translate(useHtml ? segment.html : segment.text, source, target, {
      onDownloadProgress: onProgress,
      html: useHtml,
    });
    const restored = segment.restore(result.text, useHtml ? 'html' : 'text');
    if (restored.ok) return { html: restored.value, provider: result.provider };
    const out: string[] = [];
    let provider = result.provider;
    for (let i = 0; i < segment.parts.length; i++) {
      const part = segment.parts[i] ?? '';
      if (part.trim() === '') {
        out.push(part);
      } else {
        const partResult = await engine.translate(part, source, target, {
          onDownloadProgress: onProgress,
        });
        provider = partResult.provider;
        out.push(escapeHtml(partResult.text));
      }
      if (i < segment.nodes.length) out.push(segment.nodes[i] ?? '');
    }
    return { html: out.join('').trim(), provider };
  }

  async function translateBinding(binding: PageBinding, forcedSource?: string): Promise<void> {
    const runGeneration = generation;
    const runId = ++binding.runId;
    const stale = (): boolean =>
      destroyed || runGeneration !== generation || binding.runId !== runId;
    binding.status = 'translating';
    binding.button.setBusy(true);
    binding.button.setStatus(null);
    binding.button.setLabel(t(locale(), 'translating'));
    binding.block?.setBusy(true);
    for (const state of binding.blocks) state.block?.setBusy(true);
    const onProgress = (fraction: number): void => {
      binding.button.setLabel(
        t(locale(), 'downloadingModel', { percent: Math.round(fraction * 100) }),
      );
    };
    try {
      const text = textOfBlocks(binding.blocks.map((state) => state.element));
      const sample = detectionSample(text);
      const source =
        forcedSource ??
        binding.sourceLang ??
        resolvePostLanguage(binding.handle.lang, sample) ??
        detectLanguage(sample) ??
        null;
      if (!source) {
        throw new Error(t(locale(), 'unsupportedPair', { source: '?', target: targetLanguage() }));
      }
      binding.sourceLang = source;
      if (sameLanguage(source, targetLanguage())) {
        binding.status = 'original';
        binding.button.setLabel(t(locale(), 'translate'));
        binding.button.setStatus(t(locale(), 'alreadyTargetLanguage'));
        return;
      }
      let provider = 'local';
      for (const state of binding.blocks) {
        if (!state.element.isConnected) continue;
        const result = await translateElementHtml(
          state.element,
          source,
          targetLanguage(),
          onProgress,
        );
        provider = result.provider;
        state.translatedHtml = result.html;
        if (stale()) return;
      }
      binding.provider = provider;
      binding.status = 'translated';
      applyTranslated(binding);
    } catch (error) {
      if (stale()) return;
      binding.status = 'original';
      binding.button.setLabel(t(locale(), 'translate'));
      binding.button.setStatus(errorMessage(error, locale()));
    } finally {
      if (!stale()) {
        binding.button.setBusy(false);
        binding.block?.setBusy(false);
        for (const state of binding.blocks) state.block?.setBusy(false);
      }
    }
  }

  function onButtonClick(binding: PageBinding): void {
    if (binding.status === 'translating') return;
    if (binding.status === 'translated') {
      if (bilingual()) {
        binding.blockVisible = !binding.blockVisible;
        if (binding.blockVisible) applyTranslated(binding);
        else applyOriginal(binding);
      } else {
        binding.status = 'original';
        applyOriginal(binding);
      }
      return;
    }
    if (binding.blocks.some((state) => state.translatedHtml !== null)) {
      binding.status = 'translated';
      binding.blockVisible = true;
      applyTranslated(binding);
      return;
    }
    void translateBinding(binding);
  }

  function teardownBinding(binding: PageBinding): void {
    binding.runId += 1;
    for (const state of binding.blocks) {
      state.element.innerHTML = state.originalHtml;
      state.block?.host.remove();
      state.block = null;
    }
    binding.block?.host.remove();
    binding.block = null;
    binding.button.host.remove();
  }

  function setupHandle(handle: PageContentHandle): void {
    if (handle.kind === 'profile' && !settings.translateProfileBio) return;
    if (handle.kind === 'about' && !settings.translateAboutPage) return;
    const existing = bindings.get(handle.element);
    if (existing) {
      if (
        existing.handle.id === handle.id &&
        existing.handle.contentElement === handle.contentElement &&
        handle.element.isConnected
      ) {
        syncBinding(existing, handle);
        return;
      }
      teardownBinding(existing);
      bindings.delete(handle.element);
    }
    const text = textOfBlocks(handle.blocks);
    if (text === '') return;
    const sample = detectionSample(text);
    const effectiveLang = resolvePostLanguage(handle.lang, sample) ?? detectLanguage(sample);
    if (
      !needsTranslateButton(
        handle.lang,
        effectiveLang,
        targetLanguage(),
        settings.knownLanguages,
        forceShow(),
      )
    ) {
      return;
    }
    const button = createTranslateButton({
      document: doc,
      label: t(locale(), handle.kind === 'about' ? 'translatePage' : 'translate'),
      style: adapter?.buttonStyle ?? 'default',
      onClick: () => {
        const binding = bindings.get(handle.element);
        if (binding) onButtonClick(binding);
      },
    });
    const binding: PageBinding = {
      handle,
      button,
      block: null,
      blocks: handle.blocks.map((element) => ({
        element,
        originalHtml: element.innerHTML,
        translatedHtml: null,
        block: null,
      })),
      sourceLang: effectiveLang,
      status: 'original',
      provider: null,
      blockVisible: true,
      runId: 0,
    };
    bindings.set(handle.element, binding);
    placeButton(handle, button);
  }

  function syncBinding(binding: PageBinding, handle: PageContentHandle): void {
    binding.handle = handle;
    const current = new Set(handle.blocks);
    binding.blocks = binding.blocks.filter((state) => current.has(state.element));
    let added = false;
    for (const element of handle.blocks) {
      if (binding.blocks.some((state) => state.element === element)) continue;
      binding.blocks.push({
        element,
        originalHtml: element.innerHTML,
        translatedHtml: null,
        block: null,
      });
      added = true;
    }
    if (binding.blocks.length === 0) {
      teardownBinding(binding);
      bindings.delete(binding.handle.element);
      return;
    }
    if (added && binding.status === 'translated') {
      void translateBinding(binding);
    }
  }

  function scan(): void {
    if (destroyed) return;
    if (!adapter) adapter = detectAdapter(doc);
    if (!adapter || !doc.body) return;
    const handles = adapter.findPageContent?.(doc.body, doc) ?? [];
    const active = new Set(handles.map((handle) => handle.element));
    for (const [element, binding] of [...bindings]) {
      if (!element.isConnected || !active.has(element)) {
        teardownBinding(binding);
        bindings.delete(element);
      }
    }
    for (const handle of handles) setupHandle(handle);
  }

  function teardownAll(): void {
    for (const binding of bindings.values()) teardownBinding(binding);
    bindings.clear();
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

  const onRouteChange = (): void => {
    if (scanTimer) clearTimeout(scanTimer);
    scanTimer = setTimeout(() => {
      scanTimer = null;
      scan();
    }, 150);
  };
  const win = doc.defaultView;
  win?.addEventListener('popstate', onRouteChange);
  win?.addEventListener('hashchange', onRouteChange);

  scan();

  return {
    scan,
    updateSettings(next) {
      settings = next;
      generation += 1;
      teardownAll();
      scan();
    },
    destroy() {
      destroyed = true;
      generation += 1;
      observer?.disconnect();
      if (scanTimer) clearTimeout(scanTimer);
      win?.removeEventListener('popstate', onRouteChange);
      win?.removeEventListener('hashchange', onRouteChange);
      teardownAll();
    },
  };
}
