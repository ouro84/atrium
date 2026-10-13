// lib/dormancy.ts
// RG-22 (issue #160) : une carte HAND sans activité depuis 14 jours est
// « assoupie ». Dérivé à l'affichage, jamais stocké. Le serveur passe `now`
// (app/exposition/page.tsx) : pas de Date.now() au rendu client, donc pas de
// décalage d'hydratation.
import type { Card } from '@/types';

export const DORMANT_AFTER_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;

type DormancyInput = Pick<Card, 'status' | 'last_activity_at'>;

// Date absente, illisible ou future : on n'affiche rien plutôt qu'un faux signal.
export function dormantDays(card: DormancyInput, now: number): number | null {
  if (card.status !== 'HAND' || !card.last_activity_at) return null;
  const last = Date.parse(card.last_activity_at);
  if (Number.isNaN(last)) return null;
  const days = Math.floor((now - last) / DAY_MS);
  return days >= DORMANT_AFTER_DAYS ? days : null;
}

export function isDormant(card: DormancyInput, now: number): boolean {
  return dormantDays(card, now) !== null;
}

export function dormantDaysById(
  cards: Array<Pick<Card, 'id'> & DormancyInput>,
  now: number
): Record<string, number> {
  const result: Record<string, number> = {};
  for (const card of cards) {
    const days = dormantDays(card, now);
    if (days !== null) result[card.id] = days;
  }
  return result;
}

export function dormantLabel(days: number): string {
  return `Assoupie · ${days} j`;
}
