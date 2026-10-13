// @vitest-environment jsdom
// components/card/useNextQuestsOpen.test.ts
// RG-21 : replié par défaut sur desktop, déplié sur mobile, choix mémorisé,
// aucun crash sans localStorage.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useNextQuestsOpen, NEXT_QUESTS_OPEN_KEY } from './useNextQuestsOpen';

function viewport(desktop: boolean) {
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: desktop })));
}

beforeEach(() => window.localStorage.clear());
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('useNextQuestsOpen', () => {
  it('desktop sans choix mémorisé → replié', () => {
    viewport(true);
    expect(renderHook(() => useNextQuestsOpen()).result.current.open).toBe(false);
  });

  it('mobile sans choix mémorisé → déplié', () => {
    viewport(false);
    expect(renderHook(() => useNextQuestsOpen()).result.current.open).toBe(true);
  });

  it('sans matchMedia → replié', () => {
    vi.stubGlobal('matchMedia', undefined);
    expect(renderHook(() => useNextQuestsOpen()).result.current.open).toBe(false);
  });

  it('le choix mémorisé l’emporte sur le défaut', () => {
    viewport(true);
    window.localStorage.setItem(NEXT_QUESTS_OPEN_KEY, 'true');
    expect(renderHook(() => useNextQuestsOpen()).result.current.open).toBe(true);
  });

  it('toggle inverse l’état et le mémorise', () => {
    viewport(true);
    const { result } = renderHook(() => useNextQuestsOpen());
    act(() => result.current.toggle());
    expect(result.current.open).toBe(true);
    expect(window.localStorage.getItem(NEXT_QUESTS_OPEN_KEY)).toBe('true');
    act(() => result.current.toggle());
    expect(result.current.open).toBe(false);
    expect(window.localStorage.getItem(NEXT_QUESTS_OPEN_KEY)).toBe('false');
  });

  it('localStorage indisponible : défaut appliqué, toggle fonctionne, erreurs loggées', () => {
    viewport(false);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('denied'); });

    const { result } = renderHook(() => useNextQuestsOpen());
    expect(result.current.open).toBe(true);
    act(() => result.current.toggle());
    expect(result.current.open).toBe(false);
    expect(warn).toHaveBeenCalledTimes(2);
  });
});
