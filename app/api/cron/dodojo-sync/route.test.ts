import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { makeSupabase } from '@/lib/__tests__/supabase-mock';

vi.mock('@/lib/supabase/service', () => ({ createServiceClient: vi.fn() }));
vi.mock('@/lib/dodojo/sync', () => ({ syncUserFromDodojo: vi.fn() }));

import { GET } from './route';
import { createServiceClient } from '@/lib/supabase/service';
import { syncUserFromDodojo } from '@/lib/dodojo/sync';

const URL = 'https://atrium-lime.vercel.app/api/cron/dodojo-sync';
const ORIGINAL = process.env.CRON_SECRET;

function request(authorization?: string): NextRequest {
  return new NextRequest(URL, { headers: authorization ? { authorization } : {} });
}

beforeEach(() => {
  vi.clearAllMocks();
  process.env.CRON_SECRET = 'cron-secret-value';
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  if (ORIGINAL === undefined) delete process.env.CRON_SECRET;
  else process.env.CRON_SECRET = ORIGINAL;
  vi.restoreAllMocks();
});

describe('GET /api/cron/dodojo-sync', () => {
  it('sans secret valide → 401, aucune requête', async () => {
    for (const header of [undefined, 'Bearer wrong']) {
      const res = await GET(request(header));
      expect(res.status).toBe(401);
    }
    expect(createServiceClient).not.toHaveBeenCalled();
  });

  it('CRON_SECRET non configuré → 401 même avec un en-tête', async () => {
    delete process.env.CRON_SECRET;
    const res = await GET(request('Bearer '));
    expect(res.status).toBe(401);
  });

  it('synchronise chaque connexion connectée avec le client service et résume', async () => {
    const client = makeSupabase({ responses: [{ data: [{ user_id: 'u1' }, { user_id: 'u2' }, { user_id: 'u3' }], error: null }] });
    vi.mocked(createServiceClient).mockReturnValue(client as unknown as ReturnType<typeof createServiceClient>);
    vi.mocked(syncUserFromDodojo)
      .mockResolvedValueOnce({ ok: true, checked: 2, archivedCardIds: [] })
      .mockResolvedValueOnce({ ok: false, reason: 'reconnect' })
      .mockRejectedValueOnce(new Error('boom'));

    const res = await GET(request('Bearer cron-secret-value'));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ users: 3, synced: 1, checked: 2, failed: 2, skipped: 0 });
    expect(client.from).toHaveBeenCalledWith('dodojo_connections');
    expect(client._builder.eq).toHaveBeenCalledWith('status', 'connected');
    expect(vi.mocked(syncUserFromDodojo).mock.calls.map(c => c[1])).toEqual(['u1', 'u2', 'u3']);
    expect(vi.mocked(syncUserFromDodojo).mock.calls[0][0]).toBe(client);
  });

  it('budget dépassé après le premier utilisateur : les suivants sont ignorés et un warn est émis', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const client = makeSupabase({ responses: [{ data: [{ user_id: 'u1' }, { user_id: 'u2' }, { user_id: 'u3' }], error: null }] });
    vi.mocked(createServiceClient).mockReturnValue(client as unknown as ReturnType<typeof createServiceClient>);
    vi.mocked(syncUserFromDodojo).mockResolvedValue({ ok: true, checked: 1, archivedCardIds: [] });
    // 1er appel = départ ; 2e = contrôle du 1er utilisateur ; ensuite budget dépassé.
    const now = vi.spyOn(Date, 'now').mockReturnValueOnce(0).mockReturnValueOnce(0).mockReturnValue(241_000);

    const res = await GET(request('Bearer cron-secret-value'));

    now.mockRestore();
    expect(await res.json()).toEqual({ users: 3, synced: 1, checked: 1, failed: 0, skipped: 2 });
    expect(syncUserFromDodojo).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith('[cron/dodojo-sync] utilisateurs non synchronisés (budget dépassé)', 2);
  });

  it('lecture des connexions en erreur → 500', async () => {
    const client = makeSupabase({ responses: [{ data: null, error: { message: 'down' } }] });
    vi.mocked(createServiceClient).mockReturnValue(client as unknown as ReturnType<typeof createServiceClient>);
    const res = await GET(request('Bearer cron-secret-value'));
    expect(res.status).toBe(500);
  });
});
