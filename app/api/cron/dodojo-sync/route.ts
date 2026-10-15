// app/api/cron/dodojo-sync/route.ts
// Synchro retour Dodojo nocturne (RG-26, ADR-09) : cron Vercel `0 21 * * *`
// (vercel.json). Exemptée de la garde de session (PUBLIC_PATHS), protégée par
// CRON_SECRET (comparaison en temps constant). SEULE route autorisée à utiliser
// la clé service (test d'architecture lib/__tests__/service-key-usage.test.ts).

import { NextResponse, type NextRequest } from 'next/server';
import { isAuthorizedCron } from '@/lib/cron-auth';
import { createServiceClient } from '@/lib/supabase/service';
import { syncUserFromDodojo } from '@/lib/dodojo/sync';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;
// Marge sous maxDuration : on ne lance plus de nouvel utilisateur au-delà.
const BUDGET_MS = 240_000;

export async function GET(request: NextRequest) {
  if (!isAuthorizedCron(request.headers.get('authorization'), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const db = createServiceClient();
  const { data, error } = await db.from('dodojo_connections').select('user_id').eq('status', 'connected');
  if (error) {
    console.error('[cron/dodojo-sync] lecture des connexions', error.message);
    return NextResponse.json({ error: 'connections' }, { status: 500 });
  }

  const userIds = ((data ?? []) as { user_id: string }[]).map(row => row.user_id);
  const started = Date.now();
  const summary = { users: userIds.length, synced: 0, checked: 0, failed: 0, skipped: 0 };

  for (const userId of userIds) {
    if (Date.now() - started > BUDGET_MS) {
      summary.skipped += 1;
      continue;
    }
    try {
      const outcome = await syncUserFromDodojo(db, userId);
      if (outcome.ok) {
        summary.synced += 1;
        summary.checked += outcome.checked;
      } else {
        summary.failed += 1;
        console.error('[cron/dodojo-sync] synchro refusée', outcome.reason);
      }
    } catch (syncError) {
      summary.failed += 1;
      console.error('[cron/dodojo-sync] synchro en erreur', syncError instanceof Error ? syncError.message : syncError);
    }
  }

  if (summary.skipped > 0) {
    console.warn('[cron/dodojo-sync] utilisateurs non synchronisés (budget dépassé)', summary.skipped);
  }

  return NextResponse.json(summary);
}
