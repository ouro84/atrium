// components/salle/exposition/ExpositionLoading.tsx
// État de chargement de l'Exposition (#190, loading.tsx) : le squelette est la salle elle-même, cinq
// emplacements libres sous leur lampe fixe (pas de rectangles gris) et deux traits de cartel qui pulsent
// sous chacun. `role="status"` sr-only pour les lecteurs d'écran, `aria-busy` sur le groupe.
// Sans hook ni directive : composant serveur.

import { RoomHead } from '@/components/salle/RoomHead';
import { RoomShell } from '@/components/salle/RoomShell';
import { FreeSlot } from '@/components/salle/exposition/FreeSlot';
import hang from './Hang.module.css';

const SLOTS = [0, 1, 2, 3, 4];

export function ExpositionLoading() {
  return (
    <RoomShell salle="exposition">
      <RoomHead className="relative z-[var(--z-dropdown)] mb-8" title="Exposition" />
      <p role="status" className="sr-only">
        Chargement de l’Exposition…
      </p>
      <div className={hang.hangWrap} aria-busy="true">
        <ul className={hang.hang} role="list" data-static="true">
          {SLOTS.map(index => (
            <li key={index} className={hang.slot}>
              <FreeSlot index={index} />
              <div aria-hidden="true" className="mt-3.5 space-y-2 px-3">
                <div className="h-3.5 w-3/4 rounded bg-mat-rule-strong motion-safe:animate-pulse" />
                <div className="h-3.5 w-1/2 rounded bg-mat-rule motion-safe:animate-pulse" />
              </div>
            </li>
          ))}
        </ul>
      </div>
    </RoomShell>
  );
}
