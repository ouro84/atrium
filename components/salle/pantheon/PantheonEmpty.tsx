// components/salle/pantheon/PantheonEmpty.tsx
// État vide du Panthéon (#193 ; prototype d/boucle-11 pantheon.html `.empty-cat`) : le catalogue est
// encore vierge. Corps seul (cachet muet, texte, lien vers l'Exposition) : PantheonClient le pose sous son
// propre en-tête, y compris à la page vide (app/pantheon/page.tsx rend PantheonClient avec `[]` : le
// composant reste monté après la dernière suppression, ce qui permet le repli de focus vers le `h1`).
// Sans directive : utilisable côté serveur comme côté client.

import Link from 'next/link';
import { Cachet } from '@/components/salle/pantheon/Cachet';
import { buttonClasses } from '@/components/ui/Button';

export function PantheonEmptyBody() {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center rounded-md bg-surface px-6 py-8 text-center shadow-[0_0_0_1px_var(--color-mat-rule)]">
      <Cachet year={null} seed="vide" className="mb-3 size-16" />
      <h2 className="font-display text-lg font-semibold text-ink">Aucune carte au Panthéon pour l’instant.</h2>
      <p className="mt-2 mb-5 max-w-[40ch] text-sm text-muted">
        Quand un projet atteint sa dernière quête, sa carte entre ici avec sa légende : date d’achèvement et durée du
        chantier.
      </p>
      <Link href="/exposition" className={buttonClasses({ variant: 'secondary' })}>
        Voir l’Exposition
      </Link>
    </div>
  );
}
