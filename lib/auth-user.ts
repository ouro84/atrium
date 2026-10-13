// lib/auth-user.ts
// Helper de session des Server Actions. Volontairement HORS d'un module
// 'use server' : toute fonction exportée d'un tel module devient une Server
// Action appelable depuis le navigateur (refactor #156).

import type { createClient } from '@/lib/supabase/server';

export async function getUserOrError(
  supabase: Awaited<ReturnType<typeof createClient>>
): Promise<{ error: string; userId?: undefined } | { error?: undefined; userId: string }> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Non authentifié' };
  return { userId: user.id };
}
