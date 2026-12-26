import { Input } from '@cloudflare/kumo/components/input';
import { LayerCard } from '@cloudflare/kumo/components/layer-card';
import { Switch } from '@cloudflare/kumo/components/switch';
import { t, type Locale } from '../../i18n';
import type { Settings } from '../../settings/schema';

interface SectionProps {
  locale: Locale;
  settings: Settings;
  onUpdateSettings: (patch: Partial<Settings>) => Promise<void>;
}

function Toggle(props: {
  id: string;
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="setting-row">
      <label className="setting-label" htmlFor={props.id}>
        {props.label}
      </label>
      <Switch
        id={props.id}
        aria-label={props.label}
        checked={props.checked}
        disabled={props.disabled}
        onCheckedChange={props.onChange}
      />
    </div>
  );
}

export function AutoTranslateSection({ locale, settings, onUpdateSettings }: SectionProps) {
  return (
    <form className="form-stack" onSubmit={(e) => e.preventDefault()}>
      <LayerCard className="card">
        <div className="form-stack">
          <Toggle
            id="auto-translate"
            label={t(locale, 'autoEnable')}
            checked={settings.autoTranslate}
            onChange={(checked) => void onUpdateSettings({ autoTranslate: checked })}
          />
          <Toggle
            id="auto-translate-short"
            label={t(locale, 'autoShortOnly')}
            checked={settings.autoTranslateShortOnly}
            disabled={!settings.autoTranslate}
            onChange={(checked) => void onUpdateSettings({ autoTranslateShortOnly: checked })}
          />
          <Input
            id="auto-translate-concurrency"
            label={t(locale, 'autoConcurrency')}
            type="number"
            min={1}
            max={8}
            step={1}
            value={settings.autoTranslateConcurrency}
            disabled={!settings.autoTranslate}
            onChange={(e) => {
              const value = Number(e.target.value);
              if (Number.isFinite(value)) {
                void onUpdateSettings({
                  autoTranslateConcurrency: Math.min(8, Math.max(1, Math.round(value))),
                });
              }
            }}
          />
          <p className="hint">{t(locale, 'autoPerfNote')}</p>
        </div>
      </LayerCard>
    </form>
  );
}

export function ContentScopeSection({ locale, settings, onUpdateSettings }: SectionProps) {
  return (
    <form className="form-stack" onSubmit={(e) => e.preventDefault()}>
      <LayerCard className="card">
        <div className="form-stack">
          <Toggle
            id="translate-cw"
            label={t(locale, 'contentCw')}
            checked={settings.translateCw}
            onChange={(checked) => void onUpdateSettings({ translateCw: checked })}
          />
          <Toggle
            id="translate-poll"
            label={t(locale, 'contentPoll')}
            checked={settings.translatePoll}
            onChange={(checked) => void onUpdateSettings({ translatePoll: checked })}
          />
          <Toggle
            id="translate-alt"
            label={t(locale, 'contentAlt')}
            checked={settings.translateAlt}
            onChange={(checked) => void onUpdateSettings({ translateAlt: checked })}
          />
          <Toggle
            id="translate-profile-bio"
            label={t(locale, 'contentProfileBio')}
            checked={settings.translateProfileBio}
            onChange={(checked) => void onUpdateSettings({ translateProfileBio: checked })}
          />
          <Toggle
            id="translate-about-page"
            label={t(locale, 'contentAboutPage')}
            checked={settings.translateAboutPage}
            onChange={(checked) => void onUpdateSettings({ translateAboutPage: checked })}
          />
          <p className="hint">{t(locale, 'contentNote')}</p>
        </div>
      </LayerCard>
    </form>
  );
}
