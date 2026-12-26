/**
 * Typed extension messaging (@webext-core/messaging, the WXT-recommended
 * wrapper around browser.runtime messaging).
 *
 * - extensionMessaging: content script / options / popup -> background
 * - eventsMessaging: background -> extension pages (model download progress)
 * - offscreenMessaging: background <-> offscreen document (Chrome local engines)
 */
import { defineExtensionMessaging } from '@webext-core/messaging';
import type { LocalAvailability } from './engines/local';
import type { ModelPackMeta } from './engines/model-store';
import type { InstanceInfo } from './settings/schema';

export interface TranslateResponse {
  text: string;
  provider: string;
  detectedSource?: string;
  cached?: boolean;
}

export interface EngineStatus {
  local: LocalAvailability;
  serverConfigured: boolean;
  aiConfigured: boolean;
  models: ModelPackMeta[];
}

export interface ExtensionProtocol {
  translate(data: {
    text: string;
    source: string;
    target: string;
    requestId: string;
    html?: boolean;
  }): TranslateResponse;
  detectLanguage(data: { text: string }): { language: string | null };
  requestConsent(data: {
    pair: string;
    source: string;
    target: string;
    approxBytes: number;
    fileCount: number;
  }): boolean;
  downloadProgress(data: { requestId: string; fraction: number }): void;
  getEngineStatus(data: { source: string; target: string }): EngineStatus;
  downloadModel(data: { source: string; target: string }): ModelPackMeta;
  listModels(): ModelPackMeta[];
  deleteModel(data: { pair: string }): void;
  getNodeInfo(data: { origin: string; refresh?: boolean }): InstanceInfo;
  getInstanceTranslation(data: { origin: string }): boolean | null;
}

export interface EventsProtocol {
  modelProgress(data: { source: string; target: string; fraction: number }): void;
  localProgress(data: { requestId: string; fraction: number }): void;
}

export type OffscreenTranslateResult =
  | { ok: true; text: string; provider: string; detectedSource?: string }
  | {
      ok: false;
      code: 'download-consent-required';
      pair: string;
      source: string;
      target: string;
      approxBytes: number;
      fileCount: number;
    }
  | { ok: false; code: 'error'; message: string };

export interface OffscreenProtocol {
  offscreenPing(): boolean;
  offscreenTranslate(data: {
    text: string;
    source: string;
    target: string;
    allowDownload: boolean;
    requestId: string;
    html?: boolean;
  }): OffscreenTranslateResult;
  offscreenDetectLanguage(data: { text: string }): { language: string | null };
  offscreenAvailability(data: { source: string; target: string }): LocalAvailability;
  offscreenDownloadModel(data: { source: string; target: string }): ModelPackMeta;
  offscreenListModels(): ModelPackMeta[];
  offscreenDeleteModel(data: { pair: string }): void;
}

export const extensionMessaging = defineExtensionMessaging<ExtensionProtocol>();

export const eventsMessaging = defineExtensionMessaging<EventsProtocol>();

export const offscreenMessaging = defineExtensionMessaging<OffscreenProtocol>();
