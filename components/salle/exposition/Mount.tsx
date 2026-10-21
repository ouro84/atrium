// components/salle/exposition/Mount.tsx
// Montage d'une carte de l'Exposition (#190 ; prototype d/boucle-11 salles.css §10) : passe-partout en
// carton sous son projecteur. Le montage n'est PAS un `article` et la lampe est un frère de la carte
// (jamais dans un `article` : e2e/card-rarity-visuals.spec.ts compte les animations de `main article`).
// Attributs propres au montage : data-mat (rareté), data-dormant, data-current ; jamais data-rarity,
// data-stage, data-shine ni data-status (réservés à CardBase, lus par les e2e).
// 'use client' : il lit les tables de couleur de type de CardBase (module client), qu'un composant
// serveur (loading.tsx, via FreeSlot) ne pourrait pas déréférencer.
'use client';

import type { CSSProperties, ReactNode } from 'react';
import { TYPE_COLOR_VAR, TYPE_INK_VAR } from '@/components/card/CardBase';
import { Grain } from '@/components/salle/Grain';
import { DormantSlip } from '@/components/salle/exposition/DormantSlip';
import { Lamp } from '@/components/salle/exposition/Lamp';
import type { Card } from '@/types';
import styles from './Mount.module.css';

export interface MountProps {
  /** Identifiant de la carte (ou de l'emplacement libre) : visée de la lampe, grain du carton. */
  id: string;
  /** Rang de l'emplacement dans la salle. */
  index: number;
  rarity?: Card['rarity'];
  type?: Card['type'];
  /** Jours d'inactivité d'une carte assoupie (RG-22) : lampe absente, carton dans l'ombre, fiche. */
  dormantDays?: number;
  /** Carte courante du carrousel ; faux : couronnes en pause sous 768 px. */
  current?: boolean;
  /** Lampe fixe, sans couronne. */
  still?: boolean;
  /** Compteur de coches réussies : chaque incrément rejoue la pulsation de la couleur du type. */
  pulseKey?: number;
  children?: ReactNode;
}

export function Mount({ id, index, rarity, type, dormantDays, current = true, still = false, pulseKey = 0, children }: MountProps) {
  const dormant = dormantDays !== undefined;
  const style = {
    '--t': type ? TYPE_COLOR_VAR[type] : undefined,
    '--ti': type ? TYPE_INK_VAR[type] : undefined,
  } as CSSProperties;
  return (
    <div
      className={styles.mount}
      data-mat={rarity?.toLowerCase()}
      data-dormant={dormant ? 'true' : undefined}
      data-current={current ? 'true' : 'false'}
      style={style}
    >
      {!dormant && <Lamp id={id} index={index} still={still} paused={!current} />}
      {dormant && <DormantSlip days={dormantDays} />}
      <div className={styles.mat}>
        <Grain id={`mat-${id}`} kind="paper" />
        <span key={pulseKey} className={styles.glow} data-pulse={pulseKey > 0 ? 'true' : undefined} aria-hidden="true" />
        <div className={styles.bevel}>{children}</div>
      </div>
    </div>
  );
}
