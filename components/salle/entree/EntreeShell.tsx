// components/salle/entree/EntreeShell.tsx
// Coque de l'Entrée (Cabinet des feuilles, PR 4, issue #197) : RoomShell « entree » (cadre
// commun, air du vestibule) autour de la porte : le vestibule à gauche (en haut sur téléphone) et
// l'emplacement du billet, posé en bas de la porte sur téléphone. Sert /login, /reset-password et
// /offline (`closed`). Sans hook ni directive : utilisable dans un composant serveur.

import type { ReactNode } from 'react';
import { RoomShell } from '@/components/salle/RoomShell';
import { entreeAir } from './entree-air';
import { Vestibule } from './Vestibule';
import styles from './EntreeShell.module.css';

export function EntreeShell({ closed = false, children }: { closed?: boolean; children: ReactNode }) {
  return (
    <RoomShell salle="entree" air={entreeAir(closed)}>
      <div className={styles.door}>
        <Vestibule closed={closed} />
        <div className={styles.ticketWrap}>{children}</div>
      </div>
    </RoomShell>
  );
}
