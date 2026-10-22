// components/salle/reserve/ReserveError.tsx
// État d'erreur de la Réserve (#191, error.tsx) : le titre de salle reste, un avis de papier fort dit que les
// chemises ne se sont pas chargées. Un seul `h1` par page (celui de RoomHead) ; l'erreur est loggée.
'use client';

import { useEffect } from 'react';
import { Button } from '@/components/ui/Button';
import { Grain } from '@/components/salle/Grain';
import { RoomHead } from '@/components/salle/RoomHead';
import { RoomShell } from '@/components/salle/RoomShell';

export function ReserveError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error('[Réserve]', error);
  }, [error]);

  return (
    <RoomShell salle="reserve">
      <RoomHead className="mb-8" title="Réserve" />
      <div
        role="alert"
        className="relative isolate mx-auto flex max-w-lg flex-col items-start gap-3 bg-mat-folder p-5 text-ink shadow-[0_0_0_1px_var(--color-mat-folder-edge)]"
      >
        <Grain id="reserve-error" kind="paper" />
        <h2 className="font-display text-lg font-semibold">La Réserve n’a pas pu s’ouvrir</h2>
        <p className="text-sm text-muted">Les chemises ne se sont pas chargées. Vérifie ta connexion, puis réessaie.</p>
        <Button onClick={reset}>Réessayer</Button>
      </div>
    </RoomShell>
  );
}
