import { useRef, useState } from 'react';
import { Badge } from '@cloudflare/kumo/components/badge';
import { Banner } from '@cloudflare/kumo/components/banner';
import { Button } from '@cloudflare/kumo/components/button';
import { Empty } from '@cloudflare/kumo/components/empty';
import { LayerCard } from '@cloudflare/kumo/components/layer-card';
import {
  Check,
  DownloadSimple,
  Globe,
  Info,
  MagnifyingGlass,
  Plus,
  Power,
  Trash,
  UploadSimple,
} from '@phosphor-icons/react';
import { browser } from 'wxt/browser';
import { t, type Locale } from '../../i18n';
import { extensionMessaging } from '../../messaging';
import type { LocalSettings } from '../../settings/schema';
import { instanceLabel } from '../../utils/nodeinfo';
import {
  SUGGESTED_SITES,
  matchPatternForOrigin,
  parseSiteImport,
  parseSiteList,
  type ParsedSiteImport,
} from '../../utils/site';
import { StatusBanner, type StatusMessage } from './StatusBanner';

const MODEL_HOST_ORIGIN = 'https://storage.googleapis.com';

export interface SitesSectionProps {
  locale: Locale;
  localSettings: LocalSettings;
  onUpdateLocalSettings: (patch: Partial<LocalSettings>) => Promise<void>;
}

export function SitesSection(props: SitesSectionProps) {
  const { locale, localSettings } = props;
  const [busy, setBusy] = useState<string | null>(null);
  const [status, setStatus] = useState<StatusMessage | null>(null);
  const [batchInput, setBatchInput] = useState('');
  const [pendingImport, setPendingImport] = useState<ParsedSiteImport | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function setEnabled(origin: string, enabled: boolean) {
    const disabledSites = enabled
      ? localSettings.disabledSites.filter((s) => s !== origin)
      : [...new Set([...localSettings.disabledSites, origin])];
    await props.onUpdateLocalSettings({ disabledSites });
  }

  async function identify(origin: string) {
    setBusy(origin);
    setStatus({ kind: 'info', text: t(locale, 'siteChecking') });
    try {
      const info = await extensionMessaging.sendMessage('getNodeInfo', { origin, refresh: true });
      const label = instanceLabel(info);
      setStatus({
        kind: 'success',
        text: `${origin}: ${label || t(locale, 'popupSiteUnknown')} · ${
          info.isFediverse ? t(locale, 'siteFediverse') : t(locale, 'siteNotFediverse')
        }`,
      });
    } catch (error) {
      setStatus({
        kind: 'error',
        text: t(locale, 'siteCheckFailed', {
          reason: error instanceof Error ? error.message : String(error),
        }),
      });
    } finally {
      setBusy(null);
    }
  }

  async function remove(origin: string) {
    try {
      await browser.permissions.remove({ origins: [matchPatternForOrigin(origin)] });
    } catch {
      // permission may already be gone
    }
    await props.onUpdateLocalSettings({
      sites: localSettings.sites.filter((s) => s !== origin),
      disabledSites: localSettings.disabledSites.filter((s) => s !== origin),
    });
  }

  /**
   * Request host permission for the new origins (plus the model download
   * host) and add them to local settings. Must be called directly from a
   * click handler so the permission request still counts as a user gesture.
   * Returns the number added, or null when permission was denied.
   */
  async function addSites(
    origins: string[],
    disabledSites: string[],
    busyKey: string,
  ): Promise<number | null> {
    const newOrigins = origins.filter((origin) => !localSettings.sites.includes(origin));
    if (newOrigins.length === 0) return 0;
    setBusy(busyKey);
    try {
      const granted = await browser.permissions
        .request({
          origins: [
            ...new Set([...newOrigins.map(matchPatternForOrigin), `${MODEL_HOST_ORIGIN}/*`]),
          ],
        })
        .catch(() => false);
      if (!granted) return null;
      const nextSites = [...new Set([...localSettings.sites, ...newOrigins])];
      const nextDisabled = new Set(
        localSettings.disabledSites.filter((site) => !newOrigins.includes(site)),
      );
      for (const origin of newOrigins) {
        if (disabledSites.includes(origin)) nextDisabled.add(origin);
      }
      await props.onUpdateLocalSettings({
        sites: nextSites,
        disabledSites: [...nextDisabled],
      });
      return newOrigins.length;
    } finally {
      setBusy(null);
    }
  }

  async function addSuggested(origin: string) {
    const added = await addSites([origin], [], origin);
    if (added === null) {
      setStatus({ kind: 'error', text: t(locale, 'sitesBatchPermissionDenied') });
    } else if (added === 0) {
      setStatus({ kind: 'info', text: t(locale, 'sitesBatchNone') });
    } else {
      setStatus({ kind: 'success', text: t(locale, 'sitesBatchAdded', { count: added }) });
    }
  }

  async function addFromInput() {
    const parsed = parseSiteList(batchInput);
    if (parsed.origins.length === 0) {
      setStatus({
        kind: 'error',
        text: parsed.invalid.length
          ? t(locale, 'sitesBatchInvalid', { items: parsed.invalid.join(', ') })
          : t(locale, 'sitesBatchNone'),
      });
      return;
    }
    const added = await addSites(parsed.origins, [], 'batch');
    if (added === null) {
      setStatus({ kind: 'error', text: t(locale, 'sitesBatchPermissionDenied') });
      return;
    }
    if (added === 0) {
      setStatus({ kind: 'info', text: t(locale, 'sitesBatchNone') });
      return;
    }
    setBatchInput('');
    const base = t(locale, 'sitesBatchAdded', { count: added });
    setStatus({
      kind: 'success',
      text: parsed.invalid.length
        ? `${base} · ${t(locale, 'sitesBatchInvalid', { items: parsed.invalid.join(', ') })}`
        : base,
    });
  }

  function exportSites() {
    if (localSettings.sites.length === 0) {
      setStatus({ kind: 'info', text: t(locale, 'sitesExportEmpty') });
      return;
    }
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      sites: localSettings.sites,
      disabledSites: localSettings.disabledSites.filter((site) =>
        localSettings.sites.includes(site),
      ),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'transtodon-sites.json';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus({
      kind: 'success',
      text: t(locale, 'sitesExportDone', { count: localSettings.sites.length }),
    });
  }

  async function onImportFile(file: File | undefined) {
    if (!file) return;
    const text = await file.text().catch(() => '');
    const parsed = parseSiteImport(text);
    if (parsed.origins.length === 0) {
      setPendingImport(null);
      setStatus({
        kind: 'error',
        text: parsed.invalid.length
          ? t(locale, 'sitesImportInvalid')
          : t(locale, 'sitesImportEmpty'),
      });
      return;
    }
    setPendingImport(parsed);
    setStatus({
      kind: 'info',
      text: t(locale, 'sitesImportPending', { count: parsed.origins.length }),
    });
  }

  async function applyImport() {
    if (!pendingImport) return;
    const newOrigins = pendingImport.origins.filter(
      (origin) => !localSettings.sites.includes(origin),
    );
    setBusy('import');
    try {
      if (newOrigins.length > 0) {
        const granted = await browser.permissions
          .request({
            origins: [
              ...new Set([...newOrigins.map(matchPatternForOrigin), `${MODEL_HOST_ORIGIN}/*`]),
            ],
          })
          .catch(() => false);
        if (!granted) {
          setStatus({ kind: 'error', text: t(locale, 'sitesImportPermissionDenied') });
          return;
        }
      }
      const nextSites = [...new Set([...localSettings.sites, ...pendingImport.origins])];
      const nextDisabled = new Set(
        localSettings.disabledSites.filter((site) => !pendingImport.origins.includes(site)),
      );
      for (const origin of pendingImport.origins) {
        if (pendingImport.disabledSites.includes(origin)) nextDisabled.add(origin);
      }
      await props.onUpdateLocalSettings({
        sites: nextSites,
        disabledSites: [...nextDisabled],
      });
      setStatus({
        kind: 'success',
        text: t(locale, 'sitesImportDone', { count: pendingImport.origins.length }),
      });
      setPendingImport(null);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="form-stack">
      <Banner
        variant="secondary"
        size="sm"
        icon={<Info size={16} />}
        description={t(locale, 'sitesNote')}
      />

      <LayerCard className="card">
        <div className="card-header">
          <h2>{t(locale, 'sitesSuggested')}</h2>
          <p className="hint">{t(locale, 'sitesSuggestedNote')}</p>
        </div>
        <div className="suggested-sites">
          {SUGGESTED_SITES.map((origin) => {
            const added = localSettings.sites.includes(origin);
            return (
              <Button
                key={origin}
                variant="secondary"
                size="sm"
                icon={added ? Check : Plus}
                loading={busy === origin}
                disabled={added || busy !== null}
                onClick={() => void addSuggested(origin)}
              >
                {added ? `${origin} · ${t(locale, 'siteAdded')}` : origin}
              </Button>
            );
          })}
        </div>
      </LayerCard>

      <LayerCard className="card">
        <div className="card-header">
          <h2>{t(locale, 'sitesBatchTitle')}</h2>
          <p className="hint">{t(locale, 'sitesBatchHint')}</p>
        </div>
        <div className="form-stack">
          <textarea
            className="sites-textarea"
            aria-label={t(locale, 'sitesBatchInputLabel')}
            placeholder={t(locale, 'sitesBatchPlaceholder')}
            rows={4}
            value={batchInput}
            onChange={(event) => setBatchInput(event.target.value)}
          />
          <div className="button-row">
            <Button
              variant="primary"
              icon={Plus}
              loading={busy === 'batch'}
              disabled={busy !== null}
              onClick={() => void addFromInput()}
            >
              {t(locale, 'sitesBatchAdd')}
            </Button>
            <Button
              variant="secondary"
              icon={DownloadSimple}
              disabled={localSettings.sites.length === 0}
              onClick={exportSites}
            >
              {t(locale, 'sitesExport')}
            </Button>
            <Button
              variant="secondary"
              icon={UploadSimple}
              disabled={busy !== null}
              onClick={() => fileInputRef.current?.click()}
            >
              {t(locale, 'sitesImport')}
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,.txt,application/json,text/plain"
              className="visually-hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                void onImportFile(file);
              }}
            />
          </div>
          <p className="hint">{t(locale, 'sitesImportHint')}</p>
          {pendingImport ? (
            <div className="import-pending">
              <span>
                {t(locale, 'sitesImportPending', { count: pendingImport.origins.length })}
              </span>
              <Button
                variant="primary"
                icon={UploadSimple}
                loading={busy === 'import'}
                disabled={busy !== null}
                onClick={() => void applyImport()}
              >
                {t(locale, 'sitesImportConfirm')}
              </Button>
            </div>
          ) : null}
        </div>
      </LayerCard>

      {localSettings.sites.length === 0 ? (
        <Empty
          size="sm"
          icon={<Globe size={36} />}
          title={t(locale, 'sitesEmpty')}
          className="sites-empty"
        />
      ) : (
        <LayerCard className="card">
          <div className="card-header">
            <h2>{t(locale, 'sitesTitle')}</h2>
          </div>
          <ul className="site-list">
            {localSettings.sites.map((origin) => {
              const enabled = !localSettings.disabledSites.includes(origin);
              const info = localSettings.instances[origin];
              return (
                <li key={origin}>
                  <div className="site-info">
                    <div className="site-origin">
                      <strong>{origin}</strong>
                      <Badge variant={enabled ? 'success' : 'secondary'}>
                        {enabled ? t(locale, 'siteEnabledLabel') : t(locale, 'siteDisabledLabel')}
                      </Badge>
                    </div>
                    {info ? <span className="hint">{instanceLabel(info)}</span> : null}
                  </div>
                  <div className="site-actions">
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={MagnifyingGlass}
                      loading={busy === origin}
                      disabled={busy === origin}
                      onClick={() => void identify(origin)}
                    >
                      {t(locale, 'siteCheck')}
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={Power}
                      onClick={() => void setEnabled(origin, !enabled)}
                    >
                      {enabled ? t(locale, 'siteDisable') : t(locale, 'siteEnable')}
                    </Button>
                    <Button
                      variant="secondary-destructive"
                      size="sm"
                      icon={Trash}
                      onClick={() => void remove(origin)}
                    >
                      {t(locale, 'siteRemove')}
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </LayerCard>
      )}
      <StatusBanner status={status} />
    </div>
  );
}
