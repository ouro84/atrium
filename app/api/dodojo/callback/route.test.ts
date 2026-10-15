import { describe, it, expect, vi, beforeAll, beforeEach, afterEach, type Mock } from 'vitest';
import { randomBytes } from 'node:crypto';
import { NextRequest } from 'next/server';
import { makeSupabase, type MockSupabase } from '@/lib/__tests__/supabase-mock';

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }));
vi.mock('@/lib/dodojo/oauth', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/dodojo/oauth')>()),
  exchangeCode: vi.fn(),
}));

import { GET } from './route';
import { createClient } from '@/lib/supabase/server';
import { exchangeCode, sealPending } from '@/lib/dodojo/oauth';

const BASE = 'https://atrium-lime.vercel.app/api/dodojo/callback';
const PENDING = {
  state: 'state-1',
  verifier: 'verifier-1',
  clientId: 'client-1',
  redirectUri: BASE,
};
const TOKENS = { accessToken: 'at', refreshToken: 'rt', expiresAt: new Date('2026-10-15T11:00:00.000Z') };

function useSupabase(client: MockSupabase) {
  (createClient as unknown as Mock).mockResolvedValue(client);
}

function request(query: string, cookie: string | null = sealPending(PENDING)): NextRequest {
  const req = new NextRequest(`${BASE}?${query}`);
  if (cookie !== null) req.cookies.set('dodojo_oauth', cookie);
  return req;
}

function target(res: Response): string {
  const url = new URL(res.headers.get('location') ?? '');
  return url.pathname + url.search;
}

function clearsCookie(res: Response): boolean {
  const header = res.headers.get('set-cookie') ?? '';
  return header.includes('dodojo_oauth=;') && header.includes('Path=/api/dodojo/callback') && /Max-Age=0/i.test(header);
}

beforeAll(() => {
  process.env.DODOJO_TOKEN_ENC_KEY = randomBytes(32).toString('base64');
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => vi.restoreAllMocks());

describe('GET /api/dodojo/callback', () => {
  it('succès : échange du code avec le verifier du cookie, upsert, retour /profil, cookie effacé', async () => {
    const client = makeSupabase({ user: { id: 'user-1' }, responses: [{ error: null }] });
    useSupabase(client);
    vi.mocked(exchangeCode).mockResolvedValue(TOKENS);

    const res = await GET(request('code=code-1&state=state-1'));

    expect(exchangeCode).toHaveBeenCalledWith({
      clientId: 'client-1',
      redirectUri: BASE,
      code: 'code-1',
      verifier: 'verifier-1',
    });
    const [payload, options] = client._builder.upsert.mock.calls[0];
    expect(payload).toMatchObject({ user_id: 'user-1', client_id: 'client-1', status: 'connected' });
    expect(options).toEqual({ onConflict: 'user_id' });
    expect(target(res)).toBe('/profil');
    expect(clearsCookie(res)).toBe(true);
  });

  it('refus de consentement (error=access_denied) → /profil?dodojo=error, sans échange', async () => {
    const res = await GET(request('state=state-1&error=access_denied'));
    expect(exchangeCode).not.toHaveBeenCalled();
    expect(target(res)).toBe('/profil?dodojo=error');
    expect(clearsCookie(res)).toBe(true);
  });

  it('cookie absent (expiré) → erreur', async () => {
    const res = await GET(request('code=c&state=state-1', null));
    expect(exchangeCode).not.toHaveBeenCalled();
    expect(target(res)).toBe('/profil?dodojo=error');
  });

  it('state différent → erreur', async () => {
    const res = await GET(request('code=c&state=forged'));
    expect(exchangeCode).not.toHaveBeenCalled();
    expect(target(res)).toBe('/profil?dodojo=error');
  });

  it('code absent → erreur', async () => {
    const res = await GET(request('state=state-1'));
    expect(target(res)).toBe('/profil?dodojo=error');
  });

  it('échange du code en échec → erreur, aucune écriture', async () => {
    const client = makeSupabase({ user: { id: 'user-1' } });
    useSupabase(client);
    vi.mocked(exchangeCode).mockRejectedValue(new Error('token 400 invalid_grant'));
    const res = await GET(request('code=c&state=state-1'));
    expect(client._builder.upsert).not.toHaveBeenCalled();
    expect(target(res)).toBe('/profil?dodojo=error');
  });

  it('écriture en base en échec → erreur', async () => {
    useSupabase(makeSupabase({ user: { id: 'user-1' }, responses: [{ error: { message: 'rls' } }] }));
    vi.mocked(exchangeCode).mockResolvedValue(TOKENS);
    const res = await GET(request('code=c&state=state-1'));
    expect(target(res)).toBe('/profil?dodojo=error');
  });

  it('Supabase en panne (createClient rejette) → erreur, cookie effacé, sans échange', async () => {
    (createClient as unknown as Mock).mockRejectedValue(new Error('supabase down'));
    const res = await GET(request('code=c&state=state-1'));
    expect(exchangeCode).not.toHaveBeenCalled();
    expect(target(res)).toBe('/profil?dodojo=error');
    expect(clearsCookie(res)).toBe(true);
  });

  it('session Atrium perdue pendant l’aller-retour → erreur, sans échange', async () => {
    useSupabase(makeSupabase({ user: null }));
    const res = await GET(request('code=c&state=state-1'));
    expect(exchangeCode).not.toHaveBeenCalled();
    expect(target(res)).toBe('/profil?dodojo=error');
  });
});
