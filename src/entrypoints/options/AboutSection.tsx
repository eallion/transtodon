import { Badge } from '@cloudflare/kumo/components/badge';
import { LayerCard } from '@cloudflare/kumo/components/layer-card';
import { Link } from '@cloudflare/kumo/components/link';
import { FileText } from '@phosphor-icons/react';
import { siGithub, siMastodon, type SimpleIcon } from 'simple-icons';
import { browser } from 'wxt/browser';
import { t, type Locale } from '../../i18n';

function BrandIcon(props: { icon: SimpleIcon }) {
  return (
    <svg
      className="about-link-icon"
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <path d={props.icon.path} />
    </svg>
  );
}

export function AboutSection(props: { locale: Locale }) {
  const { locale } = props;
  const version = browser.runtime.getManifest().version;
  return (
    <div className="form-stack">
      <LayerCard className="card about-card">
        <div className="about-header">
          <img className="about-logo" src={browser.runtime.getURL('/icons/icon-48.png')} alt="" />
          <div className="about-title">
            <h2>{t(locale, 'aboutTitle')}</h2>
            <Badge variant="secondary">{t(locale, 'aboutVersion', { version })}</Badge>
          </div>
        </div>
        <p>{t(locale, 'aboutDescription')}</p>
        <p className="hint">{t(locale, 'aboutPrivacy')}</p>
        <p className="hint">{t(locale, 'aboutLicense')}</p>
        <div className="about-links">
          <Link
            variant="plain"
            href="https://github.com/eallion/transtodon"
            target="_blank"
            rel="noopener noreferrer"
            className="about-link"
            aria-label={t(locale, 'aboutGithub')}
          >
            <BrandIcon icon={siGithub} />
            <span>eallion/transtodon</span>
          </Link>
          <Link
            variant="plain"
            href="https://e5n.cc/@eallion"
            target="_blank"
            rel="noopener noreferrer"
            className="about-link"
            aria-label={t(locale, 'aboutFediverse')}
          >
            <BrandIcon icon={siMastodon} />
            <span>@eallion@e5n.cc</span>
          </Link>
          <Link
            variant="plain"
            href="https://github.com/eallion/transtodon/blob/main/PRIVACY.md"
            target="_blank"
            rel="noopener noreferrer"
            className="about-link"
            aria-label={t(locale, 'aboutPrivacyLink')}
          >
            <FileText size={20} />
            <span>{t(locale, 'aboutPrivacyLink')}</span>
          </Link>
        </div>
      </LayerCard>
    </div>
  );
}
