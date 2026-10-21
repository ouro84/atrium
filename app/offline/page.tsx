import type { Metadata } from 'next';
import { Billet } from '@/components/salle/entree/Billet';
import { ClosedPanel } from '@/components/salle/entree/ClosedPanel';
import { EntreeShell } from '@/components/salle/entree/EntreeShell';

export const metadata: Metadata = { title: 'Hors ligne' };

// Précachée par Serwist (revision dérivée de lib/offline-precache.ts : bumper OFFLINE_REVISION_BASE
// si cette page ou components/salle/entree/ change). Hors ligne, seuls le papier du billet et la
// lampe du vestibule sont garantis : le texte reste lisible sur `surface` sans aucune image.
export default function OfflinePage() {
  return (
    <EntreeShell closed>
      <Billet kind="offline">
        <ClosedPanel />
      </Billet>
    </EntreeShell>
  );
}
