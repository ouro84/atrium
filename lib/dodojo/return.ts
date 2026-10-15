// lib/dodojo/return.ts
// Retour sur l'Exposition après une synchro Dodojo (RG-26) : toast « depuis ta
// dernière visite » et célébration de stade rejouée. Pur, importable côté client.

import { isStageRise } from '@/lib/quest-edit';
import { DODOJO_MESSAGES } from '@/lib/dodojo/shared';
import type { CardStage } from '@/types';

export const LAST_VISIT_KEY = 'atrium:exposition:lastVisit';
export const SEEN_STAGES_KEY = 'atrium:exposition:seenStages';
const STAGES: ReadonlySet<string> = new Set(['base', 'nv1', 'nv2']);

export type SyncEvent = { syncedAt: string; cardId: string; cardLabel: string; archived: boolean };

// Première visite (lastVisit absent ou illisible) : aucun toast.
export function syncReturnMessage(events: SyncEvent[], lastVisit: string | null): string | null {
  const since = lastVisit ? Date.parse(lastVisit) : Number.NaN;
  if (Number.isNaN(since)) return null;
  const fresh = events.filter(event => Date.parse(event.syncedAt) > since);
  if (fresh.length === 0) return null;
  const archived = [...new Map(fresh.filter(e => e.archived).map(e => [e.cardId, e.cardLabel])).values()];
  const parts = [DODOJO_MESSAGES.returnToast(fresh.length)];
  if (archived.length === 1) parts.push(DODOJO_MESSAGES.archivedOne(archived[0]));
  if (archived.length > 1) parts.push(DODOJO_MESSAGES.archivedMany(archived.length));
  return parts.join(' ');
}

export function parseSeenStages(raw: string | null): Record<string, CardStage> {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return Object.fromEntries(
      Object.entries(parsed as Record<string, unknown>).filter(
        (entry): entry is [string, CardStage] => typeof entry[1] === 'string' && STAGES.has(entry[1])
      )
    );
  } catch (error) {
    console.warn('[dodojo/return] stades mémorisés illisibles', error instanceof Error ? error.message : error);
    return {};
  }
}

// Cartes dont le stade a monté depuis la dernière visite (jamais à la baisse,
// jamais pour une carte inconnue de la mémoire).
export function stageRises(seen: Record<string, CardStage>, current: Record<string, CardStage>): string[] {
  return Object.entries(current)
    .filter(([cardId, stage]) => seen[cardId] !== undefined && isStageRise(seen[cardId], stage))
    .map(([cardId]) => cardId);
}
