/**
 * Auto-translate scheduling (PLAN §1.4, stage 6): a concurrency-limited
 * queue (default limit 2) plus the short-post predicate. Visibility is
 * handled by the controller's IntersectionObserver — only posts that
 * enter the viewport are ever enqueued.
 */
import type { Settings } from '../settings/schema';

/** Short-post threshold for the "only short posts" option (PLAN §1.4). */
export const SHORT_POST_MAX_CHARS = 140;

export function isShortPost(text: string): boolean {
  return [...text.trim()].length <= SHORT_POST_MAX_CHARS;
}

export function shouldAutoTranslate(text: string, settings: Settings): boolean {
  if (!settings.autoTranslate) return false;
  if (settings.autoTranslateShortOnly && !isShortPost(text)) return false;
  return text.trim() !== '';
}

export class ConcurrencyQueue {
  private active = 0;
  private readonly waiting: Array<() => void> = [];

  constructor(private limit: number) {
    this.limit = Math.max(1, Math.round(limit) || 1);
  }

  setLimit(limit: number): void {
    this.limit = Math.max(1, Math.round(limit) || 1);
    this.pump();
  }

  get activeCount(): number {
    return this.active;
  }

  get pendingCount(): number {
    return this.waiting.length;
  }

  /** Run `task` once a slot is free; resolves/rejects with the task. */
  run<T>(task: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const start = (): void => {
        this.active += 1;
        let pending: Promise<T>;
        try {
          pending = task();
        } catch (error) {
          this.active -= 1;
          this.pump();
          reject(error instanceof Error ? error : new Error(String(error)));
          return;
        }
        pending.then(
          (value) => {
            this.active -= 1;
            this.pump();
            resolve(value);
          },
          (error: unknown) => {
            this.active -= 1;
            this.pump();
            reject(error instanceof Error ? error : new Error(String(error)));
          },
        );
      };
      if (this.active < this.limit) start();
      else this.waiting.push(start);
    });
  }

  private pump(): void {
    while (this.active < this.limit && this.waiting.length > 0) {
      const next = this.waiting.shift();
      next?.();
    }
  }
}
