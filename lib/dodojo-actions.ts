// lib/dodojo-actions.ts
// Server Actions de connexion Dodojo (RG-25, ADR-09). Chaque export est un
// endpoint public : les helpers vivent dans lib/dodojo/*.ts (modules ordinaires).
'use server';

import { cookies, headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { getUserOrError } from '@/lib/auth-user';
import { decryptSecret } from '@/lib/crypto';
import {
  buildAuthorizeUrl,
  createPkcePair,
  createState,
  DODOJO_CALLBACK_PATH,
  DODOJO_OAUTH_COOKIE,
  DODOJO_OAUTH_COOKIE_MAX_AGE_S,
  registerClient,
  requestOrigin,
  revokeToken,
  sealPending,
} from '@/lib/dodojo/oauth';
import { DODOJO_MESSAGES } from '@/lib/dodojo/shared';
import { syncUserFromDodojo } from '@/lib/dodojo/sync';

export async function connectDodojo(): Promise<{ error?: string; url?: string }> {
  const supabase = await createClient();
  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const origin = requestOrigin(await headers());
  if (!origin) {
    console.error('[connectDodojo] origine de la requête introuvable');
    return { error: DODOJO_MESSAGES.oauthFailed };
  }
  const redirectUri = `${origin}${DODOJO_CALLBACK_PATH}`;

  try {
    // Un enregistrement par connexion : redirect_uri suit l'origine (prod ou preview).
    const clientId = await registerClient(redirectUri);
    const { verifier, challenge } = createPkcePair();
    const state = createState();
    (await cookies()).set(DODOJO_OAUTH_COOKIE, sealPending({ state, verifier, clientId, redirectUri }), {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      // lax : le retour de Dodojo est une navigation GET cross-site.
      sameSite: 'lax',
      path: DODOJO_CALLBACK_PATH,
      maxAge: DODOJO_OAUTH_COOKIE_MAX_AGE_S,
    });
    return { url: buildAuthorizeUrl({ clientId, redirectUri, challenge, state }) };
  } catch (error) {
    console.error('[connectDodojo]', error instanceof Error ? error.message : error);
    return { error: DODOJO_MESSAGES.oauthFailed };
  }
}

export async function disconnectDodojo(): Promise<{ error?: string }> {
  const supabase = await createClient();
  const auth = await getUserOrError(supabase);
  if (auth.error) return { error: auth.error };

  const { data, error } = await supabase
    .from('dodojo_connections')
    .select('refresh_token_enc')
    .eq('user_id', auth.userId)
    .maybeSingle();
  if (error) {
    console.error('[disconnectDodojo] lecture', error.message);
    return { error: DODOJO_MESSAGES.dbError };
  }

  const row = data as { refresh_token_enc: string } | null;
  if (row) {
    // Best-effort : un échec de révocation n'empêche pas la déconnexion locale.
    try {
      await revokeToken(decryptSecret(row.refresh_token_enc));
    } catch (decryptError) {
      console.error('[disconnectDodojo] refresh token indéchiffrable', decryptError instanceof Error ? decryptError.message : decryptError);
    }
  }

  const { error: deleteError } = await supabase.from('dodojo_connections').delete().eq('user_id', auth.userId);
  if (deleteError) {
    console.error('[disconnectDodojo] suppression', deleteError.message);
    return { error: DODOJO_MESSAGES.dbError };
  }
  revalidatePath('/profil');
  return {};
}

// RG-26 : même code que le cron, sous la session (RLS normale, jamais la clé service).
export async function syncDodojoNow(): Promise<{ ok: boolean; message: string }> {
  const supabase = await createClient();
  const auth = await getUserOrError(supabase);
  if (auth.error !== undefined) return { ok: false, message: auth.error };

  let outcome: Awaited<ReturnType<typeof syncUserFromDodojo>>;
  try {
    outcome = await syncUserFromDodojo(supabase, auth.userId);
  } catch (error) {
    console.error('[syncDodojoNow]', error instanceof Error ? error.message : error);
    return { ok: false, message: DODOJO_MESSAGES.syncFailed };
  }
  if (!outcome.ok) {
    if (outcome.reason === 'reconnect' || outcome.reason === 'absent') {
      revalidatePath('/profil');
      return { ok: false, message: outcome.reason === 'reconnect' ? DODOJO_MESSAGES.reconnectNeeded : DODOJO_MESSAGES.notConnected };
    }
    return { ok: false, message: DODOJO_MESSAGES.syncFailed };
  }
  revalidatePath('/exposition');
  revalidatePath('/profil');
  return { ok: true, message: outcome.checked > 0 ? DODOJO_MESSAGES.syncChecked(outcome.checked) : DODOJO_MESSAGES.syncNothing };
}
