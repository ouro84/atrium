// app/api/dodojo/callback/route.ts
// Retour OAuth de Dodojo (RG-25, ADR-09) : vérifie state et cookie PKCE,
// échange le code, enregistre la connexion chiffrée, puis renvoie sur /profil.
// Tout échec (refus, cookie expiré, state forgé, Dodojo en erreur) → /profil?dodojo=error.

import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { saveConnection } from '@/lib/dodojo/connection';
import { DODOJO_CALLBACK_PATH, DODOJO_OAUTH_COOKIE, exchangeCode, openPending } from '@/lib/dodojo/oauth';

export const dynamic = 'force-dynamic';

function backToProfile(request: NextRequest, failed: boolean): NextResponse {
  const res = NextResponse.redirect(new URL(failed ? '/profil?dodojo=error' : '/profil', request.url));
  res.cookies.set(DODOJO_OAUTH_COOKIE, '', { path: DODOJO_CALLBACK_PATH, maxAge: 0 });
  return res;
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const code = params.get('code');
  const state = params.get('state');
  const pending = openPending(request.cookies.get(DODOJO_OAUTH_COOKIE)?.value);

  if (params.get('error') || !pending || !code || !state || state !== pending.state) {
    console.warn('[dodojo/callback] retour refusé ou invalide', {
      error: params.get('error'),
      hasPending: pending !== null,
      hasCode: code !== null,
      stateMatches: pending !== null && state === pending.state,
    });
    return backToProfile(request, true);
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      console.warn('[dodojo/callback] session Atrium absente');
      return backToProfile(request, true);
    }

    const tokens = await exchangeCode({
      clientId: pending.clientId,
      redirectUri: pending.redirectUri,
      code,
      verifier: pending.verifier,
    });
    const saved = await saveConnection(supabase, user.id, pending.clientId, tokens);
    if (saved.error) return backToProfile(request, true);
  } catch (error) {
    console.error('[dodojo/callback] échange du code', error instanceof Error ? error.message : error);
    return backToProfile(request, true);
  }
  return backToProfile(request, false);
}
