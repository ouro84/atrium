// app/reserve/page.test.tsx
// D4 (issue #156) : une erreur Supabase ne doit jamais s'afficher comme une
// Réserve vide — la page lève, comme /exposition (convention lib/CLAUDE.md).

import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';
import { makeSupabase, type QueryResult } from '@/lib/__tests__/supabase-mock';

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }));
vi.mock('@/components/card/ReserveClient', () => ({ ReserveClient: () => null }));

import ReservePage from './page';
import { createClient } from '@/lib/supabase/server';

function useResponses(responses: QueryResult[]) {
  (createClient as unknown as Mock).mockResolvedValue(makeSupabase({ user: { id: 'user-1' }, responses }));
}

const CARD = { id: 'c1', status: 'DECK' };

beforeEach(() => {
  vi.clearAllMocks();
});

describe('ReservePage — D4 (erreurs Supabase)', () => {
  it('erreur sur les cartes DECK → lève', async () => {
    useResponses([{ data: null, error: { message: 'cards boom' } }, { count: 0 }]);

    await expect(ReservePage()).rejects.toThrow('cards boom');
  });

  it('erreur sur le compte HAND → lève', async () => {
    useResponses([{ data: [CARD], error: null }, { count: null, error: { message: 'count boom' } }]);

    await expect(ReservePage()).rejects.toThrow('count boom');
  });

  it('erreur sur les quêtes → lève', async () => {
    useResponses([
      { data: [CARD], error: null },
      { count: 1, error: null },
      { data: null, error: { message: 'quests boom' } },
      { data: [], error: null },
      { data: [], error: null },
    ]);

    await expect(ReservePage()).rejects.toThrow('quests boom');
  });

  it('erreur sur le matériel → lève', async () => {
    useResponses([
      { data: [CARD], error: null },
      { count: 1, error: null },
      { data: [], error: null },
      { data: null, error: { message: 'materials boom' } },
      { data: [], error: null },
    ]);

    await expect(ReservePage()).rejects.toThrow('materials boom');
  });

  it('erreur sur le compte de photos → lève', async () => {
    useResponses([
      { data: [CARD], error: null },
      { count: 1, error: null },
      { data: [], error: null },
      { data: [], error: null },
      { data: null, error: { message: 'photos boom' } },
    ]);

    await expect(ReservePage()).rejects.toThrow('photos boom');
  });

  it('charge quêtes (avec sous-étapes), matériel et photos par carte (#192)', async () => {
    const steps = [{ id: 's1', quest_id: 'q1', label: 'Étape', sequence_order: 1, is_completed: false }];
    useResponses([
      { data: [CARD, { id: 'c2', status: 'DECK' }], error: null },
      { count: 1, error: null },
      {
        data: [
          { id: 'q1', card_id: 'c1', title: 'Q1', sequence_order: 1, is_completed: false, quest_steps: steps },
          { id: 'q2', card_id: 'c2', title: 'Q2', sequence_order: 1, is_completed: true, quest_steps: [] },
        ],
        error: null,
      },
      {
        data: [
          { id: 'm1', card_id: 'c1', name: 'Vis', quantity: '20', is_acquired: false },
          { id: 'm2', card_id: 'c2', name: 'Colle', quantity: '1', is_acquired: false },
        ],
        error: null,
      },
      { data: [{ card_id: 'c1' }, { card_id: 'c1' }], error: null },
    ]);

    const element = await ReservePage();

    expect(element.props.photoCountById).toEqual({ c1: 2 });
    expect(element.props.expositionFull).toBe(false);
    const [first, second] = element.props.initialCards;
    expect(first.quests).toHaveLength(1);
    expect(first.quests[0].steps).toEqual(steps);
    expect(first.quests[0]).not.toHaveProperty('quest_steps');
    expect(first.materials.map((m: { id: string }) => m.id)).toEqual(['m1']);
    expect(second.quests.map((q: { id: string }) => q.id)).toEqual(['q2']);
    expect(second.materials.map((m: { id: string }) => m.id)).toEqual(['m2']);
  });

  it('Exposition à MAX_HAND cartes → expositionFull', async () => {
    useResponses([
      { data: [CARD], error: null },
      { count: 5, error: null },
      { data: [], error: null },
      { data: [], error: null },
      { data: [], error: null },
    ]);

    const element = await ReservePage();

    expect(element.props.expositionFull).toBe(true);
  });

  it('Réserve réellement vide → rend la page sans requête de quêtes', async () => {
    useResponses([{ data: [], error: null }, { count: 2, error: null }]);

    const element = await ReservePage();

    expect(element.props).toEqual({ initialCards: [], expositionFull: false, photoCountById: {} });
  });
});
