import { describe, it, expect, vi, beforeAll, beforeEach, afterEach, type Mock } from 'vitest';
import { randomBytes } from 'node:crypto';
import { makeSupabase, type MockSupabase } from '@/lib/__tests__/supabase-mock';

const cookieSet = vi.fn();
let headerValues: Record<string, string> = {};

vi.mock('next/headers', () => ({
  cookies: vi.fn(async () => ({ set: cookieSet })),
  headers: vi.fn(async () => new Headers(headerValues)),
}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }));
vi.mock('@/lib/dodojo/sync', () => ({ syncUserFromDodojo: vi.fn() }));
vi.mock('@/lib/dodojo/oauth', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/dodojo/oauth')>()),
  registerClient: vi.fn(),
  revokeToken: vi.fn(),
}));

import { connectDodojo, disconnectDodojo, syncDodojoNow } from './dodojo-actions';
import { syncUserFromDodojo } from '@/lib/dodojo/sync';
import { createClient } from '@/lib/supabase/server';
import { openPending, registerClient, revokeToken } from '@/lib/dodojo/oauth';
import { encryptSecret } from '@/lib/crypto';
import { revalidatePath } from 'next/cache';

const USER = { id: 'user-1' };

function useSupabase(client: MockSupabase) {
  (createClient as unknown as Mock).mockResolvedValue(client);
}

beforeAll(() => {
  process.env.DODOJO_TOKEN_ENC_KEY = randomBytes(32).toString('base64');
});

beforeEach(() => {
  vi.clearAllMocks();
  headerValues = { origin: 'https://atrium-git-feat.vercel.app' };
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => vi.restoreAllMocks());

describe('connectDodojo', () => {
  it('sans session → Non authentifié, aucun appel à Dodojo', async () => {
    useSupabase(makeSupabase({ user: null }));
    await expect(connectDodojo()).resolves.toEqual({ error: 'Non authentifié' });
    expect(registerClient).not.toHaveBeenCalled();
  });

  it('DCR avec redirect_uri de l’origine courante, cookie chiffré, URL d’autorisation', async () => {
    useSupabase(makeSupabase({ user: USER }));
    vi.mocked(registerClient).mockResolvedValue('client-42');

    const result = await connectDodojo();

    expect(registerClient).toHaveBeenCalledWith('https://atrium-git-feat.vercel.app/api/dodojo/callback');
    const url = new URL(result.url ?? '');
    expect(url.pathname).toBe('/oauth/authorize');
    expect(url.searchParams.get('client_id')).toBe('client-42');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');

    const [name, value, options] = cookieSet.mock.calls[0];
    expect(name).toBe('dodojo_oauth');
    expect(options).toMatchObject({ httpOnly: true, sameSite: 'lax', path: '/api/dodojo/callback', maxAge: 600 });
    const pending = openPending(value);
    expect(pending).toMatchObject({
      clientId: 'client-42',
      redirectUri: 'https://atrium-git-feat.vercel.app/api/dodojo/callback',
      state: url.searchParams.get('state'),
    });
    expect(value).not.toContain('client-42');
  });

  it('DCR en échec → message OAuth, aucun cookie', async () => {
    useSupabase(makeSupabase({ user: USER }));
    vi.mocked(registerClient).mockRejectedValue(new Error('register 429 rate_limited'));
    await expect(connectDodojo()).resolves.toEqual({ error: 'Connexion à Dodojo annulée ou impossible.' });
    expect(cookieSet).not.toHaveBeenCalled();
  });

  it('origine introuvable → message OAuth', async () => {
    headerValues = {};
    useSupabase(makeSupabase({ user: USER }));
    await expect(connectDodojo()).resolves.toEqual({ error: 'Connexion à Dodojo annulée ou impossible.' });
    expect(registerClient).not.toHaveBeenCalled();
  });
});

describe('disconnectDodojo', () => {
  it('révoque le refresh token déchiffré puis supprime la ligne', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [{ data: { refresh_token_enc: encryptSecret('refresh-1') }, error: null }, { error: null }],
    });
    useSupabase(client);
    vi.mocked(revokeToken).mockResolvedValue(true);

    await expect(disconnectDodojo()).resolves.toEqual({});
    expect(revokeToken).toHaveBeenCalledWith('refresh-1');
    expect(client._builder.delete).toHaveBeenCalled();
    expect(client._builder.eq).toHaveBeenCalledWith('user_id', 'user-1');
    expect(revalidatePath).toHaveBeenCalledWith('/profil');
  });

  it('révocation impossible → supprime quand même la ligne', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [{ data: { refresh_token_enc: encryptSecret('refresh-1') }, error: null }, { error: null }],
    });
    useSupabase(client);
    vi.mocked(revokeToken).mockResolvedValue(false);
    await expect(disconnectDodojo()).resolves.toEqual({});
    expect(client._builder.delete).toHaveBeenCalled();
  });

  it('chiffré illisible → pas de révocation, ligne supprimée', async () => {
    const client = makeSupabase({
      user: USER,
      responses: [{ data: { refresh_token_enc: 'v1.AAAA.BBBB.CCCC' }, error: null }, { error: null }],
    });
    useSupabase(client);
    await expect(disconnectDodojo()).resolves.toEqual({});
    expect(revokeToken).not.toHaveBeenCalled();
    expect(client._builder.delete).toHaveBeenCalled();
  });

  it('suppression en erreur → { error }', async () => {
    useSupabase(
      makeSupabase({
        user: USER,
        responses: [{ data: null, error: null }, { error: { message: 'rls' } }],
      })
    );
    await expect(disconnectDodojo()).resolves.toEqual({ error: 'Erreur base de données' });
  });

  it('sans session → Non authentifié', async () => {
    useSupabase(makeSupabase({ user: null }));
    await expect(disconnectDodojo()).resolves.toEqual({ error: 'Non authentifié' });
  });
});

describe('syncDodojoNow', () => {
  it('sous la session : n coché(s), revalidation Exposition et profil', async () => {
    const client = makeSupabase({ user: USER });
    useSupabase(client);
    vi.mocked(syncUserFromDodojo).mockResolvedValue({ ok: true, checked: 3, archivedCardIds: [] });
    await expect(syncDodojoNow()).resolves.toEqual({ ok: true, message: '3 élément(s) coché(s)' });
    expect(syncUserFromDodojo).toHaveBeenCalledWith(client, 'user-1');
    expect(revalidatePath).toHaveBeenCalledWith('/exposition');
    expect(revalidatePath).toHaveBeenCalledWith('/profil');
  });

  it('rien de nouveau', async () => {
    useSupabase(makeSupabase({ user: USER }));
    vi.mocked(syncUserFromDodojo).mockResolvedValue({ ok: true, checked: 0, archivedCardIds: [] });
    await expect(syncDodojoNow()).resolves.toEqual({ ok: true, message: 'Rien de nouveau dans Dodojo.' });
  });

  it('connexion expirée → message et profil revalidé', async () => {
    useSupabase(makeSupabase({ user: USER }));
    vi.mocked(syncUserFromDodojo).mockResolvedValue({ ok: false, reason: 'reconnect' });
    await expect(syncDodojoNow()).resolves.toEqual({ ok: false, message: 'Connexion Dodojo expirée.' });
    expect(revalidatePath).toHaveBeenCalledWith('/profil');
  });

  it('échec passager ou exception → message générique', async () => {
    useSupabase(makeSupabase({ user: USER }));
    vi.mocked(syncUserFromDodojo).mockResolvedValueOnce({ ok: false, reason: 'unavailable' });
    await expect(syncDodojoNow()).resolves.toEqual({ ok: false, message: 'Synchronisation impossible — réessaie plus tard.' });
    vi.mocked(syncUserFromDodojo).mockRejectedValueOnce(new Error('boom'));
    await expect(syncDodojoNow()).resolves.toEqual({ ok: false, message: 'Synchronisation impossible — réessaie plus tard.' });
  });

  it('sans session → Non authentifié, aucune synchro', async () => {
    useSupabase(makeSupabase({ user: null }));
    await expect(syncDodojoNow()).resolves.toEqual({ ok: false, message: 'Non authentifié' });
    expect(syncUserFromDodojo).not.toHaveBeenCalled();
  });
});
