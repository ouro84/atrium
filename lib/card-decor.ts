// lib/card-decor.ts
// Issue #188 : décor de type posé derrière la créature détourée. Module pur.
// Le décor est tiré par hash de card.id : stable entre les 3 stades et entre
// les sessions. Le hash (FNV-1a 32 bits) ne doit JAMAIS changer de valeur
// entre deux versions du code. Changer la liste d'un type change, en revanche,
// le décor de presque toutes les cartes de ce type : accepté une fois par #243
// (décision du propriétaire, 2026-11-03), à ne pas refaire sans raison.

import type { Card, CardType } from '@/types';

/**
 * Numéros de fichier servis par type (`public/decors/{type}-{n}.webp`, 720 x 1008), issue #243 : 10 décors pour
 * Foudre (catégorie Tech, la plus fournie), 8 pour les autres. Un numéro retiré de la liste n'est plus jamais
 * affiché et son fichier est supprimé ; un numéro n'est jamais réutilisé pour une autre image (cache statique
 * d'un jour sur /decors/*, #154). Fichiers produits par `scripts/gen-decors.mjs`. `lib/card-decor.test.ts`
 * vérifie que chaque fichier listé existe et qu'aucun fichier de public/decors/ n'est orphelin.
 */
export const DECOR_FILES: Readonly<Record<CardType, readonly number[]>> = {
  // 2 décors d'origine (1 à 5) gardés par type, choix du propriétaire (#243, 2026-11-03), puis les scènes propres.
  LIGHTNING: [2, 5, 6, 7, 8, 9, 10, 11, 12, 13],
  METAL: [1, 4, 6, 7, 8, 9, 10, 11],
  EARTH: [1, 5, 6, 7, 8, 9, 10, 11],
  PLANT: [1, 5, 6, 7, 8, 9, 10, 11],
  FIRE: [1, 2, 6, 7, 8, 9, 10, 11],
  WATER: [1, 4, 6, 7, 8, 9, 10, 11],
};

function fnv1a(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

/** Numéro de fichier du décor d'une carte, pris dans `DECOR_FILES[type]`. */
export function decorIndexFor(card: Pick<Card, 'id' | 'type'>): number {
  const files = DECOR_FILES[card.type];
  return files[fnv1a(card.id) % files.length];
}

export function decorUrlFor(card: Pick<Card, 'id' | 'type'>): string {
  return `/decors/${card.type.toLowerCase()}-${decorIndexFor(card)}.webp`;
}
