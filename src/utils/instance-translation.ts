/**
 * Detect whether an instance offers built-in post translation.
 *
 * Mastodon 4.2+ exposes `configuration.translation.enabled` on
 * `GET /api/v2/instance`. Other Fediverse software may not implement the
 * endpoint; callers treat `null` as "unknown" and fall back to DOM
 * detection of the official translate button.
 */
import type { FetchLike } from './nodeinfo';

interface InstanceV2Document {
  configuration?: {
    translation?: {
      enabled?: unknown;
    };
  };
}

export async function fetchInstanceTranslation(
  origin: string,
  fetchFn: FetchLike = (input, init) => fetch(input, init),
  timeoutMs = 4000,
): Promise<boolean | null> {
  const base = origin.replace(/\/+$/, '');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchFn(`${base}/api/v2/instance`, {
      headers: { accept: 'application/json' },
      credentials: 'omit',
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const data = (await response.json()) as InstanceV2Document;
    const enabled = data.configuration?.translation?.enabled;
    return typeof enabled === 'boolean' ? enabled : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
