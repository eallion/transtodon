/**
 * NodeInfo client (Fediverse standard endpoint) used to identify the
 * software and version behind an instance origin:
 *   GET {origin}/.well-known/nodeinfo -> links -> GET href (schema 2.0/2.1)
 * Returns `{ software, version, isFediverse }`.
 */
import type { InstanceInfo } from '../settings/schema';

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

interface NodeInfoLinks {
  links?: Array<{ rel?: unknown; href?: unknown }>;
}

interface NodeInfoDocument {
  software?: { name?: unknown; version?: unknown };
  protocols?: unknown;
}

const NODEINFO_REL = /nodeinfo\.diaspora\.software\/ns\/schema\/(2\.[01])/;

export async function fetchNodeInfo(
  origin: string,
  fetchFn: FetchLike = (input, init) => fetch(input, init),
  timeoutMs = 8000,
): Promise<InstanceInfo> {
  const base = origin.replace(/\/+$/, '');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const discovery = await fetchFn(`${base}/.well-known/nodeinfo`, {
      headers: { accept: 'application/json' },
      credentials: 'omit',
      signal: controller.signal,
    });
    if (!discovery.ok) throw new Error(`NodeInfo discovery failed with HTTP ${discovery.status}`);
    const links = (await discovery.json()) as NodeInfoLinks;
    const candidates = Array.isArray(links.links) ? links.links : [];
    const preferred =
      candidates.find((link) => typeof link.rel === 'string' && NODEINFO_REL.test(link.rel)) ??
      candidates[0];
    const href = typeof preferred?.href === 'string' ? preferred.href : '';
    if (!href) throw new Error('NodeInfo discovery returned no document link');
    const documentUrl = new URL(href, `${base}/`).toString();

    const documentResponse = await fetchFn(documentUrl, {
      headers: { accept: 'application/json' },
      credentials: 'omit',
      signal: controller.signal,
    });
    if (!documentResponse.ok) {
      throw new Error(`NodeInfo document failed with HTTP ${documentResponse.status}`);
    }
    const doc = (await documentResponse.json()) as NodeInfoDocument;
    const softwareName = typeof doc.software?.name === 'string' ? doc.software.name : '';
    const softwareVersion = typeof doc.software?.version === 'string' ? doc.software.version : '';
    const protocols = Array.isArray(doc.protocols)
      ? doc.protocols.filter((p): p is string => typeof p === 'string')
      : [];
    return {
      origin: base,
      software: softwareName,
      version: softwareVersion,
      isFediverse: protocols.includes('activitypub'),
      checkedAt: Date.now(),
    };
  } finally {
    clearTimeout(timer);
  }
}

/** Human label like "Mastodon 5.0.4" or "Akkoma 3.20.1". */
export function instanceLabel(info: InstanceInfo | null | undefined): string {
  if (!info) return '';
  const name = info.software ? info.software.charAt(0).toUpperCase() + info.software.slice(1) : '';
  return [name, info.version].filter(Boolean).join(' ');
}
