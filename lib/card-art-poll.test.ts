import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { Card } from '@/types';

const createClientMock = vi.fn();
vi.mock('@/lib/supabase/client', () => ({
  createClient: (...args: unknown[]) => createClientMock(...args),
}));

import {
  PENDING_SCHEDULE,
  REVEAL_SCHEDULE,
  scheduleDelay,
  createCardArtPoller,
  getCardArtPoller,
  type CardArtPoller,
  type PollDeps,
} from './card-art-poll';

function makeCard(id: string, imageUrlBase: string | null = null): Card {
  return { id, image_url_base: imageUrlBase, rarity: 'SR' } as unknown as Card;
}

function setup(initialHidden = false) {
  let hidden = initialHidden;
  const listeners = new Set<() => void>();
  const fetchCards = vi.fn<(ids: string[]) => Promise<Card[]>>(async (ids) => ids.map((id) => makeCard(id)));
  const deps: PollDeps = {
    fetchCards,
    setTimer: (cb, ms) => setTimeout(cb, ms),
    clearTimer: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
    now: () => Date.now(),
    isHidden: () => hidden,
    onVisibilityChange: (cb) => {
      listeners.add(cb);
      return () => {
        listeners.delete(cb);
      };
    },
  };
  return {
    poller: createCardArtPoller(deps),
    fetchCards,
    listeners,
    setHidden(value: boolean) {
      hidden = value;
      listeners.forEach((cb) => cb());
    },
  };
}

function watch(poller: CardArtPoller, cardId: string, timeoutMs = 60_000) {
  const onCard = vi.fn<(card: Card | null) => void>();
  const onReady = vi.fn<() => void>();
  const unsubscribe = poller.subscribe(cardId, { timeoutMs, schedule: PENDING_SCHEDULE, onCard, onReady });
  return { onCard, onReady, unsubscribe };
}

async function advance(ms: number): Promise<void> {
  await vi.advanceTimersByTimeAsync(ms);
}

describe('card-art-poll', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    createClientMock.mockReset();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('(a) scheduleDelay : ralentit puis répète le dernier délai', () => {
    expect(PENDING_SCHEDULE).toEqual([1800, 2500, 3500, 5000, 7000]);
    expect(REVEAL_SCHEDULE).toEqual([1800]);
    expect(scheduleDelay(PENDING_SCHEDULE, 0)).toBe(1800);
    expect(scheduleDelay(PENDING_SCHEDULE, 4)).toBe(7000);
    expect(scheduleDelay(PENDING_SCHEDULE, 5)).toBe(7000);
    expect(scheduleDelay(PENDING_SCHEDULE, 99)).toBe(7000);
    expect(scheduleDelay(REVEAL_SCHEDULE, 7)).toBe(1800);
  });

  it('(b) deux abonnés du même instant : une seule requête avec les deux ids, puis une par échéance', async () => {
    const { poller, fetchCards } = setup();
    watch(poller, 'c1');
    watch(poller, 'c2');

    await advance(0);
    expect(fetchCards).toHaveBeenCalledTimes(1);
    expect(fetchCards.mock.calls[0][0]).toEqual(['c1', 'c2']);

    await advance(1799);
    expect(fetchCards).toHaveBeenCalledTimes(1);
    await advance(1);
    expect(fetchCards).toHaveBeenCalledTimes(2);
    expect(fetchCards.mock.calls[1][0]).toEqual(['c1', 'c2']);

    await advance(2500);
    expect(fetchCards).toHaveBeenCalledTimes(3);
  });

  it('(c) 25 s avec deux cartes jamais prêtes : au plus 7 requêtes', async () => {
    const { poller, fetchCards } = setup();
    watch(poller, 'c1');
    watch(poller, 'c2');

    await advance(25_000);

    expect(fetchCards.mock.calls.length).toBeLessThanOrEqual(7);
    for (const [ids] of fetchCards.mock.calls) expect(ids).toEqual(['c1', 'c2']);
  });

  it("(d) une ligne avec image_url_base : onCard puis onReady une fois, l'abonné sort du groupe", async () => {
    const { poller, fetchCards } = setup();
    fetchCards.mockImplementation(async (ids) => ids.map((id) => makeCard(id, id === 'c1' ? 'https://img/base.webp' : null)));
    const c1 = watch(poller, 'c1');
    const c2 = watch(poller, 'c2');

    await advance(0);

    expect(c1.onCard).toHaveBeenCalledTimes(1);
    expect(c1.onCard.mock.calls[0][0]?.image_url_base).toBe('https://img/base.webp');
    expect(c1.onReady).toHaveBeenCalledTimes(1);
    expect(c1.onCard.mock.invocationCallOrder[0]).toBeLessThan(c1.onReady.mock.invocationCallOrder[0]);
    expect(c2.onReady).not.toHaveBeenCalled();

    await advance(10_000);
    expect(fetchCards.mock.calls.length).toBeGreaterThan(1);
    for (const [ids] of fetchCards.mock.calls.slice(1)) expect(ids).toEqual(['c2']);
    expect(c1.onReady).toHaveBeenCalledTimes(1);
  });

  it('(e) délai écoulé : onReady une fois, aucune requête de plus pour cet abonné', async () => {
    const { poller, fetchCards } = setup();
    const c1 = watch(poller, 'c1', 5000);

    await advance(4999);
    expect(c1.onReady).not.toHaveBeenCalled();
    await advance(1);
    expect(c1.onReady).toHaveBeenCalledTimes(1);

    const callsAtDeadline = fetchCards.mock.calls.length;
    await advance(60_000);
    expect(fetchCards.mock.calls.length).toBe(callsAtDeadline);
    expect(c1.onReady).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('(f) onglet caché : aucune requête, le temps caché ne compte pas ; au retour requête immédiate puis cadence', async () => {
    const hiddenFromStart = setup(true);
    const early = watch(hiddenFromStart.poller, 'c1', 5000);
    await advance(120_000);
    expect(hiddenFromStart.fetchCards).not.toHaveBeenCalled();
    expect(early.onReady).not.toHaveBeenCalled();

    const { poller, fetchCards, setHidden } = setup();
    const c1 = watch(poller, 'c1', 5000);
    await advance(1000);
    expect(fetchCards).toHaveBeenCalledTimes(1);

    setHidden(true);
    await advance(100_000);
    expect(fetchCards).toHaveBeenCalledTimes(1);
    expect(c1.onReady).not.toHaveBeenCalled();

    setHidden(false);
    await advance(0);
    expect(fetchCards).toHaveBeenCalledTimes(2);
    expect(c1.onReady).not.toHaveBeenCalled();

    // La cadence reprend (2e délai du barème), puis le temps visible restant (1 s + 2,5 s + 1,5 s) s'écoule.
    await advance(2499);
    expect(fetchCards).toHaveBeenCalledTimes(2);
    await advance(1);
    expect(fetchCards).toHaveBeenCalledTimes(3);
    await advance(1500);
    expect(c1.onReady).toHaveBeenCalledTimes(1);
  });

  it('(g) le dernier désabonné efface le minuteur ; monter, démonter, remonter : une seule file', async () => {
    const solo = setup();
    const only = watch(solo.poller, 'c1');
    await advance(0);
    expect(solo.fetchCards).toHaveBeenCalledTimes(1);
    expect(solo.listeners.size).toBe(1);
    only.unsubscribe();
    expect(vi.getTimerCount()).toBe(0);
    expect(solo.listeners.size).toBe(0);
    await advance(100_000);
    expect(solo.fetchCards).toHaveBeenCalledTimes(1);

    const { poller, fetchCards } = setup();
    watch(poller, 'c1').unsubscribe();
    const remounted = watch(poller, 'c1');
    await advance(0);
    expect(fetchCards).toHaveBeenCalledTimes(1);
    await advance(1800);
    expect(fetchCards).toHaveBeenCalledTimes(2);
    expect(vi.getTimerCount()).toBe(1);

    remounted.unsubscribe();
    await advance(100_000);
    expect(fetchCards).toHaveBeenCalledTimes(2);
  });

  it('(h) fetchCards rejette : console.error appelé, le sondage continue à l’échéance suivante', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { poller, fetchCards } = setup();
    fetchCards.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const c1 = watch(poller, 'c1');

    await advance(0);
    expect(consoleError).toHaveBeenCalledTimes(1);
    expect(c1.onCard).not.toHaveBeenCalled();

    await advance(1799);
    expect(fetchCards).toHaveBeenCalledTimes(1);
    await advance(1);
    expect(fetchCards).toHaveBeenCalledTimes(2);
    expect(c1.onCard).toHaveBeenCalledTimes(1);
    consoleError.mockRestore();
  });

  it('(i) carte absente de la réponse : onCard(null), l’autre inchangée, aucune exception', async () => {
    const { poller, fetchCards } = setup();
    fetchCards.mockImplementation(async () => [makeCard('c1')]);
    const c1 = watch(poller, 'c1');
    const c2 = watch(poller, 'c2', 5000);

    await advance(0);

    expect(c1.onCard).toHaveBeenCalledTimes(1);
    expect(c1.onCard.mock.calls[0][0]?.id).toBe('c1');
    expect(c2.onCard).toHaveBeenCalledTimes(1);
    expect(c2.onCard.mock.calls[0][0]).toBeNull();

    await advance(5000);
    expect(c2.onReady).toHaveBeenCalledTimes(1);
    expect(c1.onReady).not.toHaveBeenCalled();
  });

  it('(j) un abonnement tardif déclenche une requête immédiate groupée avec les ids en cours', async () => {
    const { poller, fetchCards } = setup();
    watch(poller, 'c1');
    await advance(3000);
    expect(fetchCards).toHaveBeenCalledTimes(2);

    watch(poller, 'c2');
    await advance(0);

    expect(fetchCards).toHaveBeenCalledTimes(3);
    expect(fetchCards.mock.calls[2][0]).toEqual(['c1', 'c2']);
  });

  it('un onReady déjà envoyé n’est pas rejoué après désabonnement', async () => {
    const { poller } = setup();
    const c1 = watch(poller, 'c1', 1000);
    await advance(1000);
    expect(c1.onReady).toHaveBeenCalledTimes(1);
    c1.unsubscribe();
    await advance(10_000);
    expect(c1.onReady).toHaveBeenCalledTimes(1);
  });

  it("lecture finale : l'illustration écrite entre la dernière échéance et le délai est transmise par onCard avant onReady", async () => {
    const { poller, fetchCards } = setup();
    // L'illustration n'existe qu'à partir de 4,6 s : après l'échéance de 4,3 s, avant le délai de 5 s.
    const writtenAt = Date.now() + 4600;
    fetchCards.mockImplementation(async (ids) =>
      ids.map((id) => makeCard(id, Date.now() >= writtenAt ? 'https://img/base.webp' : null)),
    );
    const c1 = watch(poller, 'c1', 5000);

    await advance(4999);
    expect(c1.onReady).not.toHaveBeenCalled();
    await advance(1);

    expect(c1.onReady).toHaveBeenCalledTimes(1);
    const last = c1.onCard.mock.calls.at(-1)?.[0];
    expect(last?.image_url_base).toBe('https://img/base.webp');
    expect(c1.onCard.mock.invocationCallOrder.at(-1)).toBeLessThan(c1.onReady.mock.invocationCallOrder[0]);
  });

  it('lecture finale groupée : 25 s avec deux cartes jamais prêtes = 6 échéances + 1 lecture finale, 7 requêtes', async () => {
    const { poller, fetchCards } = setup();
    const c1 = watch(poller, 'c1', 25_000);
    const c2 = watch(poller, 'c2', 25_000);

    await advance(25_000);

    expect(fetchCards).toHaveBeenCalledTimes(7);
    for (const [ids] of fetchCards.mock.calls) expect(ids).toEqual(['c1', 'c2']);
    expect(c1.onReady).toHaveBeenCalledTimes(1);
    expect(c2.onReady).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('lecture finale en échec : onReady est appelé quand même, l’erreur est journalisée', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { poller, fetchCards } = setup();
    const c1 = watch(poller, 'c1', 5000);
    await advance(4999);
    fetchCards.mockRejectedValueOnce(new TypeError('Failed to fetch'));

    await advance(1);

    expect(c1.onReady).toHaveBeenCalledTimes(1);
    expect(consoleError).toHaveBeenCalledTimes(1);
    consoleError.mockRestore();
  });

  it('callback qui lève : console.error, le sondage continue pour l’autre abonné', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { poller, fetchCards } = setup();
    fetchCards.mockImplementation(async (ids) => ids.map((id) => makeCard(id, id === 'c1' ? 'https://img/base.webp' : null)));
    const c1 = watch(poller, 'c1');
    c1.onCard.mockImplementation(() => {
      throw new Error('setState boom');
    });
    c1.onReady.mockImplementation(() => {
      throw new Error('ready boom');
    });
    const c2 = watch(poller, 'c2', 5000);

    await advance(0);

    expect(c1.onCard).toHaveBeenCalledTimes(1);
    expect(c1.onReady).toHaveBeenCalledTimes(1);
    expect(consoleError).toHaveBeenCalledTimes(2);

    await advance(5000);
    // Le groupe n'est pas mort : c2 a continué d'être lu puis a reçu son onReady.
    expect(fetchCards.mock.calls.length).toBeGreaterThan(2);
    expect(c2.onCard.mock.calls.length).toBeGreaterThan(1);
    expect(c2.onReady).toHaveBeenCalledTimes(1);
    consoleError.mockRestore();
  });

  it('requête qui ne revient jamais : abandonnée après 10 s comme une erreur, onReady quand même, le sondage continue', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { poller, fetchCards } = setup();
    fetchCards.mockImplementationOnce(() => new Promise<Card[]>(() => {}));
    const c1 = watch(poller, 'c1', 5000);
    const c2 = watch(poller, 'c2', 60_000);

    await advance(9999);
    expect(fetchCards).toHaveBeenCalledTimes(1);
    expect(c1.onReady).not.toHaveBeenCalled();

    await advance(1);
    expect(consoleError).toHaveBeenCalledTimes(1);
    expect(c1.onReady).toHaveBeenCalledTimes(1);
    expect(c2.onReady).not.toHaveBeenCalled();

    // Le groupe n'est pas figé : la cadence reprend pour l'abonné restant.
    await advance(5000);
    expect(fetchCards.mock.calls.length).toBeGreaterThan(1);
    expect(fetchCards.mock.calls.at(-1)?.[0]).toEqual(['c2']);
    consoleError.mockRestore();
  });

  it('getCardArtPoller : rien à l’import, instance unique créée à la demande', () => {
    expect(createClientMock).not.toHaveBeenCalled();
    const first = getCardArtPoller();
    const second = getCardArtPoller();
    expect(first).toBe(second);
  });
});
