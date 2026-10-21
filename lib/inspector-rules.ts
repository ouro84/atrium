// lib/inspector-rules.ts
// Issue #192 : les actions de la fiche (CardInspector) se déduisent du seul
// statut de la carte, jamais d'une prop « salle » qui pourrait le contredire.
// RG-03 : une carte DECK est gelée, seules « Exposer » et « Supprimer » y agissent.
// RG-06 : jamais de suppression depuis l'Exposition (HAND).
// Module ordinaire (pur, importable côté client), jamais 'use server'.
import type { CardStatus } from '@/types';
import { MAX_HAND } from '@/lib/hand';

export interface InspectorRules {
  canExpose: boolean;
  canDelete: boolean;
}

export function inspectorRules(status: CardStatus): InspectorRules {
  switch (status) {
    case 'DECK':
      return { canExpose: true, canDelete: true };
    case 'ARCHIVED':
      return { canExpose: false, canDelete: true };
    case 'HAND':
      return { canExpose: false, canDelete: false };
  }
}

export const INSPECTOR_MESSAGES = {
  menuLabel: 'Actions de la carte',
  deleteItem: 'Supprimer…',
  expose: 'Exposer',
  exposeFull: 'Exposer · complet',
  exposePending: 'Exposition en cours…',
  exposed: 'Carte exposée en Exposition',
  deleted: 'Carte supprimée',
  seeExposition: 'Voir l’Exposition',
  fullReason: `L’Exposition est pleine (${MAX_HAND} sur ${MAX_HAND}) : remise d’abord une carte pour exposer celle-ci.`,
  frozenNote: (done: number, total: number): string =>
    `En Réserve, ses quêtes sont gelées. Expose-la pour reprendre là où tu l’as laissée (${done} sur ${total}).`,
  exposeLabel: (name: string): string => `Exposer ${name}`,
  exposeFullLabel: (name: string): string => `Exposer ${name} · complet`,
} as const;
