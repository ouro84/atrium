// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import type { Card } from '@/types';
import type { SubscribeOptions } from '@/lib/card-art-poll';
import { useCardImagePoll, IMAGE_POLL_INTERVAL_MS, IMAGE_POLL_TIMEOUT_MS } from './useCardImagePoll';

interface Sub {
  cardId: string;
  opts: SubscribeOptions;
  unsubscribe: ReturnType<typeof vi.fn>;
}

const subs: Sub[] = [];
const subscribe = vi.fn((cardId: string, opts: SubscribeOptions) => {
  const sub: Sub = { cardId, opts, unsubscribe: vi.fn() };
  subs.push(sub);
  return sub.unsubscribe;
});

vi.mock('@/lib/card-art-poll', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/card-art-poll')>();
  return { ...actual, getCardArtPoller: () => ({ subscribe }) };
});

import { PENDING_SCHEDULE, REVEAL_SCHEDULE } from '@/lib/card-art-poll';

function makeCard(overrides: Partial<{ id: string; image_url_base: string | null }> = {}): Card {
  return { id: 'card-1', image_url_base: null, rarity: 'SR', ...overrides } as unknown as Card;
}

const last = () => subs[subs.length - 1];

describe('useCardImagePoll', () => {
  beforeEach(() => {
    subs.length = 0;
    subscribe.mockClear();
  });

  it('garde ses exports de constantes', () => {
    expect(IMAGE_POLL_INTERVAL_MS).toBe(1800);
    expect(IMAGE_POLL_TIMEOUT_MS).toBe(25000);
  });

  it("ne s'abonne pas tant que cardId est null", () => {
    const { result } = renderHook(() => useCardImagePoll(null));
    expect(subscribe).not.toHaveBeenCalled();
    expect(result.current).toMatchObject({ card: null, ready: false });
  });

  it("s'abonne avec cardId, 25 s et PENDING_SCHEDULE par défaut", () => {
    renderHook(() => useCardImagePoll('card-1'));
    expect(subscribe).toHaveBeenCalledTimes(1);
    expect(last().cardId).toBe('card-1');
    expect(last().opts.timeoutMs).toBe(25000);
    expect(last().opts.schedule).toEqual(PENDING_SCHEDULE);
  });

  it('transmet timeoutMs et schedule passés en option', () => {
    renderHook(() => useCardImagePoll('card-1', { timeoutMs: 45_000, schedule: REVEAL_SCHEDULE }));
    expect(last().opts.timeoutMs).toBe(45_000);
    expect(last().opts.schedule).toEqual(REVEAL_SCHEDULE);
  });

  it('un barème vide retombe sur PENDING_SCHEDULE (jamais une boucle sans délai)', () => {
    renderHook(() => useCardImagePoll('card-1', { schedule: [] }));
    expect(last().opts.schedule).toEqual(PENDING_SCHEDULE);
  });

  it('un tableau de cadence recréé à chaque rendu ne réabonne pas', () => {
    const { rerender } = renderHook(() => useCardImagePoll('card-1', { schedule: [1800] }));
    rerender();
    rerender();
    expect(subscribe).toHaveBeenCalledTimes(1);
    expect(last().unsubscribe).not.toHaveBeenCalled();
  });

  it('onCard met card à jour, onReady passe ready à vrai', () => {
    const { result } = renderHook(() => useCardImagePoll('card-1'));

    act(() => last().opts.onCard(makeCard()));
    expect(result.current.card?.id).toBe('card-1');
    expect(result.current.ready).toBe(false);

    act(() => last().opts.onCard(makeCard({ image_url_base: 'https://img/base.png' })));
    act(() => last().opts.onReady());

    expect(result.current.card?.image_url_base).toBe('https://img/base.png');
    expect(result.current.ready).toBe(true);
  });

  it("onCard(null) (absente de la réponse) n'efface pas une carte déjà lue", () => {
    const { result } = renderHook(() => useCardImagePoll('card-1'));

    act(() => last().opts.onCard(makeCard({ image_url_base: 'https://img/base.png' })));
    act(() => last().opts.onCard(null));

    expect(result.current.card?.image_url_base).toBe('https://img/base.png');
  });

  it('skip() passe ready à vrai et se désabonne', () => {
    const { result } = renderHook(() => useCardImagePoll('card-1'));

    act(() => result.current.skip());

    expect(result.current.ready).toBe(true);
    expect(last().unsubscribe).toHaveBeenCalled();
  });

  it('le démontage se désabonne', () => {
    const { unmount } = renderHook(() => useCardImagePoll('card-1'));
    unmount();
    expect(last().unsubscribe).toHaveBeenCalledTimes(1);
  });

  it("un changement de cardId se désabonne, se réabonne et remet l'état à zéro", () => {
    const { result, rerender } = renderHook(({ id }: { id: string | null }) => useCardImagePoll(id), {
      initialProps: { id: 'card-1' as string | null },
    });
    act(() => last().opts.onCard(makeCard({ image_url_base: 'https://img/base.png' })));
    act(() => last().opts.onReady());
    expect(result.current).toMatchObject({ ready: true });
    const first = last();

    rerender({ id: 'card-2' });

    expect(first.unsubscribe).toHaveBeenCalledTimes(1);
    expect(subscribe).toHaveBeenCalledTimes(2);
    expect(last().cardId).toBe('card-2');
    expect(result.current.card).toBeNull();
    expect(result.current.ready).toBe(false);

    rerender({ id: null });
    expect(last().unsubscribe).toHaveBeenCalledTimes(1);
    expect(subscribe).toHaveBeenCalledTimes(2);
  });
});
