// components/salle/pantheon/PantheonLoading.tsx
// État de chargement du Panthéon (#193, loading.tsx ; prototype d/boucle-11 pantheon.html `.skel`) :
// le squelette est le catalogue lui-même : quatre planches fantômes (une feuille, une carte au gabarit
// 5/7, trois traits de légende qui pulsent sous `motion-safe:`) posées dans des `div`, ni `ul` ni `li`
// (`main [role="list"] > li`, le comptage de colonnes des specs, ne doit pas les voir). `role="status"` lisible seulement par
// les lecteurs d'écran, `aria-busy` sur la grille. Aucune animation infinie hors `animate-pulse`.
// Sans directive : composant serveur.

import { RoomHead } from '@/components/salle/RoomHead';
import { RoomShell } from '@/components/salle/RoomShell';

const SHEETS = [0, 1, 2, 3];

export function PantheonLoading() {
  return (
    <RoomShell salle="pantheon">
      <RoomHead className="mb-8" title="Panthéon" />
      <p role="status" className="sr-only">
        Chargement du Panthéon…
      </p>
      <div
        aria-busy="true"
        className="grid grid-cols-1 gap-7 md:grid-cols-2 md:gap-8 lg:grid-cols-3 min-[88rem]:grid-cols-4"
      >
        {SHEETS.map(i => (
          <div
            key={i}
            aria-hidden="true"
            className="flex flex-col bg-mat-sheet-1 shadow-[0_0_0_1px_var(--color-mat-rule)]"
          >
            <div className="flex justify-center p-5 md:p-7">
              <div className="aspect-[5/7] w-full max-w-[268px] rounded-md bg-mat-rule motion-safe:animate-pulse md:max-w-[290px]" />
            </div>
            <div className="space-y-2.5 border-t border-mat-rule px-4 pb-6 pt-3">
              <div className="h-3 w-2/5 rounded bg-mat-rule motion-safe:animate-pulse" />
              <div className="h-5 w-3/4 rounded bg-mat-rule-strong motion-safe:animate-pulse" />
              <div className="h-3.5 w-1/2 rounded bg-mat-rule motion-safe:animate-pulse" />
            </div>
          </div>
        ))}
      </div>
    </RoomShell>
  );
}
