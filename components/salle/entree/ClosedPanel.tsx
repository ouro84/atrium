'use client';

// components/salle/entree/ClosedPanel.tsx
// Corps du billet de la page /offline (Cabinet des feuilles, PR 4, issue #197) : « Le musée est
// fermé » et un seul bouton primaire, « Réessayer ». Client pour le seul clic ; ses chunks JS sont
// précachés par Serwist depuis le manifeste du build (rien à ajouter à la liste blanche de
// lib/offline-precache.ts). Aucune date ni valeur du jour : le HTML serveur est précaché.

import { Button } from '@/components/ui/Button';
import { BilletLede, BilletTitle } from './BilletParts';

export function ClosedPanel() {
  return (
    <div className="flex flex-col gap-3.5">
      <BilletTitle>Le musée est fermé</BilletTitle>
      <BilletLede>
        Pas de connexion pour l’instant. Les salles rouvriront dès que le réseau reviendra ; rien de ce que tu as fait
        n’est perdu.
      </BilletLede>
      <Button fullWidth onClick={() => window.location.reload()}>
        Réessayer
      </Button>
    </div>
  );
}
