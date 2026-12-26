import { Banner } from '@cloudflare/kumo/components/banner';
import { CheckCircle, Info, WarningCircle } from '@phosphor-icons/react';

export type StatusKind = 'info' | 'success' | 'error';

export interface StatusMessage {
  kind: StatusKind;
  text: string;
}

export function StatusBanner({ status }: { status: StatusMessage | null }) {
  if (!status) return null;
  const variant =
    status.kind === 'error' ? 'error' : status.kind === 'success' ? 'default' : 'secondary';
  const Icon =
    status.kind === 'error' ? WarningCircle : status.kind === 'success' ? CheckCircle : Info;
  return (
    <Banner
      size="sm"
      variant={variant}
      icon={<Icon size={16} />}
      description={status.text}
      className="status-banner"
    />
  );
}
