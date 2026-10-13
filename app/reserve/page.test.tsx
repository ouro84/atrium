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
    ]);

    await expect(ReservePage()).rejects.toThrow('quests boom');
  });

  it('erreur sur le compte de photos → lève', async () => {
    useResponses([
      { data: [CARD], error: null },
      { count: 1, error: null },
      { data: [], error: null },
      { data: null, error: { message: 'photos boom' } },
    ]);

    await expect(ReservePage()).rejects.toThrow('photos boom');
  });

  it('compte les photos par carte pour la confirmation de suppression', async () => {
    useResponses([
      { data: [CARD], error: null },
      { count: 1, error: null },
      { data: [], error: null },
      { data: [{ card_id: 'c1' }, { card_id: 'c1' }], error: null },
    ]);

    const element = await ReservePage();

    expect(element.props.photoCountById).toEqual({ c1: 2 });
  });

  it('Réserve réellement vide → rend la page sans requête de quêtes', async () => {
    useResponses([{ data: [], error: null }, { count: 2, error: null }]);

    const element = await ReservePage();

    expect(element.props).toEqual({ initialCards: [], expositionFull: false, photoCountById: {} });
  });
});
