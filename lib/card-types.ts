// lib/card-types.ts
// Libellés d'affichage des types (éléments). Vit dans lib/ pour que la logique
// pure (ex. lib/atelier/etabli.ts) n'importe pas un composant client ;
// components/card/CardBase.tsx le réexporte pour ses consommateurs existants.

import type { CardType } from '@/types';

export const TYPE_LABELS: Record<CardType, string> = {
  METAL:     'Métal',
  EARTH:     'Terre',
  PLANT:     'Plante',
  FIRE:      'Feu',
  WATER:     'Eau',
  LIGHTNING: 'Foudre',
};
