// components/salle/reserve/Sleeve.tsx
// Pochette de papier cristal d'une carte de la Réserve (#191 ; prototype d/boucle-11 reserve.html `.sleeve`).
// La carte est le vrai `CardBase` (via PendingCardArt), gelée : jamais de `onClick` (RG-03, E-08 : zéro
// `button` nommé « {nom} — … »). L'ouverture de la fiche passe par un bouton VIDE superposé, FRÈRE de la
// pochette (jamais enveloppant : HTML invalide, enfants d'un bouton présentationnels en ARIA ; patron de
// components/card/CLAUDE.md), nom fixé par 0c : « Consulter {nom} ». Pas de `Button` : c'est une surface
// de carte, hors périmètre des primitives (comme PhotoViewer). Il décrit la pochette par `aria-describedby`
// (projet, avancement, stades). Sans bouton d'action : « Exposer » et « Supprimer » vivent dans la fiche.
'use client';

import { useId, type CSSProperties } from 'react';
import { PendingCardArt } from '@/components/card/PendingCardArt';
import { TYPE_COLOR_VAR } from '@/components/card/CardBase';
import { CARD_IMAGE_SIZES } from '@/lib/card-image-sizes';
import { StageStrip } from '@/components/salle/reserve/StageStrip';
import { getStage } from '@/lib/card-evolution';
import { progressLabel, progressOf, projectLabel } from '@/lib/reserve';
import type { ReserveCard } from '@/types';
import styles from './Sleeve.module.css';

export function Sleeve({ card, onOpen }: { card: ReserveCard; onOpen: (id: string) => void }) {
  const infoId = useId();
  const { done, total, percent } = progressOf(card);
  const project = projectLabel(card);
  // --sleeve-type : le jeton --card-type-color n'existe que sur l'`article` de la carte, pas sur ce <li>.
  const style = { '--sleeve-type': TYPE_COLOR_VAR[card.type] } as CSSProperties;

  return (
    <li className={`${styles.sleeve} relative`} style={style}>
      <button
        type="button"
        data-reserve-open=""
        aria-label={`Consulter ${card.name_base}`}
        aria-describedby={infoId}
        onClick={() => onOpen(card.id)}
        className={`${styles.open} absolute inset-0 rounded-md`}
      />
      <div className={styles.pocket}>
        <PendingCardArt
          card={card}
          questsCompleted={done}
          questsTotal={total}
          stage={getStage(done, total)}
          imageSizes={CARD_IMAGE_SIZES.reserve}
        />
      </div>
      <div id={infoId} className={styles.info}>
        {project && <p className={styles.project}>{project}</p>}
        <div className={styles.progress}>
          <span aria-hidden="true" className={styles.bar}>
            <span data-bar-fill style={{ width: `${percent}%` }} className={styles.fill} />
          </span>
          <span>{progressLabel(done, total)}</span>
        </div>
        <StageStrip done={done} total={total} />
        <span aria-hidden="true" className={styles.read}>
          Lire la fiche
        </span>
      </div>
    </li>
  );
}
