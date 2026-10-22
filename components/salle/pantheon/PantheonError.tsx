// components/salle/pantheon/PantheonError.tsx
// État d'erreur du Panthéon (#193 ; prototype d/boucle-11 pantheon.html `.notice`) : le titre de salle
// reste, un avis de papier dit que le catalogue n'a pas pu s'ouvrir. L'erreur reste un RENDU (la page
// ne lève pas : comportement de app/pantheon/page.tsx). Un seul `h1`. « Réessayer » est un lien vers
// /pantheon (un seul bouton primaire). Sans directive : composant serveur.

import Link from 'next/link';
import { RoomHead } from '@/components/salle/RoomHead';
import { RoomShell } from '@/components/salle/RoomShell';
import { buttonClasses } from '@/components/ui/Button';

export function PantheonError() {
  return (
    <RoomShell salle="pantheon">
      <RoomHead className="mb-8" title="Panthéon" />
      <div
        role="alert"
        className="mx-auto flex max-w-lg flex-col items-start gap-3 rounded-md bg-surface p-5 shadow-[0_0_0_1px_var(--color-mat-rule)]"
      >
        <h2 className="font-display text-lg font-semibold text-ink">Le catalogue n’a pas pu s’ouvrir</h2>
        <p className="text-sm text-muted">Erreur de chargement. Réessaie.</p>
        <Link href="/pantheon" className={buttonClasses({ variant: 'primary' })}>
          Réessayer
        </Link>
      </div>
    </RoomShell>
  );
}
