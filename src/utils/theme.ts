/**
 * Kumo's standalone stylesheet switches its design tokens with
 * `data-mode="dark"` on the root element. Keep that attribute in sync with
 * the OS/browser color scheme for extension pages.
 */
export function syncKumoColorMode(): void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const apply = (): void => {
    if (media.matches) document.documentElement.dataset.mode = 'dark';
    else delete document.documentElement.dataset.mode;
  };
  apply();
  media.addEventListener?.('change', apply);
}
