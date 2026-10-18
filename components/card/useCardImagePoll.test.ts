// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useCardImagePoll, IMAGE_POLL_INTERVAL_MS, IMAGE_POLL_TIMEOUT_MS } from './useCardImagePoll';

const mockSingle = vi.fn();
vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          single: mockSingle,
        }),
      }),
    }),
  }),
}));

function makeCard(overrides: Partial<{ image_url_base: string | null }> = {}) {
  return { id: 'card-1', image_url_base: null, rarity: 'SR', ...overrides };
}

describe('useCardImagePoll', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mockSingle.mockReset();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('ne poll pas tant que cardId est null', () => {
    renderHook(() => useCardImagePoll(null));
    expect(mockSingle).not.toHaveBeenCalled();
  });

  it("passe ready=true dès que l'image est trouvée", async () => {
    mockSingle.mockResolvedValueOnce({ data: makeCard({ image_url_base: 'https://img/base.png' }) });
    const { result } = renderHook(() => useCardImagePoll('card-1'));

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(result.current.ready).toBe(true);
    expect(result.current.card?.image_url_base).toBe('https://img/base.png');
  });

  it("continue de poller tant que l'image est absente, jusqu'au timeout", async () => {
    mockSingle.mockResolvedValue({ data: makeCard() });
    const { result } = renderHook(() => useCardImagePoll('card-1'));

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(mockSingle).toHaveBeenCalledTimes(1);
    expect(result.current.ready).toBe(false);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(IMAGE_POLL_TIMEOUT_MS + IMAGE_POLL_INTERVAL_MS);
    });

    expect(result.current.ready).toBe(true);
  });

  it('respecte timeoutMs passé en option (reveal : 45 s, #194)', async () => {
    mockSingle.mockResolvedValue({ data: makeCard() });
    const { result } = renderHook(() => useCardImagePoll('card-1', { timeoutMs: 45_000 }));

    await act(async () => {
      await vi.advanceTimersByTimeAsync(IMAGE_POLL_TIMEOUT_MS + IMAGE_POLL_INTERVAL_MS);
    });
    expect(result.current.ready).toBe(false);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(45_000 - IMAGE_POLL_TIMEOUT_MS + IMAGE_POLL_INTERVAL_MS);
    });
    expect(result.current.ready).toBe(true);
  });

  it('skip() force ready=true immédiatement', async () => {
    mockSingle.mockResolvedValueOnce({ data: makeCard() });
    const { result } = renderHook(() => useCardImagePoll('card-1'));

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(mockSingle).toHaveBeenCalledTimes(1);

    act(() => result.current.skip());

    expect(result.current.ready).toBe(true);
  });

  it('une requête qui rejette ne fige pas le poll : il continue puis passe ready au timeout', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    mockSingle.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    mockSingle.mockResolvedValue({ data: makeCard() });
    const { result } = renderHook(() => useCardImagePoll('card-1'));

    await act(async () => {
      await vi.advanceTimersByTimeAsync(IMAGE_POLL_TIMEOUT_MS + IMAGE_POLL_INTERVAL_MS);
    });

    expect(mockSingle.mock.calls.length).toBeGreaterThan(1);
    expect(result.current.ready).toBe(true);
    expect(consoleError).toHaveBeenCalled();
    consoleError.mockRestore();
  });
});
