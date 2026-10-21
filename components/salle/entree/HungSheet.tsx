'use client';

// components/salle/entree/HungSheet.tsx
// Feuille accrochée du vestibule (Cabinet des feuilles, PR 4, issue #197) : le dos d'une carte LR
// (le VRAI CardBack, jamais une capture) monté en passe-partout, dans la lumière de sa couronne.
// Décorative : aria-hidden. Fermé (/offline) : feuille éteinte, sans couronne.
// `'use client'` : CardBack lit STAGE_LABELS dans CardBase (module client) ; depuis un composant
// serveur (Vestibule, pages /login et /offline), cette lecture échouerait. Le HTML est quand même
// rendu côté serveur (SSR), c'est ce que la page /offline précachée sert.

import { CardBack } from '@/components/card/CardBack';
import type { Card } from '@/types';
import styles from './HungSheet.module.css';

const SHEET_CARD: Pick<Card, 'id' | 'rarity' | 'lore_base' | 'lore_nv1' | 'lore_nv2'> = {
  id: 'entree-vestibule',
  rarity: 'LR',
  lore_base: 'Le cabinet de tes projets, ouvert à toi seul.',
  lore_nv1: null,
  lore_nv2: null,
};

export function HungSheet({ closed }: { closed: boolean }) {
  return (
    <div className={closed ? `${styles.hung} ${styles.off}` : styles.hung} aria-hidden="true">
      {!closed && <span className={styles.crown} />}
      <div className={styles.mat}>
        <div className={styles.bevel}>
          <div className={styles.card}>
            <CardBack card={SHEET_CARD} questsCompleted={0} questsTotal={3} />
          </div>
        </div>
      </div>
    </div>
  );
}
