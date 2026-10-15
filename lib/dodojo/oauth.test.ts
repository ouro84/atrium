import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { createHash, randomBytes } from 'node:crypto';
import {
  buildAuthorizeUrl,
  createPkcePair,
  dodojoBaseUrl,
  exchangeCode,
  openPending,
  refreshTokens,
  registerClient,
  requestOrigin,
  revokeToken,
  sealPending,
  DodojoOAuthError,
} from './oauth';

const fetchMock = vi.fn();
const NOW = new Date('2026-10-15T10:00:00.000Z');

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

beforeAll(() => {
  process.env.DODOJO_TOKEN_ENC_KEY = randomBytes(32).toString('base64');
});

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  delete process.env.DODOJO_BASE_URL;
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('dodojoBaseUrl', () => {
  it('défaut https://dodojo.vercel.app', () => {
    expect(dodojoBaseUrl()).toBe('https://dodojo.vercel.app');
  });
  it('lit DODOJO_BASE_URL et retire le / final', () => {
    process.env.DODOJO_BASE_URL = 'http://localhost:4000/ ';
    expect(dodojoBaseUrl()).toBe('http://localhost:4000');
  });
});

describe('requestOrigin', () => {
  it('préfère l’en-tête Origin', () => {
    expect(requestOrigin(new Headers({ origin: 'https://atrium-git-x.vercel.app', host: 'other' }))).toBe(
      'https://atrium-git-x.vercel.app'
    );
  });
  it('Origin « null » → repli sur host, https hors localhost', () => {
    expect(requestOrigin(new Headers({ origin: 'null', host: 'atrium-lime.vercel.app' }))).toBe(
      'https://atrium-lime.vercel.app'
    );
  });
  it('localhost → http', () => {
    expect(requestOrigin(new Headers({ host: 'localhost:3000' }))).toBe('http://localhost:3000');
  });
  it('x-forwarded-* prioritaires sur host', () => {
    expect(
      requestOrigin(new Headers({ host: 'internal', 'x-forwarded-host': 'atrium-lime.vercel.app', 'x-forwarded-proto': 'https' }))
    ).toBe('https://atrium-lime.vercel.app');
  });
  it('aucun en-tête → null', () => {
    expect(requestOrigin(new Headers())).toBeNull();
  });
});

describe('PKCE', () => {
  it('challenge = base64url(sha256(verifier)), verifier ≥ 43 caractères', () => {
    const { verifier, challenge } = createPkcePair();
    expect(verifier.length).toBeGreaterThanOrEqual(43);
    expect(challenge).toBe(createHash('sha256').update(verifier).digest('base64url'));
  });
});

describe('registerClient', () => {
  it('POST JSON /oauth/register, renvoie client_id', async () => {
    fetchMock.mockResolvedValue(json(201, { client_id: 'c-1', token_endpoint_auth_method: 'none' }));
    await expect(registerClient('https://a.test/api/dodojo/callback')).resolves.toBe('c-1');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://dodojo.vercel.app/oauth/register');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({
      client_name: 'Atrium',
      redirect_uris: ['https://a.test/api/dodojo/callback'],
    });
  });
  it('400 → DodojoOAuthError', async () => {
    fetchMock.mockResolvedValue(json(400, { error: 'invalid_client_metadata' }));
    await expect(registerClient('x')).rejects.toBeInstanceOf(DodojoOAuthError);
  });
});

describe('buildAuthorizeUrl', () => {
  it('porte tous les paramètres PKCE et les 2 scopes', () => {
    const url = new URL(
      buildAuthorizeUrl({ clientId: 'c-1', redirectUri: 'https://a.test/cb', challenge: 'ch', state: 'st' })
    );
    expect(url.origin + url.pathname).toBe('https://dodojo.vercel.app/oauth/authorize');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      response_type: 'code',
      client_id: 'c-1',
      redirect_uri: 'https://a.test/cb',
      scope: 'tasks:read tasks:write',
      state: 'st',
      code_challenge: 'ch',
      code_challenge_method: 'S256',
    });
  });
});

describe('exchangeCode', () => {
  it('POST form-urlencoded, renvoie un TokenSet avec expiresAt = now + expires_in', async () => {
    fetchMock.mockResolvedValue(
      json(200, { access_token: 'at', refresh_token: 'rt', token_type: 'Bearer', expires_in: 3600, scope: 'tasks:read tasks:write' })
    );
    const tokens = await exchangeCode({ clientId: 'c-1', redirectUri: 'https://a.test/cb', code: 'code', verifier: 'ver' }, NOW);
    expect(tokens).toEqual({ accessToken: 'at', refreshToken: 'rt', expiresAt: new Date('2026-10-15T11:00:00.000Z') });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://dodojo.vercel.app/oauth/token');
    expect(init.headers['Content-Type']).toBe('application/x-www-form-urlencoded');
    expect(Object.fromEntries(new URLSearchParams(init.body))).toEqual({
      grant_type: 'authorization_code',
      code: 'code',
      code_verifier: 'ver',
      redirect_uri: 'https://a.test/cb',
      client_id: 'c-1',
    });
  });
  it('invalid_grant → DodojoOAuthError', async () => {
    fetchMock.mockResolvedValue(json(400, { error: 'invalid_grant' }));
    await expect(
      exchangeCode({ clientId: 'c', redirectUri: 'r', code: 'x', verifier: 'v' }, NOW)
    ).rejects.toBeInstanceOf(DodojoOAuthError);
  });
  it('200 sans refresh_token → DodojoOAuthError', async () => {
    fetchMock.mockResolvedValue(json(200, { access_token: 'at', expires_in: 3600 }));
    await expect(
      exchangeCode({ clientId: 'c', redirectUri: 'r', code: 'x', verifier: 'v' }, NOW)
    ).rejects.toBeInstanceOf(DodojoOAuthError);
  });
});

describe('refreshTokens', () => {
  it('200 → ok', async () => {
    fetchMock.mockResolvedValue(json(200, { access_token: 'at2', refresh_token: 'rt2', expires_in: 3600 }));
    await expect(refreshTokens('c-1', 'rt', NOW)).resolves.toEqual({
      kind: 'ok',
      tokens: { accessToken: 'at2', refreshToken: 'rt2', expiresAt: new Date('2026-10-15T11:00:00.000Z') },
    });
    expect(Object.fromEntries(new URLSearchParams(fetchMock.mock.calls[0][1].body))).toEqual({
      grant_type: 'refresh_token',
      refresh_token: 'rt',
      client_id: 'c-1',
    });
  });
  it.each([
    [400, 'invalid_grant'],
    [400, 'invalid_request'],
  ])('%i %s → invalid (refus définitif)', async (status, error) => {
    fetchMock.mockResolvedValue(json(status, { error }));
    await expect(refreshTokens('c', 'rt', NOW)).resolves.toEqual({ kind: 'invalid' });
  });
  it.each([
    [429, 'rate_limited'],
    [500, 'server_error'],
    [400, 'unsupported_grant_type'],
  ])('%i %s → transient', async (status, error) => {
    fetchMock.mockResolvedValue(json(status, { error }));
    await expect(refreshTokens('c', 'rt', NOW)).resolves.toEqual({ kind: 'transient' });
  });
  it('réseau en échec → transient, sans lever', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));
    await expect(refreshTokens('c', 'rt', NOW)).resolves.toEqual({ kind: 'transient' });
  });
  it('corps non JSON en 502 → transient', async () => {
    fetchMock.mockResolvedValue(new Response('<html>Bad gateway</html>', { status: 502 }));
    await expect(refreshTokens('c', 'rt', NOW)).resolves.toEqual({ kind: 'transient' });
  });
  it('ne logge jamais le refresh token', async () => {
    fetchMock.mockResolvedValue(json(500, { error: 'server_error' }));
    await refreshTokens('c', 'secret-refresh-token', NOW);
    const logged = JSON.stringify([...vi.mocked(console.error).mock.calls, ...vi.mocked(console.warn).mock.calls]);
    expect(logged).not.toContain('secret-refresh-token');
  });
});

describe('revokeToken', () => {
  it('POST /oauth/revoke avec token, true sur 200', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 200 }));
    await expect(revokeToken('rt')).resolves.toBe(true);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://dodojo.vercel.app/oauth/revoke');
    expect(Object.fromEntries(new URLSearchParams(init.body))).toEqual({ token: 'rt' });
  });
  it('réseau en échec → false, sans lever', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));
    await expect(revokeToken('rt')).resolves.toBe(false);
  });
});

describe('sealPending / openPending', () => {
  const pending = { state: 's', verifier: 'v', clientId: 'c', redirectUri: 'https://a.test/cb' };
  it('aller-retour', () => {
    expect(openPending(sealPending(pending))).toEqual(pending);
  });
  it('le cookie ne contient pas le verifier en clair', () => {
    expect(sealPending({ ...pending, verifier: 'visible-verifier' })).not.toContain('visible-verifier');
  });
  it('absent, altéré ou incomplet → null', () => {
    expect(openPending(undefined)).toBeNull();
    expect(openPending('garbage')).toBeNull();
    const [v, iv, ct, tag] = sealPending(pending).split('.');
    expect(openPending([v, iv, ct.slice(1), tag].join('.'))).toBeNull();
  });
});
