/**
 * Injected translate button (native DOM + Shadow DOM, PLAN §0.3/§1.2).
 * The host element carries `data-mt-host` so adapters/controllers can
 * recognise (and ignore) our own UI. Attribution and status text live in
 * the same shadow root, on the button's row.
 *
 * The button is a real pill/button at rest (not a bare text link), with
 * per-software variants that follow the host UI's accent colour, radius
 * and weight. Short posts hide the button until the status is hovered or
 * focused (see short-content.ts).
 */
import type { ButtonStyle } from './button-style';

export interface TranslateButton {
  host: HTMLElement;
  setLabel(label: string): void;
  setBusy(busy: boolean): void;
  /** Grey attribution text after the button, e.g. 由本地模型翻译自英语. */
  setAttribution(text: string | null): void;
  /** Error/status text after the button. */
  setStatus(text: string | null): void;
}

const STYLES = `
  :host { display: block; margin: 4px 0; max-width: 100%; font: inherit; color: inherit; }
  :host([data-mt-short]:not([data-mt-revealed])) { display: none; }
  @media (hover: none) {
    :host([data-mt-short]:not([data-mt-revealed])) { display: block; }
  }
  .row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  button {
    --mt-btn-accent: var(--mt-accent, currentColor);
    display: inline-flex; align-items: center; justify-content: center; gap: 6px;
    font: inherit; font-weight: 600; font-size: 0.9em; line-height: 1.2;
    color: currentColor;
    color: color-mix(in srgb, var(--mt-btn-accent) 86%, currentColor);
    background: rgba(127, 127, 127, 0.08);
    background: color-mix(in srgb, var(--mt-btn-accent) 7%, transparent);
    border: 1px solid rgba(127, 127, 127, 0.26);
    border-color: color-mix(in srgb, var(--mt-btn-accent) 24%, transparent);
    padding: 5px 12px; margin-left: 0; max-width: 100%; border-radius: 999px;
    box-shadow: none; text-shadow: none; text-transform: none; letter-spacing: normal;
    cursor: pointer; white-space: nowrap;
    transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
  }
  button::before {
    content: '文A' / '';
    font-size: 0.82em; font-weight: 700; letter-spacing: -0.04em; line-height: 1; opacity: 0.9;
  }
  button:hover:not(:disabled) {
    background: rgba(127, 127, 127, 0.14);
    background: color-mix(in srgb, var(--mt-btn-accent) 13%, transparent);
    border-color: color-mix(in srgb, var(--mt-btn-accent) 38%, transparent);
  }
  button:active:not(:disabled) {
    background: color-mix(in srgb, var(--mt-btn-accent) 19%, transparent);
  }
  button:focus-visible { outline: 2px solid var(--mt-btn-accent); outline-offset: 2px; }
  button:disabled { cursor: progress; opacity: 0.6; }
  .attribution, .status { font-size: 0.82em; opacity: 0.65; }
  .status { color: #d33; opacity: 0.9; }

  /* Mastodon / glitch-soc: accent ghost button, pill, bold (Mastodon v5 Button). */
  :host([data-mt-style='mastodon']) button {
    --mt-btn-accent: var(--color-text-brand, #6364ff);
    border-radius: var(--radius-round, 999px);
    font-weight: 700;
  }
  :host([data-mt-style='mastodon']) button:hover:not(:disabled) {
    background: var(--color-bg-brand-soft, color-mix(in srgb, var(--mt-btn-accent) 13%, transparent));
  }

  /* Misskey / Sharkey / Firefish / Iceshrimp: accent button, 6px radius. */
  :host([data-mt-style='misskey']) button {
    --mt-btn-accent: var(--MI_THEME-accent, #86b300);
    border-radius: 6px;
    font-weight: 600;
  }

  /* Pixelfed: accent pill. */
  :host([data-mt-style='pixelfed']) button {
    --mt-btn-accent: var(--color-accent, #4da3ff);
    border-radius: 999px;
    font-weight: 600;
  }

  /* Akkoma / Pleroma-FE: accent pill. */
  :host([data-mt-style='pleroma']) button {
    --mt-btn-accent: var(--accent, #6364ff);
    border-radius: 999px;
    font-weight: 600;
  }

  /* Lemmy / PieFed: Bootstrap-style primary pill. */
  :host([data-mt-style='lemmy']) button {
    --mt-btn-accent: var(--bs-primary, #0d6efd);
    border-radius: 999px;
    font-weight: 600;
  }

  /* PeerTube: orange accent, compact 4px radius. */
  :host([data-mt-style='peertube']) button {
    --mt-btn-accent: var(--mainColor, #f1680d);
    border-radius: 4px;
    font-weight: 600;
  }

  /* WriteFreely: restrained accent, 4px radius. */
  :host([data-mt-style='writefreely']) button {
    --mt-btn-accent: var(--accent, #1a1a1a);
    border-radius: 4px;
    font-weight: 600;
  }

  /* Friendica: link accent, 4px radius. */
  :host([data-mt-style='friendica']) button {
    --mt-btn-accent: var(--link-color, #2e86c1);
    border-radius: 4px;
    font-weight: 600;
  }

  /* NodeBB: Bootstrap-style primary, 4px radius. */
  :host([data-mt-style='nodebb']) button {
    --mt-btn-accent: var(--bs-primary, #2a6df4);
    border-radius: 4px;
    font-weight: 600;
  }
`;

export function createTranslateButton(options: {
  document: Document;
  label: string;
  onClick: () => void;
  style?: ButtonStyle;
  short?: boolean;
}): TranslateButton {
  const host = options.document.createElement('span');
  host.setAttribute('data-mt-host', 'button');
  host.setAttribute('data-mt-style', options.style ?? 'default');
  if (options.short) host.setAttribute('data-mt-short', 'true');
  // Keep clicks on our UI from reaching the host page's post click handler
  // (Mastodon opens the status detail when the click target is not inside
  // an <a>/<button>; shadow DOM retargets the target to this host).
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

  const style = options.document.createElement('style');
  style.textContent = STYLES;

  const row = options.document.createElement('span');
  row.className = 'row';

  const button = options.document.createElement('button');
  button.type = 'button';
  let currentLabel = options.label;
  const renderLabel = (): void => {
    button.textContent = currentLabel;
    button.setAttribute('aria-label', currentLabel);
    button.title = currentLabel;
  };
  renderLabel();
  button.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    options.onClick();
  });

  const attribution = options.document.createElement('span');
  attribution.className = 'attribution';
  attribution.hidden = true;

  const status = options.document.createElement('span');
  status.className = 'status';
  status.hidden = true;
  status.setAttribute('role', 'status');

  row.append(button, attribution, status);
  shadow.append(style, row);

  return {
    host,
    setLabel(label) {
      currentLabel = label;
      renderLabel();
    },
    setBusy(busy) {
      button.disabled = busy;
      button.setAttribute('aria-busy', String(busy));
    },
    setAttribution(text) {
      attribution.textContent = text ?? '';
      attribution.hidden = !text;
    },
    setStatus(text) {
      status.textContent = text ?? '';
      status.hidden = !text;
    },
  };
}
