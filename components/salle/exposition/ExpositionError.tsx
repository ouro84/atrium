// components/salle/exposition/ExpositionError.tsx
// État d'erreur de l'Exposition (#190, error.tsx) : le titre de salle reste, un avis de papier dit que la
// salle n'a pas pu ouvrir. Un seul `h1` par page (celui de RoomHead) ; l'erreur est loggée.
'use client';

import { useEffect } from 'react';
import { Button } from '@/components/ui/Button';
import { RoomHead } from '@/components/salle/RoomHead';
import { RoomShell } from '@/components/salle/RoomShell';

export function ExpositionError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error('[Exposition]', error);
  }, [error]);

  return (
    <RoomShell salle="exposition">
      <RoomHead className="mb-8" title="Exposition" />
      <div role="alert" className="mx-auto flex max-w-lg flex-col items-start gap-3 rounded-md bg-surface p-5 shadow-[0_0_0_1px_var(--color-mat-rule)]">
        <h2 className="font-display text-lg font-semibold text-ink">La salle n’a pas pu ouvrir</h2>
        <p className="text-sm text-muted">Les cartes exposées ne se sont pas chargées. Vérifie ta connexion et réessaie.</p>
        <Button onClick={reset}>Réessayer</Button>
      </div>
    </RoomShell>
  );
}
