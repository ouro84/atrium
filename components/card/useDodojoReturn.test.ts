// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useDodojoReturn } from './useDodojoReturn';
import { LAST_VISIT_KEY, SEEN_STAGES_KEY, type SyncEvent } from '@/lib/dodojo/return';
import type { CardStage } from '@/types';

const EVENT: SyncEvent = { syncedAt: '2026-10-15T21:00:00.000Z', cardId: 'c1', cardLabel: 'Salle de bain', archived: false };

type Props = { stages: Record<string, CardStage>; events: SyncEvent[] };

function setup(initial: Props) {
  const celebrate = vi.fn();
  const showToast = vi.fn();
  const hook = renderHook((props: Props) => useDodojoReturn({ ...props, celebrate, showToast }), {
    initialProps: initial,
  });
  return { celebrate, showToast, ...hook };
}

beforeEach(() => {
  window.localStorage.clear();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe('useDodojoReturn', () => {
  it('première visite : ni toast ni célébration, puis mémorise la visite et les stades', () => {
    const { showToast, celebrate } = setup({ stages: { c1: 'nv1' }, events: [EVENT] });
    expect(showToast).not.toHaveBeenCalled();
    expect(celebrate).not.toHaveBeenCalled();
    expect(window.localStorage.getItem(LAST_VISIT_KEY)).not.toBeNull();
    expect(window.localStorage.getItem(SEEN_STAGES_KEY)).toBe('{"c1":"nv1"}');
  });

  it('dernière visite antérieure à un événement : toast de retour', () => {
    window.localStorage.setItem(LAST_VISIT_KEY, '2026-10-15T08:00:00.000Z');
    const { showToast } = setup({ stages: { c1: 'base' }, events: [EVENT] });
    expect(showToast).toHaveBeenCalledTimes(1);
    expect(showToast).toHaveBeenCalledWith('1 élément(s) coché(s) via Dodojo depuis ta dernière visite.', {
      durationMs: 8000,
    });
  });

  it('montée de stade depuis la dernière visite : célébration rejouée une fois', () => {
    window.localStorage.setItem(SEEN_STAGES_KEY, '{"c1":"base"}');
    const { celebrate } = setup({ stages: { c1: 'nv1' }, events: [] });
    expect(celebrate).toHaveBeenCalledTimes(1);
    expect(celebrate).toHaveBeenCalledWith('c1');
  });

  it('nouveaux stades en cours de visite : mémoire mise à jour, aucune nouvelle célébration', () => {
    window.localStorage.setItem(SEEN_STAGES_KEY, '{"c1":"base"}');
    const { celebrate, rerender } = setup({ stages: { c1: 'base' }, events: [] });
    rerender({ stages: { c1: 'nv1' }, events: [] });
    expect(window.localStorage.getItem(SEEN_STAGES_KEY)).toBe('{"c1":"nv1"}');
    expect(celebrate).not.toHaveBeenCalled();
  });

  it('localStorage indisponible : aucun toast, aucune célébration, aucune erreur', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied');
    });
    const celebrate = vi.fn();
    const showToast = vi.fn();
    expect(() =>
      renderHook(() => useDodojoReturn({ stages: { c1: 'nv1' }, events: [EVENT], celebrate, showToast }))
    ).not.toThrow();
    expect(showToast).not.toHaveBeenCalled();
    expect(celebrate).not.toHaveBeenCalled();
  });
});
