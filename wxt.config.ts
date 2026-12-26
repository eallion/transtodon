import { createRequire } from 'node:module';
import { defineConfig } from 'wxt';

const require = createRequire(import.meta.url);
const bergamotWasm = require.resolve('@anylang/bergamot-wasm/wasm');

// See https://wxt.dev/api/config.html
export default defineConfig({
  srcDir: 'src',
  manifest: ({ browser }) => ({
    name: 'Transtodon',
    description:
      'Local-first translation for Mastodon and the Fediverse. Translate posts on your device; optional self-hosted or AI engines.',
    // Minimal permissions: storage for settings/cache, scripting to register
    // the content script only on user-authorized instance origins, activeTab
    // so the popup can read the current tab's origin. Chrome additionally
    // needs `offscreen` to host the on-device translation engines (Chrome
    // Translator API and the bergamot WASM worker) outside the service worker.
    // No <all_urls>; host access is requested per-domain at runtime.
    permissions:
      browser === 'chrome'
        ? ['storage', 'scripting', 'activeTab', 'offscreen']
        : ['storage', 'scripting', 'activeTab'],
    // https for instances/remotes; http only so LAN translation servers can be
    // granted per-origin at runtime.
    optional_host_permissions: ['https://*/*', 'http://*/*'],
    // bergamot runs as WebAssembly in extension pages, which requires
    // 'wasm-unsafe-eval'. This only permits WASM compilation; remote code
    // remains forbidden.
    content_security_policy: {
      extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'",
    },
    icons: {
      16: 'icons/icon-16.png',
      32: 'icons/icon-32.png',
      48: 'icons/icon-48.png',
      128: 'icons/icon-128.png',
    },
    // Firefox-only keys (gecko id + no-data-collection declaration); omitted
    // from the Chrome manifest so Chrome does not warn about an unrecognized
    // manifest key.
    ...(browser === 'firefox'
      ? {
          browser_specific_settings: {
            gecko: {
              id: 'transtodon@eallion.com',
              strict_min_version: '142.0',
              data_collection_permissions: {
                // Local mode keeps text on-device, but the optional
                // LibreTranslate / OpenAI-compatible engines transmit post
                // text and the user's API key to the endpoint the user
                // configured. Declare both categories accurately.
                required: ['websiteContent', 'authenticationInfo'],
              },
            },
          },
        }
      : {}),
    action: {
      default_title: 'Transtodon',
    },
  }),
  zip: {
    // AMO source zip should contain buildable sources, not generated release
    // artifacts or archived mockups.
    excludeSources: ['release/**', 'store/screenshots/mock/**'],
  },
  hooks: {
    // Chrome hosts the local engines in an offscreen document; Firefox's
    // MV3 background event page hosts them directly, so the offscreen
    // entrypoint (and its duplicate WASM asset) is Chrome-only.
    'entrypoints:found': (wxt, infos) => {
      if (wxt.config.browser !== 'firefox') return;
      const index = infos.findIndex((info) => info.name === 'offscreen');
      if (index >= 0) infos.splice(index, 1);
    },
    // WXT adds a runtime-registered content script's `matches` to
    // host_permissions; we deliberately use optional_host_permissions +
    // per-domain runtime grants instead, so strip it back out.
    'build:manifestGenerated': (_wxt, manifest) => {
      delete manifest.host_permissions;
    },
    // Emit the bergamot WASM binary as a separate file instead of letting
    // Vite inline it into the worker bundle (lib-mode builds inline assets,
    // which would make the Firefox worker a >5 MB JS file that AMO's linter
    // refuses to parse).
    'build:publicAssets': (_wxt, files) => {
      files.push({
        relativeDest: 'bergamot-translator-worker.wasm',
        absoluteSrc: bergamotWasm,
      });
    },
  },
});
