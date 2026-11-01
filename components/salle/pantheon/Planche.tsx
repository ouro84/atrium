// components/salle/pantheon/Planche.tsx
// Une planche du catalogue du Panthéon (#193 ; prototype d/boucle-11 pantheon.html `.entry`) : la carte
// (vrai CardBase) sur sa feuille, la plaque dessous. Les UR et LR sont tirées hors-texte : papier
// sombre, halo et lumière rasante STATIQUES (aucune animation dans la planche : l'idle du Panthéon vient
// de l'air de la salle). La planche n'est ni un `article` (e2e/card-rarity-visuals compte `main
// article`) ni porteuse de data-rarity/data-stage/data-status (réservés à CardBase). `li` nommé par
// `name_base` : contrat des specs (`getByRole('listitem', { name })`).
// 'use client' : CardBase est un module client.
'use client';

import type { CSSProperties } from 'react';
import { CardBase } from '@/components/card/CardBase';
import { CARD_IMAGE_SIZES } from '@/lib/card-image-sizes';
import { Grain } from '@/components/salle/Grain';
import { Plaque } from '@/components/salle/pantheon/Plaque';
import { getStage } from '@/lib/card-evolution';
import { isHorsTexte, plateVariant, sheetIndex } from '@/lib/pantheon-plaque';
import type { Card, Quest } from '@/types';
import styles from './Planche.module.css';

export interface PlancheProps {
  card: Card & { quests: Quest[] };
  /** Rang d'archivage sur toute la collection (1 = la plus ancienne). */
  catalogueNo: number;
  onOpen: () => void;
}

export function Planche({ card, catalogueNo, onOpen }: PlancheProps) {
  const ht = isHorsTexte(card.rarity);
  const questsTotal = card.quests.length;
  const questsCompleted = card.quests.filter(q => q.is_completed).length;
  const paper = ht
    ? { '--plate': `var(--color-mat-plate${plateVariant(card.id) === 2 ? '-2' : ''})` }
    : { '--sheet': `var(--color-mat-sheet-${sheetIndex(card.id)})` };

  return (
    <li
      aria-label={card.name_base}
      data-planche
      data-hors-texte={ht ? 'true' : undefined}
      className={`${styles.planche} flex flex-col`}
      style={paper as CSSProperties}
    >
      <Grain id={`planche-${card.id}`} kind="paper" />
      <div className={`${styles.zone} flex justify-center px-5 pb-3 pt-4 md:p-7`}>
        <div className={`${styles.cardWrap} w-full max-w-[268px] md:max-w-[290px]`}>
          <CardBase
            card={card}
            questsCompleted={questsCompleted}
            questsTotal={questsTotal}
            stage={getStage(questsCompleted, questsTotal)}
            imageSizes={CARD_IMAGE_SIZES.pantheon}
            onClick={onOpen}
          />
        </div>
      </div>
      <Plaque card={card} catalogueNo={catalogueNo} questsTotal={questsTotal} ht={ht} onOpen={onOpen} />
    </li>
  );
}
