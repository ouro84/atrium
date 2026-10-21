// components/salle/RoomShell.tsx
// Enveloppe d'une salle (Cabinet des feuilles, PR 0b ; spec §6) : le conteneur de page commun
// (largeur `max-w-page`, gouttières), contexte d'empilement isolé pour que l'air (z-index
// --z-air) passe sous le contenu et au-dessus du mur. Les zones d'air sont déclarées par chaque
// salle (aucune en 0b). Sans hook ni directive : utilisable côté serveur comme côté client.

import type { ReactNode } from 'react';
import { Air, type AirZone } from './Air';

export type Salle = 'exposition' | 'reserve' | 'pantheon' | 'entree' | 'profil' | 'inspecteur';

/** Classes du conteneur ; `max-w-page` est lu par e2e/responsive.spec.ts (`main .max-w-page`). */
export const ROOM_SHELL_CLASSES = 'relative isolate mx-auto max-w-page px-4 py-8 sm:px-6 sm:py-12 lg:px-10';

export function RoomShell({ salle, air, children }: { salle: Salle; air?: readonly AirZone[]; children: ReactNode }) {
  return (
    <div className={ROOM_SHELL_CLASSES} data-salle={salle}>
      {air && air.length > 0 && <Air zones={air} />}
      {children}
    </div>
  );
}
