// lib/supabase/service.ts
// Client Supabase SERVICE (SUPABASE_SECRET_KEY, contourne RLS). ADR-09 : seul
// app/api/cron/dodojo-sync/route.ts a le droit de l'importer — vérifié par
// lib/__tests__/service-key-usage.test.ts. Toute requête faite avec ce client
// filtre explicitement l'utilisateur.

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export function createServiceClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error('NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SECRET_KEY manquants');
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}
