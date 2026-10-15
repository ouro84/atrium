// lib/auth-user.test.ts
// getUserOrError : helper de session partagé par les Server Actions, sorti du
// module 'use server' de lib/actions.ts (refactor #156).

import { describe, it, expect } from 'vitest';
import { makeSupabase } from './__tests__/supabase-mock';
import { getUserOrError } from './auth-user';

type Client = Parameters<typeof getUserOrError>[0];

describe('getUserOrError', () => {
  it('session présente → id de l’utilisateur', async () => {
    const client = makeSupabase({ user: { id: 'user-1' } });

    expect(await getUserOrError(client as unknown as Client)).toEqual({ userId: 'user-1' });
  });

  it('sans session → « Non authentifié »', async () => {
    const client = makeSupabase({ user: null });

    expect(await getUserOrError(client as unknown as Client)).toEqual({ error: 'Non authentifié' });
  });
});
