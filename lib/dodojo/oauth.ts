// lib/dodojo/oauth.ts
// Client OAuth 2.1 de Dodojo (RG-25, ADR-09) : enregistrement dynamique
// (RFC 7591), PKCE S256, échange du code, refresh, révocation. Contrat lu
// dans ../TODOGaming (app/oauth/*) le 2026-10-15 : client public (aucun
// secret), refresh token à rotation (l'ancien renvoie invalid_grant).
// Module ORDINAIRE, serveur uniquement (node:crypto) : jamais 'use server',
// jamais importé par un Client Component (textes et types : ./shared).
// Ne jamais logger un token, un verifier ni un chiffré.

import { createHash, randomBytes } from 'node:crypto';
import { decryptSecret, encryptSecret } from '@/lib/crypto';

export const DODOJO_DEFAULT_URL = 'https://dodojo.vercel.app';
export const DODOJO_SCOPES = 'tasks:read tasks:write';
export const DODOJO_CALLBACK_PATH = '/api/dodojo/callback';
export const DODOJO_OAUTH_COOKIE = 'dodojo_oauth';
export const DODOJO_OAUTH_COOKIE_MAX_AGE_S = 600;
const HTTP_TIMEOUT_MS = 10_000;

export class DodojoOAuthError extends Error {}

export function dodojoBaseUrl(): string {
  const raw = process.env.DODOJO_BASE_URL?.trim();
  return (raw || DODOJO_DEFAULT_URL).replace(/\/+$/, '');
}

// Origine publique de la requête : sert à construire redirect_uri, qui doit
// marcher en prod comme sur chaque preview sans configuration.
export function requestOrigin(h: Pick<Headers, 'get'>): string | null {
  const origin = h.get('origin');
  if (origin && /^https?:\/\/[^/]+$/.test(origin)) return origin;
  const host = h.get('x-forwarded-host') ?? h.get('host');
  if (!host) return null;
  const isLocal = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
  const proto = h.get('x-forwarded-proto') ?? (isLocal ? 'http' : 'https');
  return `${proto}://${host}`;
}

export function createPkcePair(): { verifier: string; challenge: string } {
  const verifier = randomBytes(32).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  return { verifier, challenge };
}

export function createState(): string {
  return randomBytes(16).toString('base64url');
}

async function readJson(res: Response): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await res.json();
    return body !== null && typeof body === 'object' ? (body as Record<string, unknown>) : null;
  } catch (error) {
    console.warn('[dodojo] réponse non JSON', res.status, error instanceof Error ? error.message : error);
    return null;
  }
}

function errorCode(body: Record<string, unknown> | null): string {
  return typeof body?.error === 'string' ? body.error : '';
}

export async function registerClient(redirectUri: string): Promise<string> {
  const res = await fetch(`${dodojoBaseUrl()}/oauth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_name: 'Atrium', redirect_uris: [redirectUri] }),
    signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
  });
  const body = await readJson(res);
  if (res.status !== 201 || typeof body?.client_id !== 'string' || body.client_id === '') {
    throw new DodojoOAuthError(`register ${res.status} ${errorCode(body)}`);
  }
  return body.client_id;
}

export function buildAuthorizeUrl(p: {
  clientId: string;
  redirectUri: string;
  challenge: string;
  state: string;
}): string {
  const url = new URL(`${dodojoBaseUrl()}/oauth/authorize`);
  url.search = new URLSearchParams({
    response_type: 'code',
    client_id: p.clientId,
    redirect_uri: p.redirectUri,
    scope: DODOJO_SCOPES,
    state: p.state,
    code_challenge: p.challenge,
    code_challenge_method: 'S256',
  }).toString();
  return url.toString();
}

export type TokenSet = { accessToken: string; refreshToken: string; expiresAt: Date };

function parseTokenSet(body: Record<string, unknown> | null, now: Date): TokenSet | null {
  const accessToken = body?.access_token;
  const refreshToken = body?.refresh_token;
  const expiresIn = body?.expires_in;
  if (typeof accessToken !== 'string' || accessToken === '') return null;
  if (typeof refreshToken !== 'string' || refreshToken === '') return null;
  if (typeof expiresIn !== 'number' || !(expiresIn > 0)) return null;
  return { accessToken, refreshToken, expiresAt: new Date(now.getTime() + expiresIn * 1000) };
}

async function postToken(params: Record<string, string>): Promise<{ status: number; body: Record<string, unknown> | null }> {
  const res = await fetch(`${dodojoBaseUrl()}/oauth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params).toString(),
    signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
  });
  return { status: res.status, body: await readJson(res) };
}

export async function exchangeCode(
  p: { clientId: string; redirectUri: string; code: string; verifier: string },
  now: Date = new Date()
): Promise<TokenSet> {
  const { status, body } = await postToken({
    grant_type: 'authorization_code',
    code: p.code,
    code_verifier: p.verifier,
    redirect_uri: p.redirectUri,
    client_id: p.clientId,
  });
  const tokens = status === 200 ? parseTokenSet(body, now) : null;
  if (!tokens) throw new DodojoOAuthError(`token ${status} ${errorCode(body)}`);
  return tokens;
}

export type RefreshOutcome = { kind: 'ok'; tokens: TokenSet } | { kind: 'invalid' } | { kind: 'transient' };

// Seul un refus définitif (400 invalid_grant / invalid_request) compte comme
// « à reconnecter » ; 429, 5xx, réseau et réponse illisible sont passagers.
export async function refreshTokens(clientId: string, refreshToken: string, now: Date = new Date()): Promise<RefreshOutcome> {
  let result: { status: number; body: Record<string, unknown> | null };
  try {
    result = await postToken({ grant_type: 'refresh_token', refresh_token: refreshToken, client_id: clientId });
  } catch (error) {
    console.error('[dodojo] refresh impossible (réseau)', error instanceof Error ? error.message : error);
    return { kind: 'transient' };
  }
  if (result.status === 200) {
    const tokens = parseTokenSet(result.body, now);
    if (tokens) return { kind: 'ok', tokens };
    console.error('[dodojo] refresh : réponse 200 incomplète');
    return { kind: 'transient' };
  }
  const code = errorCode(result.body);
  if (result.status === 400 && (code === 'invalid_grant' || code === 'invalid_request')) return { kind: 'invalid' };
  console.error('[dodojo] refresh refusé', result.status, code);
  return { kind: 'transient' };
}

export async function revokeToken(token: string): Promise<boolean> {
  try {
    const res = await fetch(`${dodojoBaseUrl()}/oauth/revoke`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token }).toString(),
      signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
    });
    if (!res.ok) console.warn('[dodojo] révocation refusée', res.status);
    return res.ok;
  } catch (error) {
    console.error('[dodojo] révocation impossible (réseau)', error instanceof Error ? error.message : error);
    return false;
  }
}

// État du flux en cours, dans un cookie httpOnly chiffré (verifier PKCE,
// state, client_id, redirect_uri exacte à rejouer à l'échange du code).
export type OAuthPending = { state: string; verifier: string; clientId: string; redirectUri: string };

export function sealPending(p: OAuthPending): string {
  return encryptSecret(JSON.stringify(p));
}

export function openPending(value: string | undefined): OAuthPending | null {
  if (!value) return null;
  try {
    const parsed: unknown = JSON.parse(decryptSecret(value));
    if (parsed === null || typeof parsed !== 'object') return null;
    const { state, verifier, clientId, redirectUri } = parsed as Record<string, unknown>;
    if ([state, verifier, clientId, redirectUri].some(v => typeof v !== 'string' || v === '')) return null;
    return { state, verifier, clientId, redirectUri } as OAuthPending;
  } catch (error) {
    console.warn('[dodojo] cookie OAuth illisible', error instanceof Error ? error.message : error);
    return null;
  }
}
