// lib/profile-actions.test.ts
import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';
import { makeSupabase, type MockSupabase } from './__tests__/supabase-mock';

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }));

import { updateProfile, updatePassword } from '@/lib/profile-actions';
import { createClient } from '@/lib/supabase/server';

const USER = { id: 'user-1' };

function useSupabase(client: MockSupabase) {
  (createClient as unknown as Mock).mockResolvedValue(client);
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('updateProfile', () => {
  it('PA-01 : sans session → erreur, pas d’updateUser', async () => {
    const client = makeSupabase({ user: null });
    useSupabase(client);
    const res = await updateProfile('Jean', 'Dupont');
    expect(res.error).toBe('Non authentifié');
    expect(client.auth.updateUser).not.toHaveBeenCalled();
  });

  it('PA-02 : session valide → updateUser avec first_name/last_name', async () => {
    const client = makeSupabase({ user: USER });
    useSupabase(client);
    const res = await updateProfile('Jean', 'Dupont');
    expect(res).toEqual({});
    expect(client.auth.updateUser).toHaveBeenCalledWith({
      data: { first_name: 'Jean', last_name: 'Dupont' },
    });
  });

  it('PA-03 : erreur Supabase → message générique', async () => {
    const client = makeSupabase({ user: USER, updateUserError: { message: 'boom' } });
    useSupabase(client);
    const res = await updateProfile('Jean', 'Dupont');
    expect(res.error).toBe('Erreur base de données');
  });
});

describe('updatePassword', () => {
  it('PA-04 : sans session → erreur, pas d’updateUser', async () => {
    const client = makeSupabase({ user: null });
    useSupabase(client);
    const res = await updatePassword('nouveaumdp123', 'nouveaumdp123');
    expect(res.error).toBe('Non authentifié');
    expect(client.auth.updateUser).not.toHaveBeenCalled();
  });

  it('PA-05 : confirmation ne correspond pas → erreur, pas d’updateUser', async () => {
    const client = makeSupabase({ user: USER });
    useSupabase(client);
    const res = await updatePassword('nouveaumdp123', 'autrechose');
    expect(res.error).toBe('La confirmation ne correspond pas');
    expect(client.auth.updateUser).not.toHaveBeenCalled();
  });

  it('PA-06 : mdp + confirmation identiques → updateUser({password})', async () => {
    const client = makeSupabase({ user: USER });
    useSupabase(client);
    const res = await updatePassword('nouveaumdp123', 'nouveaumdp123');
    expect(res).toEqual({});
    expect(client.auth.updateUser).toHaveBeenCalledWith({ password: 'nouveaumdp123' });
  });

  it('PA-07 : erreur Supabase → message générique', async () => {
    const client = makeSupabase({ user: USER, updateUserError: { message: 'boom' } });
    useSupabase(client);
    const res = await updatePassword('nouveaumdp123', 'nouveaumdp123');
    expect(res.error).toBe('Erreur base de données');
  });
});
