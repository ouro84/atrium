import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { randomBytes } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { makeSupabase, type QueryResult } from '@/lib/__tests__/supabase-mock';

vi.mock('@/lib/dodojo/oauth', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/dodojo/oauth')>()),
  refreshTokens: vi.fn(),
}));

import { refreshTokens } from '@/lib/dodojo/oauth';
import { encryptSecret } from '@/lib/crypto';
import { getDodojoStatus, getValidAccessToken, saveConnection } from './connection';

const USER = 'user-1';
const NOW = new Date('2026-10-15T10:00:00.000Z');
const refreshMock = vi.mocked(refreshTokens);

function db(responses: QueryResult[]) {
  const client = makeSupabase({ responses });
  return { client, typed: client as unknown as SupabaseClient };
}

function row(over: Partial<{ access: string; refresh: string; expiresAt: string; status: string }> = {}) {
  return {
    client_id: 'client-1',
    access_token_enc: encryptSecret(over.access ?? 'access-1'),
    refresh_token_enc: over.refresh ?? encryptSecret('refresh-1'),
    expires_at: over.expiresAt ?? '2026-10-15T10:30:00.000Z',
    status: over.status ?? 'connected',
  };
}

const NEW_TOKENS = {
  accessToken: 'access-2',
  refreshToken: 'refresh-2',
  expiresAt: new Date('2026-10-15T11:00:00.000Z'),
};

beforeAll(() => {
  process.env.DODOJO_TOKEN_ENC_KEY = randomBytes(32).toString('base64');
});

beforeEach(() => {
  refreshMock.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => vi.restoreAllMocks());

describe('getDodojoStatus', () => {
  it('aucune ligne → absent', async () => {
    const { typed, client } = db([{ data: null, error: null }]);
    await expect(getDodojoStatus(typed, USER)).resolves.toBe('absent');
    expect(client.from).toHaveBeenCalledWith('dodojo_connections');
    expect(client._builder.eq).toHaveBeenCalledWith('user_id', USER);
  });
  it.each([
    ['connected', 'connected'],
    ['reconnect', 'reconnect'],
  ])('status %s → %s', async (status, expected) => {
    const { typed } = db([{ data: { status }, error: null }]);
    await expect(getDodojoStatus(typed, USER)).resolves.toBe(expected);
  });
  it('erreur Supabase → lève', async () => {
    const { typed } = db([{ data: null, error: { message: 'boom' } }]);
    await expect(getDodojoStatus(typed, USER)).rejects.toThrow('boom');
  });
});

describe('saveConnection', () => {
  it('upsert chiffré, status connected, onConflict user_id', async () => {
    const { typed, client } = db([{ error: null }]);
    await expect(saveConnection(typed, USER, 'client-9', NEW_TOKENS)).resolves.toEqual({});
    const [payload, options] = client._builder.upsert.mock.calls[0];
    expect(options).toEqual({ onConflict: 'user_id' });
    expect(payload).toMatchObject({
      user_id: USER,
      client_id: 'client-9',
      status: 'connected',
      expires_at: '2026-10-15T11:00:00.000Z',
    });
    expect(payload.access_token_enc).toMatch(/^v1\./);
    expect(JSON.stringify(payload)).not.toContain('access-2');
    expect(JSON.stringify(payload)).not.toContain('refresh-2');
  });
  it('erreur Supabase → { error }', async () => {
    const { typed } = db([{ error: { message: 'rls' } }]);
    await expect(saveConnection(typed, USER, 'c', NEW_TOKENS)).resolves.toEqual({ error: 'Erreur base de données' });
  });
});

describe('getValidAccessToken', () => {
  it('aucune ligne → absent', async () => {
    const { typed } = db([{ data: null, error: null }]);
    await expect(getValidAccessToken(typed, USER, { now: NOW })).resolves.toEqual({ ok: false, reason: 'absent' });
  });

  it('status reconnect → reconnect, sans refresh', async () => {
    const { typed } = db([{ data: row({ status: 'reconnect' }), error: null }]);
    await expect(getValidAccessToken(typed, USER, { now: NOW })).resolves.toEqual({ ok: false, reason: 'reconnect' });
    expect(refreshMock).not.toHaveBeenCalled();
  });

  it('token valide plus de 60 s → access token déchiffré, sans refresh', async () => {
    const { typed } = db([{ data: row(), error: null }]);
    await expect(getValidAccessToken(typed, USER, { now: NOW })).resolves.toEqual({ ok: true, accessToken: 'access-1' });
    expect(refreshMock).not.toHaveBeenCalled();
  });

  it('token expirant dans moins de 60 s → refresh, update conditionnel, nouveau token', async () => {
    const current = row({ expiresAt: '2026-10-15T10:00:30.000Z' });
    refreshMock.mockResolvedValue({ kind: 'ok', tokens: NEW_TOKENS });
    const { typed, client } = db([{ data: current, error: null }, { count: 1, error: null }]);
    await expect(getValidAccessToken(typed, USER, { now: NOW })).resolves.toEqual({ ok: true, accessToken: 'access-2' });
    expect(refreshMock).toHaveBeenCalledWith('client-1', 'refresh-1', NOW);
    expect(client._builder.update.mock.calls[0][1]).toEqual({ count: 'exact' });
    expect(client._builder.update.mock.calls[0][0]).toMatchObject({ status: 'connected' });
    expect(client._builder.eq).toHaveBeenCalledWith('refresh_token_enc', current.refresh_token_enc);
  });

  it('forceRefresh rafraîchit même un token encore valide', async () => {
    refreshMock.mockResolvedValue({ kind: 'ok', tokens: NEW_TOKENS });
    const { typed } = db([{ data: row(), error: null }, { count: 1, error: null }]);
    await expect(getValidAccessToken(typed, USER, { now: NOW, forceRefresh: true })).resolves.toEqual({
      ok: true,
      accessToken: 'access-2',
    });
  });

  it('course : update à 0 ligne → relit et renvoie le token du gagnant', async () => {
    refreshMock.mockResolvedValue({ kind: 'ok', tokens: NEW_TOKENS });
    const { typed, client } = db([
      { data: row({ expiresAt: '2026-10-15T09:00:00.000Z' }), error: null },
      { count: 0, error: null },
      { data: row({ access: 'access-winner' }), error: null },
    ]);
    await expect(getValidAccessToken(typed, USER, { now: NOW })).resolves.toEqual({
      ok: true,
      accessToken: 'access-winner',
    });
    expect(client.remaining()).toBe(0);
  });

  it('course : invalid_grant mais refresh token changé → token du gagnant, pas de reconnect', async () => {
    refreshMock.mockResolvedValue({ kind: 'invalid' });
    const stale = row({ expiresAt: '2026-10-15T09:00:00.000Z' });
    const winner = row({ access: 'access-winner', refresh: encryptSecret('refresh-winner') });
    const { typed, client } = db([
      { data: stale, error: null },
      { data: winner, error: null },
      { data: winner, error: null },
    ]);
    await expect(getValidAccessToken(typed, USER, { now: NOW })).resolves.toEqual({
      ok: true,
      accessToken: 'access-winner',
    });
    expect(client._builder.update).not.toHaveBeenCalled();
  });

  it('invalid_grant, refresh token inchangé → status reconnect conditionnel', async () => {
    refreshMock.mockResolvedValue({ kind: 'invalid' });
    const stale = row({ expiresAt: '2026-10-15T09:00:00.000Z' });
    const { typed, client } = db([
      { data: stale, error: null },
      { data: stale, error: null },
      { count: 1, error: null },
    ]);
    await expect(getValidAccessToken(typed, USER, { now: NOW })).resolves.toEqual({ ok: false, reason: 'reconnect' });
    expect(client._builder.update.mock.calls[0][0]).toMatchObject({ status: 'reconnect' });
    expect(client._builder.eq).toHaveBeenCalledWith('refresh_token_enc', stale.refresh_token_enc);
  });

  it('échec passager → unavailable, état inchangé', async () => {
    refreshMock.mockResolvedValue({ kind: 'transient' });
    const { typed, client } = db([{ data: row({ expiresAt: '2026-10-15T09:00:00.000Z' }), error: null }]);
    await expect(getValidAccessToken(typed, USER, { now: NOW })).resolves.toEqual({ ok: false, reason: 'unavailable' });
    expect(client._builder.update).not.toHaveBeenCalled();
  });

  it('chiffré illisible (clé changée) → reconnect, sans lever', async () => {
    const broken = { ...row(), access_token_enc: 'v1.AAAA.BBBB.CCCC' };
    const { typed, client } = db([{ data: broken, error: null }, { count: 1, error: null }]);
    await expect(getValidAccessToken(typed, USER, { now: NOW })).resolves.toEqual({ ok: false, reason: 'reconnect' });
    expect(client._builder.update.mock.calls[0][0]).toMatchObject({ status: 'reconnect' });
  });

  it('lecture Supabase en erreur → unavailable, sans lever', async () => {
    const { typed } = db([{ data: null, error: { message: 'down' } }]);
    await expect(getValidAccessToken(typed, USER, { now: NOW })).resolves.toEqual({ ok: false, reason: 'unavailable' });
  });

  it('écriture des nouveaux tokens en erreur → token utilisable pour cet appel', async () => {
    refreshMock.mockResolvedValue({ kind: 'ok', tokens: NEW_TOKENS });
    const { typed } = db([
      { data: row({ expiresAt: '2026-10-15T09:00:00.000Z' }), error: null },
      { count: null, error: { message: 'write failed' } },
      { count: null, error: { message: 'write failed' } },
    ]);
    await expect(getValidAccessToken(typed, USER, { now: NOW })).resolves.toEqual({ ok: true, accessToken: 'access-2' });
  });

  it('écriture des tokens en erreur → un second essai, qui réussit', async () => {
    refreshMock.mockResolvedValue({ kind: 'ok', tokens: NEW_TOKENS });
    const { typed, client } = db([
      { data: row({ expiresAt: '2026-10-15T09:00:00.000Z' }), error: null },
      { count: null, error: { message: 'timeout' } },
      { count: 1, error: null },
    ]);
    await expect(getValidAccessToken(typed, USER, { now: NOW })).resolves.toEqual({ ok: true, accessToken: 'access-2' });
    expect(client._builder.update).toHaveBeenCalledTimes(2);
    expect(client.remaining()).toBe(0);
  });

  it('refus définitif mais ligne supprimée entre-temps (déconnexion) → absent, sans reconnect', async () => {
    refreshMock.mockResolvedValue({ kind: 'invalid' });
    const { typed, client } = db([
      { data: row({ expiresAt: '2026-10-15T09:00:00.000Z' }), error: null },
      { data: null, error: null },
    ]);
    await expect(getValidAccessToken(typed, USER, { now: NOW })).resolves.toEqual({ ok: false, reason: 'absent' });
    expect(client._builder.update).not.toHaveBeenCalled();
  });

  it('ne logge aucun token', async () => {
    refreshMock.mockResolvedValue({ kind: 'invalid' });
    const stale = row({ expiresAt: '2026-10-15T09:00:00.000Z' });
    const { typed } = db([{ data: stale, error: null }, { data: stale, error: null }, { count: 1, error: null }]);
    await getValidAccessToken(typed, USER, { now: NOW });
    const logged = JSON.stringify([...vi.mocked(console.error).mock.calls, ...vi.mocked(console.warn).mock.calls]);
    expect(logged).not.toContain('refresh-1');
    expect(logged).not.toContain(stale.refresh_token_enc);
  });

  describe('clé de chiffrement absente (erreur de configuration)', () => {
    let saved: string | undefined;
    beforeEach(() => {
      saved = process.env.DODOJO_TOKEN_ENC_KEY;
    });
    afterEach(() => {
      if (saved === undefined) delete process.env.DODOJO_TOKEN_ENC_KEY;
      else process.env.DODOJO_TOKEN_ENC_KEY = saved;
    });

    it('getValidAccessToken → unavailable, aucune écriture', async () => {
      const { typed, client } = db([{ data: row({ expiresAt: '2026-10-15T09:00:00.000Z' }), error: null }]);
      delete process.env.DODOJO_TOKEN_ENC_KEY; // après row(), qui chiffre avec la clé
      await expect(getValidAccessToken(typed, USER, { now: NOW })).resolves.toEqual({ ok: false, reason: 'unavailable' });
      expect(client._builder.update).not.toHaveBeenCalled();
    });

    it('clé absente : une seule ligne de log par processus', async () => {
      const errorSpy = vi.mocked(console.error);
      errorSpy.mockClear();
      await getValidAccessToken(db([]).typed, USER, { now: NOW });
      await getValidAccessToken(db([]).typed, USER, { now: NOW });
      const keyLogs = errorSpy.mock.calls.filter(c => String(c[0]).includes('DODOJO_TOKEN_ENC_KEY'));
      expect(keyLogs.length).toBeLessThanOrEqual(1);
    });

    it('saveConnection → { error }, aucun upsert', async () => {
      const { typed, client } = db([{ error: null }]);
      delete process.env.DODOJO_TOKEN_ENC_KEY;
      await expect(saveConnection(typed, USER, 'c', NEW_TOKENS)).resolves.toEqual({ error: 'Erreur base de données' });
      expect(client._builder.upsert).not.toHaveBeenCalled();
    });
  });
});
