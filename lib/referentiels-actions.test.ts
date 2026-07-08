// lib/referentiels-actions.test.ts
// Server Actions CRUD du référentiel categories (issue #35). Mock Supabase partagé,
// même pattern que lib/actions.test.ts.

import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';
import { makeSupabase, type MockSupabase } from './__tests__/supabase-mock';

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

import { createCategory, updateCategory, toggleCategoryActive, deleteCategory } from '@/lib/referentiels-actions';
import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';

const USER = { id: 'user-1' };

function useSupabase(client: MockSupabase) {
  (createClient as unknown as Mock).mockResolvedValue(client);
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('createCategory', () => {
  it('R-01 : sans session → erreur, pas d’insert', async () => {
    useSupabase(makeSupabase({ user: null }));
    const res = await createCategory('Couture', 'PLANT');
    expect(res.error).toBe('Non authentifié');
  });

  it('R-02 : nom vide/espaces → erreur, pas d’insert', async () => {
    const client = makeSupabase({ user: USER });
    useSupabase(client);
    const res = await createCategory('   ', 'PLANT');
    expect(res.error).toBe('Nom requis');
    expect(client._builder.insert).not.toHaveBeenCalled();
  });

  it('R-03 : nom + élément valides → insert, revalidation, succès', async () => {
    const client = makeSupabase({ user: USER, responses: [{ error: null }] });
    useSupabase(client);
    const res = await createCategory('Couture', 'PLANT');
    expect(res).toEqual({});
    expect(client._builder.insert).toHaveBeenCalledWith({ name: 'Couture', element: 'PLANT' });
    expect(revalidatePath).toHaveBeenCalledWith('/admin/referentiels');
    expect(revalidatePath).toHaveBeenCalledWith('/atelier');
  });

  it('R-04 : nom dupliqué (contrainte unique, code 23505) → message dédié', async () => {
    const client = makeSupabase({ user: USER, responses: [{ error: { code: '23505' } }] });
    useSupabase(client);
    const res = await createCategory('Tech', 'METAL');
    expect(res.error).toBe('Ce nom existe déjà');
  });

  it('R-05 : autre erreur DB → message générique', async () => {
    const client = makeSupabase({ user: USER, responses: [{ error: { code: '500', message: 'boom' } }] });
    useSupabase(client);
    const res = await createCategory('Couture', 'PLANT');
    expect(res.error).toBe('Erreur base de données');
  });
});

describe('updateCategory', () => {
  it('R-06 : id + nom + élément → update par id, revalidation', async () => {
    const client = makeSupabase({ user: USER, responses: [{ error: null }] });
    useSupabase(client);
    const res = await updateCategory('cat-1', 'Couture', 'PLANT');
    expect(res).toEqual({});
    expect(client._builder.update).toHaveBeenCalledWith({ name: 'Couture', element: 'PLANT' });
    expect(client._builder.eq).toHaveBeenCalledWith('id', 'cat-1');
    expect(revalidatePath).toHaveBeenCalledWith('/admin/referentiels');
  });

  it('R-07 : nom vide → erreur, pas d’update', async () => {
    const client = makeSupabase({ user: USER });
    useSupabase(client);
    const res = await updateCategory('cat-1', '  ', 'PLANT');
    expect(res.error).toBe('Nom requis');
    expect(client._builder.update).not.toHaveBeenCalled();
  });
});

describe('toggleCategoryActive', () => {
  it('R-08 : bascule is_active par id, revalidation', async () => {
    const client = makeSupabase({ user: USER, responses: [{ error: null }] });
    useSupabase(client);
    const res = await toggleCategoryActive('cat-1', false);
    expect(res).toEqual({});
    expect(client._builder.update).toHaveBeenCalledWith({ is_active: false });
    expect(client._builder.eq).toHaveBeenCalledWith('id', 'cat-1');
    expect(revalidatePath).toHaveBeenCalledWith('/admin/referentiels');
    expect(revalidatePath).toHaveBeenCalledWith('/atelier');
  });
});

describe('deleteCategory', () => {
  it('R-09 : suppression réussie (count > 0) → succès', async () => {
    const client = makeSupabase({ user: USER, responses: [{ error: null, count: 1 }] });
    useSupabase(client);
    const res = await deleteCategory('cat-1');
    expect(res).toEqual({});
    expect(revalidatePath).toHaveBeenCalledWith('/admin/referentiels');
    expect(revalidatePath).toHaveBeenCalledWith('/atelier');
  });

  it('R-10 : count 0 → « introuvable », pas de revalidation', async () => {
    const client = makeSupabase({ user: USER, responses: [{ error: null, count: 0 }] });
    useSupabase(client);
    const res = await deleteCategory('cat-1');
    expect(res.error).toBe('Catégorie introuvable');
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
