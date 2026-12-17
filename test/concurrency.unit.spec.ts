import { describe, expect, it } from 'vitest';
import { ConcurrencyLimiter } from '../src/lib/concurrency';

describe('ConcurrencyLimiter', () => {
  it('caps in-flight tasks at the configured limit while preserving result order', async () => {
    const limiter = new ConcurrencyLimiter(2);
    let active = 0;
    let maxActive = 0;

    const results = await Promise.all(
      Array.from({ length: 6 }, (_, index) =>
        limiter.run(async () => {
          active += 1;
          maxActive = Math.max(maxActive, active);
          await new Promise((resolve) => setTimeout(resolve, 5));
          active -= 1;
          return index;
        }),
      ),
    );

    expect(maxActive).toBe(2);
    expect(results).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('releases its slot when a task rejects', async () => {
    const limiter = new ConcurrencyLimiter(1);

    await expect(
      limiter.run(async () => {
        throw new Error('task failed');
      }),
    ).rejects.toThrow('task failed');
    await expect(limiter.run(async () => 'ok')).resolves.toBe('ok');
  });

  it.each([0, -1, 1.5])('rejects invalid limit %s', (limit) => {
    expect(() => new ConcurrencyLimiter(limit)).toThrow('positive integer');
  });
});
