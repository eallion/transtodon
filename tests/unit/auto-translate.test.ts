import {
  ConcurrencyQueue,
  isShortPost,
  shouldAutoTranslate,
} from '../../src/content/auto-translate';
import { DEFAULT_SETTINGS } from '../../src/settings/schema';

describe('auto-translate queue (stage 6)', () => {
  it('never runs more than the concurrency limit (default 2)', async () => {
    const queue = new ConcurrencyQueue(2);
    let active = 0;
    let maxActive = 0;
    const task = async (): Promise<void> => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      await new Promise((resolve) => setTimeout(resolve, 10));
      active -= 1;
    };
    await Promise.all([queue.run(task), queue.run(task), queue.run(task), queue.run(task)]);
    expect(maxActive).toBe(2);
    expect(queue.activeCount).toBe(0);
    expect(queue.pendingCount).toBe(0);
  });

  it('setLimit raises throughput for queued tasks', async () => {
    const queue = new ConcurrencyQueue(1);
    let active = 0;
    let maxActive = 0;
    const task = async (): Promise<void> => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      await new Promise((resolve) => setTimeout(resolve, 10));
      active -= 1;
    };
    const runs = [queue.run(task), queue.run(task), queue.run(task)];
    queue.setLimit(3);
    await Promise.all(runs);
    expect(maxActive).toBe(3);
  });

  it('short-post predicate: ≤140 chars', () => {
    expect(isShortPost('x'.repeat(140))).toBe(true);
    expect(isShortPost('x'.repeat(141))).toBe(false);
    expect(shouldAutoTranslate('hello', DEFAULT_SETTINGS)).toBe(false); // default off
    expect(shouldAutoTranslate('hello', { ...DEFAULT_SETTINGS, autoTranslate: true })).toBe(true);
    expect(
      shouldAutoTranslate('x'.repeat(200), {
        ...DEFAULT_SETTINGS,
        autoTranslate: true,
        autoTranslateShortOnly: true,
      }),
    ).toBe(false);
  });
});
