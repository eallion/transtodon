/**
 * Bilingual (双语对照) translation block (PLAN §1.3, stage 3): original
 * text stays, the translation expands below it. The header row carries
 * a source-language dropdown — changing it re-translates immediately —
 * plus target language and attribution. Decoration: left border /
 * light background / none, per settings.
 *
 * Native DOM + Shadow DOM, like the translate button. The translated
 * body HTML is set via innerHTML; it is built by the controller from
 * escaped engine output with protected original nodes restored.
 */
import type { DecorationStyle } from '../settings/schema';

export interface TranslationBlock {
  host: HTMLElement;
  setHtml(html: string): void;
  setSourceLanguage(code: string): void;
  setAttribution(text: string | null): void;
  setBusy(busy: boolean): void;
  setVisible(visible: boolean): void;
}

export interface LanguageChoice {
  code: string;
  label: string;
}

const STYLES = `
  :host { display: block; margin: 6px 0; font: inherit; color: inherit; }
  :host([hidden]) { display: none; }
  .block { padding: 2px 0 2px 10px; }
  :host([data-mt-decoration="line"]) .block {
    border-left: 3px solid var(--mt-accent, rgba(127, 127, 127, 0.55));
  }
  :host([data-mt-decoration="background"]) .block {
    background: rgba(127, 127, 127, 0.12); border-radius: 8px; padding: 8px 10px;
  }
  :host([data-mt-decoration="none"]) .block { padding-left: 0; }
  .head {
    display: flex; align-items: center; gap: 6px; flex-wrap: wrap;
    font-size: 0.82em; opacity: 0.85; margin-bottom: 4px;
  }
  select {
    font: inherit; color: inherit; background: transparent;
    border: 1px solid rgba(127, 127, 127, 0.45); border-radius: 6px; padding: 1px 4px;
  }
  select:focus-visible { outline: 2px solid var(--mt-accent, currentColor); outline-offset: 1px; }
  .attribution { opacity: 0.7; }
  .body p { margin: 0 0 0.6em; }
  .body p:last-child { margin-bottom: 0; }
  .body[aria-busy="true"] { opacity: 0.55; }
`;

export function createTranslationBlock(options: {
  document: Document;
  decoration: DecorationStyle;
  sourceLanguages: LanguageChoice[];
  sourceLanguage: string;
  targetLabel: string;
  sourceLabel: string;
  onSourceChange: (code: string) => void;
  /** Hide the header row (used for per-block page translations). */
  minimal?: boolean;
}): TranslationBlock {
  const doc = options.document;
  const host = doc.createElement('div');
  host.setAttribute('data-mt-host', 'translation');
  host.setAttribute('data-mt-decoration', options.decoration);
  // Clicks/selects inside the block must not trigger the host page's post
  // click handler (shadow DOM retargets the target to this host).
  // Mastodon v4's legacy StatusContent opens the post on mouseup when the
  // event target is not a light-DOM button/link/label; shadow DOM retargets
  // the target to this host, so stop the pointer sequence here as well.
  for (const type of [
    'pointerdown',
    'pointerup',
    'pointercancel',
    'touchstart',
    'touchend',
    'mousedown',
    'mouseup',
    'click',
    'auxclick',
  ] as const) {
    host.addEventListener(type, (event) => event.stopPropagation());
  }
  const shadow = host.attachShadow({ mode: 'open' });

  const style = doc.createElement('style');
  style.textContent = STYLES;

  const block = doc.createElement('div');
  block.className = 'block';

  const head = doc.createElement('div');
  head.className = 'head';

  const select = doc.createElement('select');
  select.setAttribute('aria-label', options.sourceLabel);
  select.setAttribute('data-mt-source-select', 'true');
  for (const choice of options.sourceLanguages) {
    const option = doc.createElement('option');
    option.value = choice.code;
    option.textContent = choice.label;
    select.append(option);
  }
  select.value = options.sourceLanguage;
  select.addEventListener('change', () => options.onSourceChange(select.value));

  const arrow = doc.createElement('span');
  arrow.textContent = '→';
  arrow.setAttribute('aria-hidden', 'true');

  const target = doc.createElement('span');
  target.textContent = options.targetLabel;

  const attribution = doc.createElement('span');
  attribution.className = 'attribution';
  attribution.hidden = true;

  head.append(select, arrow, target, attribution);

  const body = doc.createElement('div');
  body.className = 'body';

  if (options.minimal) block.append(body);
  else block.append(head, body);
  shadow.append(style, block);

  return {
    host,
    setHtml(html) {
      body.innerHTML = html;
    },
    setSourceLanguage(code) {
      if (![...select.options].some((o) => o.value === code)) {
        const option = doc.createElement('option');
        option.value = code;
        option.textContent = code;
        select.prepend(option);
      }
      select.value = code;
    },
    setAttribution(text) {
      attribution.textContent = text ?? '';
      attribution.hidden = !text;
    },
    setBusy(busy) {
      body.setAttribute('aria-busy', String(busy));
      select.disabled = busy;
    },
    setVisible(visible) {
      host.hidden = !visible;
    },
  };
}
