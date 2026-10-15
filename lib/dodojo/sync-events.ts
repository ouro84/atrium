// lib/dodojo/sync-events.ts
// Événements de synchro Dodojo récents pour le toast de retour (RG-26), lus
// sous la session (RLS) par app/exposition/page.tsx. Cartes archivées comprises.
// Accessoire : une erreur est loggée et donne une liste vide.

import type { SupabaseClient } from '@supabase/supabase-js';
import { projectLabel } from '@/lib/next-quests';
import type { SyncEvent } from '@/lib/dodojo/return';

type CardRef = { id: string; status: string; origin_title: string | null; name_base: string };

function toEvent(syncedAt: string, card: CardRef): SyncEvent {
  return { syncedAt, cardId: card.id, cardLabel: projectLabel(card), archived: card.status === 'ARCHIVED' };
}

export async function getRecentSyncEvents(db: SupabaseClient, sinceIso: string): Promise<SyncEvent[]> {
  const [quests, steps] = await Promise.all([
    db
      .from('quests')
      .select('synced_from_dodojo_at, cards!inner(id, status, origin_title, name_base)')
      .gte('synced_from_dodojo_at', sinceIso),
    db
      .from('quest_steps')
      .select('synced_from_dodojo_at, quests!inner(cards!inner(id, status, origin_title, name_base))')
      .gte('synced_from_dodojo_at', sinceIso),
  ]);
  if (quests.error || steps.error) {
    console.error('[dodojo/sync-events]', quests.error?.message ?? steps.error?.message);
    return [];
  }
  return [
    ...((quests.data ?? []) as unknown as { synced_from_dodojo_at: string; cards: CardRef }[]).map(row =>
      toEvent(row.synced_from_dodojo_at, row.cards)
    ),
    ...((steps.data ?? []) as unknown as { synced_from_dodojo_at: string; quests: { cards: CardRef } }[]).map(row =>
      toEvent(row.synced_from_dodojo_at, row.quests.cards)
    ),
  ];
}
