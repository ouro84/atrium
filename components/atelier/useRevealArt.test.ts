// @vitest-environment jsdom
// components/atelier/useRevealArt.test.ts
// Attente de l'illustration de base du reveal (issue #194, PR a) : poll de la
// carte puis préchargement + décodage, sous un plafond de 45 s compté depuis
// l'arrivée du cardId. Un échec de chargement compte comme « prête ».

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useRevealArt, preloadImages } from './useRevealArt';
import { REVEAL_ART_TIMEOUT_MS } from '@/lib/reveal';
import { REVEAL_SCHEDULE } from '@/lib/card-art-poll';
import { decorUrlFor } from '@/lib/card-decor';

const pollState: { card: unknown; ready: boolean } = { card: null, ready: false };
const pollCalls: unknown[][] = [];
vi.mock('@/components/card/useCardImagePoll', () => ({
  useCardImagePoll: (...args: unknown[]) => {
    pollCalls.push(args);
    return { ...pollState, skip: vi.fn() };
  },
}));

// Image factice : `decode` contrôlable, ou absente (comme dans jsdom).
type Deferred = { resolve: () => void; reject: (e: Error) => void };
let created: Array<{ src: string; onload: (() => void) | null; onerror: (() => void) | null }> = [];
let decodes: Deferred[] = [];

class DecodingImage {
  src = '';
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor() {
    created.push(this);
  }
  decode() {
    return new Promise<void>((resolve, reject) => decodes.push({ resolve, reject }));
  }
}

class PlainImage {
  src = '';
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor() {
    created.push(this);
  }
}

function card(overrides: Record<string, unknown> = {}) {
  return { id: 'c1', type: 'FIRE', rarity: 'SR', image_url_base: null, cutout_url_base: null, ...overrides };
}

const flush = () => act(async () => { await vi.advanceTimersByTimeAsync(0); });

beforeEach(() => {
  vi.useFakeTimers();
  created = [];
  decodes = [];
  pollCalls.length = 0;
  pollState.card = null;
  pollState.ready = false;
  vi.stubGlobal('Image', DecodingImage);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('useRevealArt', () => {
  it('pas de cardId → card null, artReady false', () => {
    const { result } = renderHook(() => useRevealArt(null));
    expect(result.current).toEqual({ card: null, artReady: false });
  });

  it('poll avec le plafond du reveal (45 s) et la cadence constante du reveal', () => {
    renderHook(() => useRevealArt('c1'));
    expect(pollCalls.at(-1)).toEqual(['c1', { timeoutMs: REVEAL_ART_TIMEOUT_MS, schedule: REVEAL_SCHEDULE }]);
  });

  it('carte connue sans illustration, poll pas encore prêt → artReady false', () => {
    pollState.card = card();
    const { result } = renderHook(() => useRevealArt('c1'));
    expect(result.current.card).toMatchObject({ id: 'c1' });
    expect(result.current.artReady).toBe(false);
  });

  it('plafond atteint sans avoir pu lire la carte → artReady true, card null', () => {
    pollState.ready = true;
    const { result } = renderHook(() => useRevealArt('c1'));
    expect(result.current).toEqual({ card: null, artReady: true });
  });

  it('carte sans illustration et plafond du poll atteint → artReady true, sans préchargement', () => {
    pollState.card = card();
    pollState.ready = true;
    const { result } = renderHook(() => useRevealArt('c1'));
    expect(result.current.artReady).toBe(true);
    expect(created).toHaveLength(0);
  });

  it('URL arrivée → précharge détourage et décor, artReady true après décodage', async () => {
    pollState.card = card({ image_url_base: 'i.png', cutout_url_base: 'c.webp' });
    pollState.ready = true;
    const { result } = renderHook(() => useRevealArt('c1'));
    await flush();

    expect(created.map(i => i.src)).toEqual(['c.webp', decorUrlFor({ id: 'c1', type: 'FIRE' }), 'i.png']);
    expect(result.current.artReady).toBe(false);

    await act(async () => {
      decodes.forEach(d => d.resolve());
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(result.current.artReady).toBe(true);
  });

  it('décodage rejeté (fichier introuvable) → artReady true aussitôt', async () => {
    pollState.card = card({ image_url_base: 'i.png' });
    pollState.ready = true;
    const { result } = renderHook(() => useRevealArt('c1'));
    await flush();

    await act(async () => {
      decodes.forEach(d => d.reject(new Error('404')));
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(result.current.artReady).toBe(true);
  });

  it('décodage sans fin → artReady true au plus tard 45 s après l’arrivée du cardId', async () => {
    pollState.card = card();
    const { result, rerender } = renderHook(() => useRevealArt('c1'));
    await flush();

    // L'URL arrive 30 s après le cardId : il ne reste que 15 s de plafond.
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    pollState.card = card({ image_url_base: 'i.png' });
    pollState.ready = true;
    rerender();
    await flush();
    expect(result.current.artReady).toBe(false);

    await act(async () => { await vi.advanceTimersByTimeAsync(REVEAL_ART_TIMEOUT_MS - 30_000 - 1); });
    expect(result.current.artReady).toBe(false);
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    expect(result.current.artReady).toBe(true);
  });

  it('démontage pendant le préchargement → aucune erreur', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    pollState.card = card({ image_url_base: 'i.png' });
    pollState.ready = true;
    const { unmount } = renderHook(() => useRevealArt('c1'));
    await flush();

    unmount();
    await act(async () => {
      decodes.forEach(d => d.resolve());
      await vi.advanceTimersByTimeAsync(REVEAL_ART_TIMEOUT_MS);
    });
    expect(consoleError).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });
});

describe('preloadImages', () => {
  it('liste vide → résout aussitôt', async () => {
    let done = false;
    preloadImages([], 1000).then(() => { done = true; });
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(done).toBe(true);
  });

  it('Image sans decode (jsdom) → prête sur onload ou onerror', async () => {
    vi.stubGlobal('Image', PlainImage);
    let done = false;
    preloadImages(['a.png', 'b.png'], 10_000).then(() => { done = true; });
    expect(created.map(i => i.src)).toEqual(['a.png', 'b.png']);

    created[0].onload?.();
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(done).toBe(false);

    created[1].onerror?.();
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(done).toBe(true);
  });
});
