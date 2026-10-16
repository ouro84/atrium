// lib/theme-actions.ts
'use server';

import { cookies } from 'next/headers';
import { THEME_COOKIE, THEME_COOKIE_MAX_AGE, isTheme } from '@/lib/theme';

/**
 * Mémorise le réglage Auto / Jour / Nuit dans un cookie, par appareil (pas de
 * synchro Supabase). Indépendant de la session : le thème s'applique aussi sur
 * /login. Liste blanche stricte : toute autre valeur est refusée.
 */
export async function setTheme(value: string): Promise<{ error?: string }> {
  if (!isTheme(value)) return { error: 'Thème inconnu' };

  const cookieStore = await cookies();
  cookieStore.set(THEME_COOKIE, value, {
    maxAge: THEME_COOKIE_MAX_AGE,
    path: '/',
    sameSite: 'lax',
  });
  return {};
}
