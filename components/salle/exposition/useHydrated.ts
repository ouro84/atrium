// components/salle/exposition/useHydrated.ts
// Vrai une fois l'hydratation faite (faux au rendu serveur et pendant l'hydratation). Sert de signal
// aux e2e (aria-expanded du bouton « Prochaines quêtes », data-hydrated de la grille) : un état qui
// n'apparaît qu'après l'hydratation prouve que les gestionnaires sont attachés.
'use client';

import { useSyncExternalStore } from 'react';

const subscribe = () => () => {};

export function useHydrated(): boolean {
  return useSyncExternalStore(subscribe, () => true, () => false);
}
