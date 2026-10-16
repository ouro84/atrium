// lib/card-decor.ts
// Issue #188 : décor de type posé derrière la créature détourée. Module pur.
// Le décor est tiré par hash de card.id : stable entre les 3 stades et entre
// les sessions. Le hash (FNV-1a 32 bits) ne doit JAMAIS changer de valeur
// entre deux versions du code : une carte changerait de décor.

import type { Card } from '@/types';

export const DECORS_PER_TYPE = 5;

function fnv1a(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

export function decorIndexFor(cardId: string): 1 | 2 | 3 | 4 | 5 {
  return ((fnv1a(cardId) % DECORS_PER_TYPE) + 1) as 1 | 2 | 3 | 4 | 5;
}

export function decorUrlFor(card: Pick<Card, 'id' | 'type'>): string {
  return `/decors/${card.type.toLowerCase()}-${decorIndexFor(card.id)}.webp`;
}
