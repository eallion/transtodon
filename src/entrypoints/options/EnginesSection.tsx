/**
 * Options "Translation engines" section: engine priority ordering, local
 * engine status, downloaded bergamot pack management, LibreTranslate and
 * OpenAI-compatible configuration with test-connection buttons.
 *
 * Server/AI config (incl. API keys) is saved to local storage only.
 * Before a test connection or pack download we request the optional host
 * permission for that origin; the request must happen in the click handler
 * to count as a user gesture.
 */
import { useEffect, useState } from 'react';
import { Badge } from '@cloudflare/kumo/components/badge';
import { Button } from '@cloudflare/kumo/components/button';
import { Input } from '@cloudflare/kumo/components/input';
import { LayerCard } from '@cloudflare/kumo/components/layer-card';
import { Select } from '@cloudflare/kumo/components/select';
import { ArrowDown, ArrowUp, DownloadSimple, PlugsConnected, Trash } from '@phosphor-icons/react';
import { browser } from 'wxt/browser';
import { AiEngine } from '../../engines/ai-api';
import { bergamotPair } from '../../engines/local-bergamot';
import { moveEngine } from '../../engines/index';
import type { ModelPackMeta } from '../../engines/model-store';
import { ServerEngine } from '../../engines/server';
import { t, type Locale, type MessageKey } from '../../i18n';
import { eventsMessaging, extensionMessaging, type EngineStatus } from '../../messaging';
import {
  LANGUAGE_OPTIONS,
  type EngineId,
  type LocalSettings,
  type Settings,
} from '../../settings/schema';
import {
  languageDisplayName,
  normalizeForTranslator,
  primarySubtag,
  resolveTargetLanguage,
} from '../../utils/language';
import { matchPatternForOrigin } from '../../utils/site';
import { StatusBanner, type StatusMessage } from './StatusBanner';

const ENGINE_LABELS: Record<EngineId, MessageKey> = {
  local: 'engineLocal',
  server: 'engineServer',
  ai: 'engineAi',
};

const MODEL_HOST_ORIGIN = 'https://storage.googleapis.com';

export interface EnginesSectionProps {
  locale: Locale;
  settings: Settings;
  localSettings: LocalSettings;
  onUpdateSettings: (patch: Partial<Settings>) => Promise<void>;
  onUpdateLocalSettings: (patch: Partial<LocalSettings>) => Promise<void>;
}

async function requestOriginPermission(url: string): Promise<boolean> {
  try {
    const origin = new URL(url).origin;
    return await browser.permissions.request({ origins: [matchPatternForOrigin(origin)] });
  } catch {
    // Not a valid URL or no permissions API (plain-page dev): let the
    // fetch itself surface the real error.
    return true;
  }
}

function formatMb(bytes: number): string {
  return (bytes / 1024 / 1024).toFixed(1);
}

function packTargetFromSetting(setting: string): string {
  const resolved = resolveTargetLanguage(setting);
  if (LANGUAGE_OPTIONS.includes(resolved)) return resolved;
  const normalized = normalizeForTranslator(resolved);
  if (normalized === 'zh-Hans') return 'zh-CN';
  if (normalized === 'zh-Hant') return 'zh-TW';
  const primary = primarySubtag(resolved);
  return LANGUAGE_OPTIONS.find((code) => code === primary) ?? 'zh-CN';
}

export function EnginesSection(props: EnginesSectionProps) {
  const { locale, settings, localSettings } = props;
  const [packs, setPacks] = useState<ModelPackMeta[]>([]);
  const [packTarget, setPackTarget] = useState(() =>
    packTargetFromSetting(settings.targetLanguage),
  );
  const [packSource, setPackSource] = useState(() =>
    packTargetFromSetting(settings.targetLanguage) === 'en' ? 'zh-CN' : 'en',
  );
  const [packStatus, setPackStatus] = useState<StatusMessage | null>(null);
  const [serverStatus, setServerStatus] = useState<StatusMessage | null>(null);
  const [aiStatus, setAiStatus] = useState<StatusMessage | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [engineStatus, setEngineStatus] = useState<EngineStatus | null>(null);
  const [statusError, setStatusError] = useState('');

  const targetLanguage = resolveTargetLanguage(settings.targetLanguage);

  async function refreshPacks() {
    try {
      setPacks(await extensionMessaging.sendMessage('listModels'));
    } catch {
      setPacks([]);
    }
  }

  async function refreshStatus() {
    try {
      setStatusError('');
      const status = await extensionMessaging.sendMessage('getEngineStatus', {
        source: packSource,
        target: packTarget,
      });
      setEngineStatus(status);
    } catch (error) {
      setStatusError(
        t(locale, 'localStatusError', {
          reason: error instanceof Error ? error.message : String(error),
        }),
      );
    }
  }

  useEffect(() => {
    void refreshPacks();
  }, []);

  useEffect(() => {
    void refreshStatus();
  }, [packSource, packTarget]);

  useEffect(() => {
    return eventsMessaging.onMessage('modelProgress', ({ data }) => {
      if (data.source !== packSource || data.target !== packTarget) return;
      setPackStatus({
        kind: 'info',
        text: t(locale, 'packDownloading', { percent: Math.round(data.fraction * 100) }),
      });
    });
  }, [locale, packSource, packTarget]);

  async function downloadPack() {
    setBusy('pack');
    setPackStatus(null);
    try {
      const granted = await browser.permissions
        .request({ origins: [`${MODEL_HOST_ORIGIN}/*`] })
        .catch(() => true);
      if (!granted) {
        setPackStatus({ kind: 'error', text: t(locale, 'permissionDeniedEngine') });
        return;
      }
      await extensionMessaging.sendMessage('downloadModel', {
        source: packSource,
        target: packTarget,
      });
      setPackStatus({
        kind: 'success',
        text: t(locale, 'packDownloaded', { pair: bergamotPair(packSource, packTarget) }),
      });
      await refreshPacks();
      await refreshStatus();
    } catch (error) {
      setPackStatus({
        kind: 'error',
        text: t(locale, 'packDownloadFailed', {
          reason: error instanceof Error ? error.message : String(error),
        }),
      });
    } finally {
      setBusy(null);
    }
  }

  async function deletePack(pair: string) {
    await extensionMessaging.sendMessage('deleteModel', { pair }).catch(() => undefined);
    setPackStatus({ kind: 'success', text: t(locale, 'packDeleted', { pair }) });
    await refreshPacks();
    await refreshStatus();
  }

  async function testServer() {
    setBusy('server');
    setServerStatus({ kind: 'info', text: t(locale, 'testing') });
    try {
      const cfg = localSettings.server;
      if (!cfg.baseUrl.trim()) {
        setServerStatus({
          kind: 'error',
          text: t(locale, 'testFailed', { reason: t(locale, 'serverBaseUrl') }),
        });
        return;
      }
      if (!(await requestOriginPermission(cfg.baseUrl))) {
        setServerStatus({ kind: 'error', text: t(locale, 'permissionDeniedEngine') });
        return;
      }
      const result = await new ServerEngine(cfg).testConnection(targetLanguage);
      setServerStatus({
        kind: 'success',
        text: t(locale, 'testOk', { sample: result.sample ?? '' }),
      });
    } catch (error) {
      setServerStatus({
        kind: 'error',
        text: t(locale, 'testFailed', {
          reason: error instanceof Error ? error.message : String(error),
        }),
      });
    } finally {
      setBusy(null);
    }
  }

  async function testAi() {
    setBusy('ai');
    setAiStatus({ kind: 'info', text: t(locale, 'testing') });
    try {
      if (!(await requestOriginPermission(localSettings.ai.baseUrl))) {
        setAiStatus({ kind: 'error', text: t(locale, 'permissionDeniedEngine') });
        return;
      }
      const result = await new AiEngine(localSettings.ai).testConnection(targetLanguage);
      setAiStatus({
        kind: 'success',
        text: t(locale, 'testOk', { sample: result.sample ?? '' }),
      });
    } catch (error) {
      setAiStatus({
        kind: 'error',
        text: t(locale, 'testFailed', {
          reason: error instanceof Error ? error.message : String(error),
        }),
      });
    } finally {
      setBusy(null);
    }
  }

  const server = localSettings.server;
  const ai = localSettings.ai;

  function localStatusText(): string {
    if (statusError) return statusError;
    if (!engineStatus) return t(locale, 'localStatusLoading');
    const parts: string[] = [];
    const chrome = engineStatus.local.chromeTranslator;
    if (chrome === 'available') parts.push(t(locale, 'localChromeReady'));
    else if (chrome === 'downloadable' || chrome === 'downloading') {
      parts.push(t(locale, 'localChromeDownloadable'));
    } else parts.push(t(locale, 'localChromeUnavailable'));
    const bergamot = engineStatus.local.bergamot;
    if (bergamot.state === 'downloaded') {
      parts.push(t(locale, 'localStatusBergamotDownloaded'));
    } else if (bergamot.state === 'downloadable') {
      parts.push(
        t(locale, bergamot.pivot ? 'localStatusBergamotPivot' : 'localStatusBergamotDownloadable', {
          size: formatMb(bergamot.approxBytes),
        }),
      );
    } else if (bergamot.state === 'unknown') {
      parts.push(t(locale, 'localStatusBergamotUnknown'));
    } else {
      parts.push(t(locale, 'localStatusBergamotUnsupported'));
    }
    return parts.join(' · ');
  }

  return (
    <div className="form-stack">
      <LayerCard className="card">
        <div className="card-header">
          <h2>{t(locale, 'engineOrder')}</h2>
          <p className="hint">{t(locale, 'engineOrderNote')}</p>
        </div>
        <ol className="engine-order">
          {settings.engineOrder.map((id, index) => (
            <li key={id}>
              <Badge variant="secondary">{index + 1}</Badge>
              <span className="engine-name">{t(locale, ENGINE_LABELS[id])}</span>
              <div className="engine-actions">
                <Button
                  variant="ghost"
                  size="sm"
                  shape="square"
                  icon={ArrowUp}
                  aria-label={`${t(locale, 'moveUp')}: ${t(locale, ENGINE_LABELS[id])}`}
                  disabled={index === 0}
                  onClick={() =>
                    void props.onUpdateSettings({
                      engineOrder: moveEngine(settings.engineOrder, id, 'up'),
                    })
                  }
                />
                <Button
                  variant="ghost"
                  size="sm"
                  shape="square"
                  icon={ArrowDown}
                  aria-label={`${t(locale, 'moveDown')}: ${t(locale, ENGINE_LABELS[id])}`}
                  disabled={index === settings.engineOrder.length - 1}
                  onClick={() =>
                    void props.onUpdateSettings({
                      engineOrder: moveEngine(settings.engineOrder, id, 'down'),
                    })
                  }
                />
              </div>
            </li>
          ))}
        </ol>
      </LayerCard>

      <LayerCard className="card">
        <div className="card-header">
          <h2>{t(locale, 'localEngineStatus')}</h2>
          <p className="hint">{localStatusText()}</p>
          <p className="hint">{t(locale, 'localBergamotNote')}</p>
        </div>

        <div className="subsection">
          <h3>{t(locale, 'downloadedPacks')}</h3>
          {packs.length === 0 ? (
            <p className="hint">{t(locale, 'noDownloadedPacks')}</p>
          ) : (
            <ul className="pack-list">
              {packs.map((pack) => (
                <li key={pack.pair}>
                  <div className="pack-info">
                    <Badge variant="outline">{pack.pair}</Badge>
                    <span>
                      {languageDisplayName(pack.source, locale)} →{' '}
                      {languageDisplayName(pack.target, locale)} ·{' '}
                      {t(locale, 'packSize', { size: formatMb(pack.totalBytes) })}
                    </span>
                  </div>
                  <Button
                    variant="secondary-destructive"
                    size="sm"
                    icon={Trash}
                    onClick={() => void deletePack(pack.pair)}
                  >
                    {t(locale, 'deletePack')}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="subsection">
          <div className="inline-fields">
            <Select
              label={t(locale, 'packSource')}
              value={packSource}
              items={LANGUAGE_OPTIONS.map((code) => ({
                value: code,
                label: `${languageDisplayName(code, locale)} (${code})`,
              }))}
              onValueChange={(value) => {
                if (value) setPackSource(value);
              }}
            />
            <Select
              label={t(locale, 'packTarget')}
              value={packTarget}
              items={LANGUAGE_OPTIONS.map((code) => ({
                value: code,
                label: `${languageDisplayName(code, locale)} (${code})`,
              }))}
              onValueChange={(value) => {
                if (value) setPackTarget(value);
              }}
            />
            <Button
              variant="primary"
              icon={DownloadSimple}
              loading={busy === 'pack'}
              disabled={busy === 'pack' || packSource === packTarget}
              onClick={() => void downloadPack()}
            >
              {t(locale, 'downloadPack')}
            </Button>
          </div>
          <StatusBanner status={packStatus} />
        </div>
      </LayerCard>

      <LayerCard className="card">
        <div className="card-header">
          <h2>{t(locale, 'serverEngine')}</h2>
        </div>
        <div className="form-stack">
          <Input
            id="server-base-url"
            label={t(locale, 'serverBaseUrl')}
            description={t(locale, 'serverBaseUrlHint')}
            type="url"
            value={server.baseUrl}
            placeholder="https://translate.example.com"
            passwordManagerIgnore
            onChange={(e) =>
              void props.onUpdateLocalSettings({
                server: { ...server, baseUrl: e.target.value },
              })
            }
            onBlur={(e) =>
              void props.onUpdateLocalSettings({
                server: { ...server, baseUrl: e.target.value.trim() },
              })
            }
          />
          <Input
            id="server-api-key"
            label={t(locale, 'apiKey')}
            description={t(locale, 'apiKeyLocalNote')}
            type="password"
            autoComplete="off"
            value={server.apiKey}
            passwordManagerIgnore
            onChange={(e) =>
              void props.onUpdateLocalSettings({
                server: { ...server, apiKey: e.target.value },
              })
            }
            onBlur={(e) =>
              void props.onUpdateLocalSettings({
                server: { ...server, apiKey: e.target.value.trim() },
              })
            }
          />
          <div className="button-row">
            <Button
              variant="secondary"
              icon={PlugsConnected}
              loading={busy === 'server'}
              disabled={busy === 'server'}
              onClick={() => void testServer()}
            >
              {t(locale, 'testConnection')}
            </Button>
          </div>
          <StatusBanner status={serverStatus} />
        </div>
      </LayerCard>

      <LayerCard className="card">
        <div className="card-header">
          <h2>{t(locale, 'aiEngine')}</h2>
        </div>
        <div className="form-stack">
          <Input
            id="ai-base-url"
            label={t(locale, 'aiBaseUrl')}
            description={t(locale, 'aiBaseUrlHint')}
            type="url"
            value={ai.baseUrl}
            placeholder="https://api.openai.com/v1"
            passwordManagerIgnore
            onChange={(e) =>
              void props.onUpdateLocalSettings({
                ai: { ...ai, baseUrl: e.target.value },
              })
            }
            onBlur={(e) =>
              void props.onUpdateLocalSettings({
                ai: { ...ai, baseUrl: e.target.value.trim() },
              })
            }
          />
          <Input
            id="ai-model"
            label={t(locale, 'aiModel')}
            type="text"
            value={ai.model}
            placeholder="gpt-4o-mini"
            passwordManagerIgnore
            onChange={(e) =>
              void props.onUpdateLocalSettings({
                ai: { ...ai, model: e.target.value },
              })
            }
            onBlur={(e) =>
              void props.onUpdateLocalSettings({
                ai: { ...ai, model: e.target.value.trim() },
              })
            }
          />
          <Input
            id="ai-api-key"
            label={t(locale, 'apiKey')}
            description={t(locale, 'apiKeyLocalNote')}
            type="password"
            autoComplete="off"
            value={ai.apiKey}
            passwordManagerIgnore
            onChange={(e) =>
              void props.onUpdateLocalSettings({
                ai: { ...ai, apiKey: e.target.value },
              })
            }
            onBlur={(e) =>
              void props.onUpdateLocalSettings({
                ai: { ...ai, apiKey: e.target.value.trim() },
              })
            }
          />
          <div className="button-row">
            <Button
              variant="secondary"
              icon={PlugsConnected}
              loading={busy === 'ai'}
              disabled={busy === 'ai'}
              onClick={() => void testAi()}
            >
              {t(locale, 'testConnection')}
            </Button>
          </div>
          <StatusBanner status={aiStatus} />
        </div>
      </LayerCard>
    </div>
  );
}
