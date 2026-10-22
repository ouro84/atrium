// components/salle/entree/Billet.tsx
// Billet d'entrée perforé de l'Entrée (Cabinet des feuilles, PR 4, issue #197 ; prototype
// d/boucle-11 entree.html) : un talon numéroté (décoratif, `aria-hidden`) et un corps qui porte le
// formulaire, unis par une ligne de perforations. Le talon change avec l'état (libellé, numéro,
// mention au crayon, tampon) et se détache pendant la connexion. L'état vient de `billetStub`.
// Sans hook ni directive : utilisable dans un composant serveur (la page /offline est précachée).

import type { ReactNode } from 'react';
import { Grain } from '@/components/salle/Grain';
import { BILLET_GRAIN_IDS } from '@/lib/billet-grain';
import { billetStub, type BilletKind } from './billet-stub';
import { Stamp } from './Stamp';
import styles from './Billet.module.css';

export function Billet({ kind, children }: { kind: BilletKind; children: ReactNode }) {
  const stub = billetStub(kind);
  return (
    <div className={stub.torn ? `${styles.ticket} ${styles.torn}` : styles.ticket} data-kind={kind}>
      <div className={styles.stub} aria-hidden="true">
        <Grain id={BILLET_GRAIN_IDS.stub} kind="paper" />
        <div className={styles.stubText}>
          <span className={styles.label}>{stub.label}</span>
          <span className={styles.num}>{stub.number}</span>
          <span className={styles.pencil}>{stub.note}</span>
        </div>
        {stub.stamp && <Stamp key={stub.stamp}>{stub.stamp}</Stamp>}
      </div>
      <div className={styles.tBody}>
        <Grain id={BILLET_GRAIN_IDS.body} kind="paper" />
        <div className={styles.perf} aria-hidden="true" />
        {children}
      </div>
    </div>
  );
}
