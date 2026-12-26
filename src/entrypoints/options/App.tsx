import { useEffect, useState } from 'react';
import { Badge } from '@cloudflare/kumo/components/badge';
import { Banner } from '@cloudflare/kumo/components/banner';
import { Checkbox } from '@cloudflare/kumo/components/checkbox';
import { LayerCard } from '@cloudflare/kumo/components/layer-card';
import { Radio } from '@cloudflare/kumo/components/radio';
import { Select } from '@cloudflare/kumo/components/select';
import { Switch } from '@cloudflare/kumo/components/switch';
import {
  Globe,
  Info,
  Lightning,
  SlidersHorizontal,
  TextAa,
  Translate,
} from '@phosphor-icons/react';
import type { Icon } from '@phosphor-icons/react';
import { browser } from 'wxt/browser';
import { LOCALE_LABELS, LOCALES, resolveLocale, t, type MessageKey } from '../../i18n';
import {
  BUTTON_POSITIONS,
  BUTTON_VISIBILITY_MODES,
  DEFAULT_LOCAL_SETTINGS,
  DEFAULT_SETTINGS,
  LANGUAGE_OPTIONS,
  type ButtonPosition,
  type ButtonVisibility,
  type DecorationStyle,
  type LocalSettings,
  type PresentationMode,
  type Settings,
  type UiLanguage,
} from '../../settings/schema';
import { settingsStore } from '../../settings/wxt-store';
import { languageDisplayName } from '../../utils/language';
import { AboutSection } from './AboutSection';
import { AutoTranslateSection, ContentScopeSection } from './AutoContentSections';
import { EnginesSection } from './EnginesSection';
import { SitesSection } from './SitesSection';

const SECTIONS: Array<{ id: string; labelKey: MessageKey; icon: Icon }> = [
  { id: 'general', labelKey: 'sectionGeneral', icon: SlidersHorizontal },
  { id: 'engines', labelKey: 'sectionEngines', icon: Translate },
  { id: 'auto', labelKey: 'sectionAuto', icon: Lightning },
  { id: 'content', labelKey: 'sectionContent', icon: TextAa },
  { id: 'sites', labelKey: 'sectionSites', icon: Globe },
  { id: 'about', labelKey: 'sectionAbout', icon: Info },
];

const POSITION_LABELS: Record<ButtonPosition, MessageKey> = {
  above: 'posAbove',
  below: 'posBelow',
};

const VISIBILITY_LABELS: Record<ButtonVisibility, { label: MessageKey; description: MessageKey }> =
  {
    language: { label: 'visibilityLanguage', description: 'visibilityLanguageDesc' },
    always: { label: 'visibilityAlways', description: 'visibilityAlwaysDesc' },
  };

export function App() {
  const [section, setSection] = useState('general');
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [localSettings, setLocalSettings] = useState<LocalSettings>(DEFAULT_LOCAL_SETTINGS);
  const [savedTick, setSavedTick] = useState(0);

  useEffect(() => {
    let alive = true;
    void settingsStore.getSettings().then((loaded) => {
      if (alive) setSettings(loaded);
    });
    void settingsStore.getLocalSettings().then((loaded) => {
      if (alive) setLocalSettings(loaded);
    });
    const unsubscribe = settingsStore.onSettingsChanged((next) => setSettings(next));
    const unsubscribeLocal = settingsStore.onLocalSettingsChanged((next) => setLocalSettings(next));
    return () => {
      alive = false;
      unsubscribe();
      unsubscribeLocal();
    };
  }, []);

  const locale = resolveLocale(settings.uiLanguage);
  const version = browser.runtime.getManifest().version;
  const activeSection = SECTIONS.find((s) => s.id === section) ?? SECTIONS[0];

  async function update(patch: Partial<Settings>) {
    setSettings((prev) => ({ ...prev, ...patch }));
    await settingsStore.updateSettings(patch);
    setSavedTick((n) => n + 1);
  }

  async function updateLocal(patch: Partial<LocalSettings>) {
    setLocalSettings((prev) => ({ ...prev, ...patch }));
    await settingsStore.updateLocalSettings(patch);
    setSavedTick((n) => n + 1);
  }

  function updateKnownLanguages(selected: string[]) {
    const extra = settings.knownLanguages.filter((code) => !LANGUAGE_OPTIONS.includes(code));
    void update({ knownLanguages: [...new Set([...extra, ...selected])] });
  }

  return (
    <div className="options-shell">
      <aside className="options-sidebar">
        <div className="brand">
          <img className="brand-logo" src={browser.runtime.getURL('/icons/icon-48.png')} alt="" />
          <div className="brand-text">
            <span className="brand-name">{t(locale, 'appName')}</span>
            <span className="brand-version">v{version}</span>
          </div>
        </div>
        <nav className="options-nav" aria-label={t(locale, 'appName')}>
          {SECTIONS.map((s) => {
            const SectionIcon = s.icon;
            const active = section === s.id;
            return (
              <button
                key={s.id}
                type="button"
                className={active ? 'nav-item nav-item-active' : 'nav-item'}
                aria-current={active ? 'page' : undefined}
                onClick={() => setSection(s.id)}
              >
                <SectionIcon size={18} weight={active ? 'fill' : 'regular'} />
                <span>{t(locale, s.labelKey)}</span>
              </button>
            );
          })}
        </nav>
        <div className="sidebar-footer">
          <Badge variant="secondary">{t(locale, 'localFirstBadge')}</Badge>
        </div>
      </aside>

      <main className="options-main">
        <header className="page-header">
          <h1>{t(locale, activeSection?.labelKey ?? 'sectionGeneral')}</h1>
          <div className="saved-indicator" aria-live="polite">
            {savedTick > 0 ? <Badge variant="success">{t(locale, 'saved')}</Badge> : null}
          </div>
        </header>

        {localSettings.sites.length === 0 ? (
          <Banner
            variant="default"
            icon={<Info size={20} />}
            title={t(locale, 'localFirstNoticeTitle')}
            description={t(locale, 'localFirstNoticeBody')}
            className="local-first-banner"
          />
        ) : null}

        <div className="options-content">
          {section === 'engines' ? (
            <EnginesSection
              locale={locale}
              settings={settings}
              localSettings={localSettings}
              onUpdateSettings={update}
              onUpdateLocalSettings={updateLocal}
            />
          ) : section === 'auto' ? (
            <AutoTranslateSection locale={locale} settings={settings} onUpdateSettings={update} />
          ) : section === 'content' ? (
            <ContentScopeSection locale={locale} settings={settings} onUpdateSettings={update} />
          ) : section === 'sites' ? (
            <SitesSection
              locale={locale}
              localSettings={localSettings}
              onUpdateLocalSettings={updateLocal}
            />
          ) : section === 'about' ? (
            <AboutSection locale={locale} />
          ) : (
            <form className="form-stack" onSubmit={(e) => e.preventDefault()}>
              <LayerCard className="card">
                <div className="form-grid">
                  <Select
                    label={t(locale, 'uiLanguage')}
                    value={settings.uiLanguage}
                    items={[
                      { value: 'auto', label: t(locale, 'uiLanguageAuto') },
                      ...LOCALES.map((code) => ({
                        value: code,
                        label: LOCALE_LABELS[code],
                      })),
                    ]}
                    onValueChange={(value) => {
                      if (value) void update({ uiLanguage: value as UiLanguage });
                    }}
                  />

                  <Select
                    label={t(locale, 'targetLanguage')}
                    value={settings.targetLanguage}
                    items={[
                      { value: 'auto', label: t(locale, 'targetLanguageAuto') },
                      ...LANGUAGE_OPTIONS.map((code) => ({
                        value: code,
                        label: `${languageDisplayName(code, locale)} (${code})`,
                      })),
                    ]}
                    onValueChange={(value) => {
                      if (value) void update({ targetLanguage: value });
                    }}
                  />
                </div>
              </LayerCard>

              <LayerCard className="card">
                <Checkbox.Group
                  legend={t(locale, 'knownLanguages')}
                  orientation="horizontal"
                  value={settings.knownLanguages.filter((code) => LANGUAGE_OPTIONS.includes(code))}
                  onValueChange={updateKnownLanguages}
                  className="known-languages"
                >
                  {LANGUAGE_OPTIONS.map((code) => (
                    <Checkbox.Item
                      key={code}
                      value={code}
                      label={languageDisplayName(code, locale)}
                    />
                  ))}
                </Checkbox.Group>
              </LayerCard>

              <LayerCard className="card">
                <Radio.Group
                  legend={t(locale, 'buttonVisibility')}
                  orientation="vertical"
                  appearance="card"
                  value={settings.buttonVisibility}
                  onValueChange={(value) => {
                    if (value) void update({ buttonVisibility: value as ButtonVisibility });
                  }}
                >
                  {BUTTON_VISIBILITY_MODES.map((mode) => (
                    <Radio.Item
                      key={mode}
                      value={mode}
                      label={t(locale, VISIBILITY_LABELS[mode].label)}
                      description={t(locale, VISIBILITY_LABELS[mode].description)}
                    />
                  ))}
                </Radio.Group>
              </LayerCard>

              <LayerCard className="card">
                <div className="setting-row">
                  <div className="setting-row-text">
                    <label className="setting-label" htmlFor="force-plugin-translation">
                      {t(locale, 'forcePluginTranslation')}
                    </label>
                    <p className="hint">{t(locale, 'forcePluginTranslationDesc')}</p>
                  </div>
                  <Switch
                    id="force-plugin-translation"
                    aria-label={t(locale, 'forcePluginTranslation')}
                    checked={settings.forcePluginTranslation}
                    onCheckedChange={(checked) => void update({ forcePluginTranslation: checked })}
                  />
                </div>
              </LayerCard>

              <LayerCard className="card">
                <div className="form-stack">
                  <Radio.Group
                    legend={t(locale, 'buttonPosition')}
                    orientation="horizontal"
                    appearance="segmented"
                    value={settings.buttonPosition}
                    onValueChange={(value) => {
                      if (value) void update({ buttonPosition: value as ButtonPosition });
                    }}
                  >
                    {BUTTON_POSITIONS.map((pos) => (
                      <Radio.Item key={pos} value={pos} label={t(locale, POSITION_LABELS[pos])} />
                    ))}
                  </Radio.Group>

                  <Radio.Group
                    legend={t(locale, 'presentationMode')}
                    orientation="horizontal"
                    appearance="card"
                    value={settings.presentationMode}
                    onValueChange={(value) => {
                      if (value) void update({ presentationMode: value as PresentationMode });
                    }}
                  >
                    <Radio.Item
                      value="replace"
                      label={t(locale, 'modeReplace')}
                      description={t(locale, 'modeReplaceDesc')}
                    />
                    <Radio.Item
                      value="bilingual"
                      label={t(locale, 'modeBilingual')}
                      description={t(locale, 'modeBilingualDesc')}
                    />
                  </Radio.Group>

                  <Select
                    label={t(locale, 'decorationStyle')}
                    value={settings.decorationStyle}
                    disabled={settings.presentationMode !== 'bilingual'}
                    items={[
                      { value: 'line', label: t(locale, 'decorationLine') },
                      { value: 'background', label: t(locale, 'decorationBackground') },
                      { value: 'none', label: t(locale, 'decorationNone') },
                    ]}
                    onValueChange={(value) => {
                      if (value) void update({ decorationStyle: value as DecorationStyle });
                    }}
                  />
                </div>
              </LayerCard>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
