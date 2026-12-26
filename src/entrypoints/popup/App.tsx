import { useEffect, useState } from 'react';
import { Banner } from '@cloudflare/kumo/components/banner';
import { Button } from '@cloudflare/kumo/components/button';
import { Select } from '@cloudflare/kumo/components/select';
import { Switch } from '@cloudflare/kumo/components/switch';
import { GearSix, Info } from '@phosphor-icons/react';
import { browser } from 'wxt/browser';
import { resolveLocale, t } from '../../i18n';
import { extensionMessaging } from '../../messaging';
import {
  DEFAULT_SETTINGS,
  type EngineId,
  type InstanceInfo,
  type Settings,
} from '../../settings/schema';
import { settingsStore } from '../../settings/wxt-store';
import { instanceLabel } from '../../utils/nodeinfo';
import { matchPatternForOrigin } from '../../utils/site';

const MODEL_HOST_ORIGIN = 'https://storage.googleapis.com';

/**
 * Popup: per-site enable toggle (requests the optional host permission for
 * that origin + the model download host), NodeInfo instance identification,
 * engine quick switch, auto-translate quick toggle, link to options.
 */
export function App() {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [origin, setOrigin] = useState<string | null>(null);
  const [siteEnabled, setSiteEnabled] = useState(false);
  const [hasSites, setHasSites] = useState(false);
  const [notice, setNotice] = useState('');
  const [instance, setInstance] = useState<InstanceInfo | null>(null);
  const [detecting, setDetecting] = useState(false);

  const locale = resolveLocale(settings.uiLanguage);

  async function detect(targetOrigin: string) {
    setDetecting(true);
    try {
      const info = await extensionMessaging.sendMessage('getNodeInfo', { origin: targetOrigin });
      setInstance(info);
    } catch {
      // NodeInfo is best-effort; the site still works without it.
    } finally {
      setDetecting(false);
    }
  }

  useEffect(() => {
    void (async () => {
      setSettings(await settingsStore.getSettings());
      const local = await settingsStore.getLocalSettings();
      setHasSites(local.sites.length > 0);
      const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
      const url = tab?.url ? new URL(tab.url) : null;
      if (!url || (url.protocol !== 'https:' && url.protocol !== 'http:')) return;
      setOrigin(url.origin);
      const enabled = local.sites.includes(url.origin) && !local.disabledSites.includes(url.origin);
      setSiteEnabled(enabled);
      const cached = local.instances[url.origin];
      if (cached) setInstance(cached);
      if (enabled) void detect(url.origin);
    })();
  }, []);

  async function toggleSite(enabled: boolean) {
    if (!origin) return;
    try {
      if (enabled) {
        // Request permission before any await so the browser still sees the
        // click as the user gesture (required by Firefox/Chrome).
        const granted = await browser.permissions.request({
          origins: [matchPatternForOrigin(origin), `${MODEL_HOST_ORIGIN}/*`],
        });
        if (!granted) {
          setNotice(t(locale, 'popupPermissionDenied'));
          return;
        }
        const local = await settingsStore.getLocalSettings();
        await settingsStore.updateLocalSettings({
          sites: [...new Set([...local.sites, origin])],
          disabledSites: local.disabledSites.filter((s) => s !== origin),
        });
        setHasSites(true);
        void detect(origin);
      } else {
        const local = await settingsStore.getLocalSettings();
        await settingsStore.updateLocalSettings({
          disabledSites: [...new Set([...local.disabledSites, origin])],
        });
      }
      setNotice('');
      setSiteEnabled(enabled);
    } catch {
      setNotice(t(locale, 'popupPermissionDenied'));
    }
  }

  async function setPrimaryEngine(engine: EngineId) {
    const order = [engine, ...settings.engineOrder.filter((e) => e !== engine)];
    setSettings((prev) => ({ ...prev, engineOrder: order }));
    await settingsStore.updateSettings({ engineOrder: order });
  }

  async function toggleAuto(enabled: boolean) {
    setSettings((prev) => ({ ...prev, autoTranslate: enabled }));
    await settingsStore.updateSettings({ autoTranslate: enabled });
  }

  return (
    <div className="popup">
      <header className="popup-header">
        <img className="popup-logo" src={browser.runtime.getURL('/icons/icon-48.png')} alt="" />
        <h1>{t(locale, 'appName')}</h1>
      </header>

      {!hasSites ? (
        <Banner
          variant="default"
          size="sm"
          icon={<Info size={16} />}
          title={t(locale, 'localFirstNoticeTitle')}
          description={t(locale, 'localFirstNoticeBody')}
        />
      ) : null}

      {origin ? (
        <section className="popup-card">
          <div className="popup-row">
            <div className="popup-row-text">
              <span className="popup-label">{t(locale, 'popupSiteEnabled')}</span>
              <span className="popup-host">{new URL(origin).host}</span>
            </div>
            <Switch
              aria-label={t(locale, 'popupSiteEnabled')}
              checked={siteEnabled}
              onCheckedChange={(checked) => void toggleSite(checked)}
            />
          </div>
          <p className="popup-note">
            {t(locale, 'popupSiteInfo')}:{' '}
            {detecting
              ? t(locale, 'popupDetecting')
              : instance
                ? `${instanceLabel(instance)}${instance.isFediverse ? '' : ` (${t(locale, 'siteNotFediverse')})`}`
                : t(locale, 'popupSiteUnknown')}
          </p>
          <p className="popup-note">{t(locale, 'popupModelPermissionNote')}</p>
        </section>
      ) : (
        <p className="popup-note">{t(locale, 'popupNoSite')}</p>
      )}

      <section className="popup-card">
        <div className="popup-field">
          <span className="popup-label">{t(locale, 'popupEngine')}</span>
          <Select
            aria-label={t(locale, 'popupEngine')}
            size="sm"
            value={settings.engineOrder[0] ?? 'local'}
            items={[
              { value: 'local', label: t(locale, 'engineLocal') },
              { value: 'server', label: t(locale, 'engineServer') },
              { value: 'ai', label: t(locale, 'engineAi') },
            ]}
            onValueChange={(value) => {
              if (value) void setPrimaryEngine(value as EngineId);
            }}
          />
        </div>
        <div className="popup-row">
          <span className="popup-label">{t(locale, 'popupAutoTranslate')}</span>
          <Switch
            aria-label={t(locale, 'popupAutoTranslate')}
            checked={settings.autoTranslate}
            onCheckedChange={(checked) => void toggleAuto(checked)}
          />
        </div>
      </section>

      {notice ? <p className="popup-notice">{notice}</p> : null}

      <Button
        variant="secondary"
        icon={GearSix}
        onClick={() => void browser.runtime.openOptionsPage()}
      >
        {t(locale, 'openOptions')}
      </Button>
    </div>
  );
}
