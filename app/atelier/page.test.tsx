// app/atelier/page.test.tsx
// L'Atelier (issue #194, PR c, spec §4.6) : une erreur de lecture des catégories atteint
// app/atelier/error.tsx (la page lève, convention lib/CLAUDE.md), au lieu d'afficher un établi
// « sans catégorie active » trompeur.

import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';
import { makeSupabase, type QueryResult } from '@/lib/__tests__/supabase-mock';

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }));
vi.mock('@/components/atelier/etabli/Etabli', () => ({ Etabli: () => null }));

import AtelierPage from './page';
import { createClient } from '@/lib/supabase/server';

function useResponses(responses: QueryResult[]) {
  (createClient as unknown as Mock).mockResolvedValue(makeSupabase({ user: { id: 'user-1' }, responses }));
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('AtelierPage — catégories', () => {
  it('erreur de lecture des catégories → lève', async () => {
    useResponses([{ data: null, error: { message: 'categories boom' } }]);

    await expect(AtelierPage()).rejects.toThrow('categories boom');
  });

  it('catégories lues → rend l’établi avec elles', async () => {
    const categories = [{ id: 'c1', user_id: 'user-1', name: 'Tech', element: 'LIGHTNING', is_active: true }];
    useResponses([{ data: categories, error: null }]);

    const element = await AtelierPage();

    expect(element.props.categories).toEqual(categories);
  });
});
