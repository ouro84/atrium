// lib/dodojo/connection.ts
// Connexion Dodojo stockée (RG-25, ADR-09) : état visible par l'UI et access
// token toujours valide pour l'envoi (PR b) et la synchro (PR c).
// `db` est le client de session (RLS) ou, dans le seul cron, le client
// service : chaque requête filtre donc explicitement sur user_id.
// Module ORDINAIRE, serveur uniquement : jamais 'use server'.

import type { SupabaseClient } from '@supabase/supabase-js';
import { decryptSecret, encryptSecret, loadEncryptionKey } from '@/lib/crypto';
import { refreshTokens, type TokenSet } from '@/lib/dodojo/oauth';
import { DODOJO_MESSAGES, type DodojoStatus } from '@/lib/dodojo/shared';

export type DodojoDb = SupabaseClient;

export type AccessTokenResult =
  | { ok: true; accessToken: string }
  | { ok: false; reason: 'absent' | 'reconnect' | 'unavailable' };

const TABLE = 'dodojo_connections';
const EXPIRY_MARGIN_MS = 60_000;
const MAX_ROUNDS = 2;

type ConnectionRow = {
  client_id: string;
  access_token_enc: string;
  refresh_token_enc: string;
  expires_at: string;
  status: string;
};

export async function getDodojoStatus(db: DodojoDb, userId: string): Promise<DodojoStatus> {
  const { data, error } = await db.from(TABLE).select('status').eq('user_id', userId).maybeSingle();
  if (error) throw new Error(error.message);
  const row = data as { status: string } | null;
  if (!row) return 'absent';
  return row.status === 'connected' ? 'connected' : 'reconnect';
}

// Clé absente ou invalide = erreur de configuration, jamais une donnée corrompue :
// l'appelant ne doit pas toucher à la ligne. Message fixe, sans secret.
function tryLoadKey(): Buffer | null {
  try {
    return loadEncryptionKey();
  } catch {
    console.error('[dodojo] DODOJO_TOKEN_ENC_KEY absente ou invalide');
    return null;
  }
}

function encryptTokenSet(tokens: TokenSet, key: Buffer) {
  return {
    access_token_enc: encryptSecret(tokens.accessToken, key),
    refresh_token_enc: encryptSecret(tokens.refreshToken, key),
    expires_at: tokens.expiresAt.toISOString(),
  };
}

export async function saveConnection(
  db: DodojoDb,
  userId: string,
  clientId: string,
  tokens: TokenSet
): Promise<{ error?: string }> {
  const key = tryLoadKey();
  if (!key) return { error: DODOJO_MESSAGES.dbError };
  const { error } = await db.from(TABLE).upsert(
    {
      user_id: userId,
      client_id: clientId,
      ...encryptTokenSet(tokens, key),
      status: 'connected',
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  );
  if (error) {
    console.error('[dodojo] enregistrement de la connexion', error.message);
    return { error: DODOJO_MESSAGES.dbError };
  }
  return {};
}

async function loadRow(db: DodojoDb, userId: string): Promise<{ row: ConnectionRow | null } | { failed: true }> {
  const { data, error } = await db
    .from(TABLE)
    .select('client_id, access_token_enc, refresh_token_enc, expires_at, status')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) {
    console.error('[dodojo] lecture de la connexion', error.message);
    return { failed: true };
  }
  return { row: data as ConnectionRow | null };
}

// Conditionnel sur le refresh token lu : ne marque jamais « à reconnecter »
// une connexion qu'un autre processus vient de rafraîchir.
async function markReconnect(db: DodojoDb, userId: string, refreshEnc: string): Promise<void> {
  const { error } = await db
    .from(TABLE)
    .update({ status: 'reconnect', updated_at: new Date().toISOString() })
    .eq('user_id', userId)
    .eq('refresh_token_enc', refreshEnc);
  if (error) console.error('[dodojo] passage à « à reconnecter »', error.message);
}

export async function getValidAccessToken(
  db: DodojoDb,
  userId: string,
  opts: { forceRefresh?: boolean; now?: Date } = {}
): Promise<AccessTokenResult> {
  const key = tryLoadKey();
  if (!key) return { ok: false, reason: 'unavailable' };
  const now = opts.now ?? new Date();
  let force = opts.forceRefresh ?? false;

  for (let round = 0; round < MAX_ROUNDS; round++) {
    const loaded = await loadRow(db, userId);
    if ('failed' in loaded) return { ok: false, reason: 'unavailable' };
    const row = loaded.row;
    if (!row) return { ok: false, reason: 'absent' };
    if (row.status !== 'connected') return { ok: false, reason: 'reconnect' };

    let refreshToken: string;
    try {
      if (!force && new Date(row.expires_at).getTime() - EXPIRY_MARGIN_MS > now.getTime()) {
        return { ok: true, accessToken: decryptSecret(row.access_token_enc, key) };
      }
      refreshToken = decryptSecret(row.refresh_token_enc, key);
    } catch (error) {
      // Clé DODOJO_TOKEN_ENC_KEY changée ou chiffré corrompu : irrécupérable.
      console.error('[dodojo] tokens indéchiffrables', error instanceof Error ? error.message : error);
      await markReconnect(db, userId, row.refresh_token_enc);
      return { ok: false, reason: 'reconnect' };
    }

    const outcome = await refreshTokens(row.client_id, refreshToken, now);
    if (outcome.kind === 'transient') return { ok: false, reason: 'unavailable' };

    if (outcome.kind === 'ok') {
      const { count, error } = await db
        .from(TABLE)
        .update(
          // status 'connected' : un refresh concurrent en `invalid` a pu écrire 'reconnect' entre-temps.
          { ...encryptTokenSet(outcome.tokens, key), status: 'connected', updated_at: now.toISOString() },
          { count: 'exact' }
        )
        .eq('user_id', userId)
        .eq('refresh_token_enc', row.refresh_token_enc);
      if (error) {
        // Le token est valide pour cet appel ; l'ancien refresh token stocké
        // est révoqué côté Dodojo : le prochain refresh passera à « reconnect ».
        console.error('[dodojo] écriture des tokens rafraîchis', error.message);
        return { ok: true, accessToken: outcome.tokens.accessToken };
      }
      if (count === 0) {
        // Un autre processus a rafraîchi entre-temps : on reprend ses tokens.
        force = false;
        continue;
      }
      return { ok: true, accessToken: outcome.tokens.accessToken };
    }

    // invalid : refus définitif, sauf si un refresh concurrent a déjà tourné.
    const latest = await loadRow(db, userId);
    if ('failed' in latest) return { ok: false, reason: 'unavailable' };
    if (latest.row && latest.row.refresh_token_enc !== row.refresh_token_enc) {
      force = false;
      continue;
    }
    await markReconnect(db, userId, row.refresh_token_enc);
    return { ok: false, reason: 'reconnect' };
  }

  console.error('[dodojo] refresh : trop de tours concurrents');
  return { ok: false, reason: 'unavailable' };
}
