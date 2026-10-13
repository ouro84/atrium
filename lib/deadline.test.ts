import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createDeadline, withTimeout, TimeoutError, sleep } from './deadline';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('createDeadline', () => {
  it('décompte le temps restant depuis startedAt, jamais négatif', () => {
    vi.setSystemTime(10_000);
    const d = createDeadline(10_000, 5_000);
    expect(d.remainingMs()).toBe(5_000);
    vi.setSystemTime(13_000);
    expect(d.remainingMs()).toBe(2_000);
    vi.setSystemTime(20_000);
    expect(d.remainingMs()).toBe(0);
  });
});

describe('withTimeout', () => {
  it('renvoie le résultat si fn termine avant le délai', async () => {
    await expect(withTimeout(async () => 'ok', 1_000)).resolves.toBe('ok');
  });

  it('rejette en TimeoutError et annule le signal quand le délai expire', async () => {
    let captured: AbortSignal | undefined;
    const p = withTimeout(signal => {
      captured = signal;
      return new Promise<never>(() => {});
    }, 45_000);
    const assertion = expect(p).rejects.toBeInstanceOf(TimeoutError);
    await vi.advanceTimersByTimeAsync(45_000);
    await assertion;
    expect(captured?.aborted).toBe(true);
  });

  it('propage l’erreur de fn sans la transformer', async () => {
    await expect(withTimeout(async () => { throw new Error('boom'); }, 1_000)).rejects.toThrow('boom');
  });

  it('délai ≤ 0 → TimeoutError immédiate, fn jamais appelée', async () => {
    const fn = vi.fn();
    await expect(withTimeout(fn, 0)).rejects.toBeInstanceOf(TimeoutError);
    expect(fn).not.toHaveBeenCalled();
  });
});

describe('sleep', () => {
  it('se résout après le délai', async () => {
    const done = vi.fn();
    void sleep(2_000).then(done);
    await vi.advanceTimersByTimeAsync(1_999);
    expect(done).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(done).toHaveBeenCalled();
  });
});
