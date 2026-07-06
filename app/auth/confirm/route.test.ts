// app/auth/confirm/route.test.ts
// Route de confirmation OTP (reset password) : verifyOtp + redirections,
// dont la protection anti open-redirect sur le paramètre `next` (N-40).

import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';
import { NextRequest } from 'next/server';
import { makeSupabase, type MockSupabase } from '@/lib/__tests__/supabase-mock';

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }));

import { GET } from './route';
import { createClient } from '@/lib/supabase/server';

const BASE = 'http://localhost:3000/auth/confirm';

function useSupabase(client: MockSupabase) {
  (createClient as unknown as Mock).mockResolvedValue(client);
}

function location(res: Response): string {
  return new URL(res.headers.get('location') ?? '').pathname;
}

beforeEach(() => vi.clearAllMocks());

describe('GET /auth/confirm', () => {
  it('I-50 : token_hash + type valides → verifyOtp OK → redirect vers next', async () => {
    const client = makeSupabase({ verifyOtpError: null });
    useSupabase(client);

    const res = await GET(
      new NextRequest(`${BASE}?token_hash=abc&type=recovery&next=/reset-password`)
    );

    expect(client.auth.verifyOtp).toHaveBeenCalledWith({ type: 'recovery', token_hash: 'abc' });
    expect(location(res)).toBe('/reset-password');
  });

  it('I-50b : next absent → défaut /exposition', async () => {
    useSupabase(makeSupabase({ verifyOtpError: null }));
    const res = await GET(new NextRequest(`${BASE}?token_hash=abc&type=recovery`));
    expect(location(res)).toBe('/exposition');
  });

  it('I-51 : token invalide/expiré → redirect /login', async () => {
    const client = makeSupabase({ verifyOtpError: { message: 'expired' } });
    useSupabase(client);

    const res = await GET(
      new NextRequest(`${BASE}?token_hash=bad&type=recovery&next=/reset-password`)
    );

    expect(location(res)).toBe('/login');
  });

  it('I-52 : token_hash ou type manquant → /login, verifyOtp PAS appelé', async () => {
    const client = makeSupabase({});
    useSupabase(client);

    const res = await GET(new NextRequest(`${BASE}?type=recovery`));

    expect(location(res)).toBe('/login');
    expect(client.auth.verifyOtp).not.toHaveBeenCalled();
  });

  it('N-40a : next protocol-relative `//evil.com` → ignoré, fallback /exposition', async () => {
    useSupabase(makeSupabase({ verifyOtpError: null }));
    const res = await GET(
      new NextRequest(`${BASE}?token_hash=abc&type=recovery&next=${encodeURIComponent('//evil.com')}`)
    );
    const loc = new URL(res.headers.get('location') ?? '');
    expect(loc.host).toBe('localhost:3000');
    expect(loc.pathname).toBe('/exposition');
  });

  it('N-40b : next URL absolue → ignoré, fallback /exposition', async () => {
    useSupabase(makeSupabase({ verifyOtpError: null }));
    const res = await GET(
      new NextRequest(
        `${BASE}?token_hash=abc&type=recovery&next=${encodeURIComponent('http://evil.com/x')}`
      )
    );
    const loc = new URL(res.headers.get('location') ?? '');
    expect(loc.host).toBe('localhost:3000');
    expect(loc.pathname).toBe('/exposition');
  });
});
