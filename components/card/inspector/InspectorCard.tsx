// components/card/inspector/InspectorCard.tsx
// Carte de la fiche de conservation (#195) : scène de retournement (recto CardBase, verso
// CardBack) et colonne d'outils « Retourner » / « Agrandir ». Rend DEUX éléments de la grille
// `.sheet` (zones `card` et `tools`). Présentationnel : retournement, plein écran et célébration
// vivent dans CardInspector.
//
// La carte n'est plus un bouton (un bouton qui enveloppe CardBase rend ses titres et son
// progressbar présentationnels) : un clic au pointeur l'agrandit (commodité), l'accès clavier et
// lecteur d'écran passe par « Agrandir », seul déclencheur accessible (e2e/card-fullscreen).
'use client';

import type { CSSProperties } from 'react';
import { CardBase, TYPE_COLOR_VAR } from '@/components/card/CardBase';
import { CARD_IMAGE_SIZES } from '@/lib/card-image-sizes';
import { CardBack } from '@/components/card/CardBack';
import { celebrationClass, type CelebrationKind } from '@/components/card/celebration';
import { Button } from '@/components/ui/Button';
import type { Card, CardStage } from '@/types';
import styles from '../CardInspector.module.css';

interface FlipStyle extends CSSProperties {
  '--card-type-color'?: string;
}

export interface InspectorCardProps {
  card: Card;
  questsCompleted: number;
  questsTotal: number;
  viewStage: CardStage;
  flipped: boolean;
  holoPaused: boolean;
  celebration: CelebrationKind | null;
  onFlip: () => void;
  onExpand: () => void;
}

const TOOL_CLASS = 'justify-start px-2!';

export function InspectorCard({
  card, questsCompleted, questsTotal, viewStage, flipped, holoPaused, celebration, onFlip, onExpand,
}: InspectorCardProps) {
  const flipStyle: FlipStyle = { '--card-type-color': TYPE_COLOR_VAR[card.type] };
  return (
    <>
      {/* L'aperçu joue une démonstration du holo à l'ouverture puis toutes les 10 s
          (`demo-repeat`), suspendue quand la carte est retournée ou le plein écran ouvert.
          Pas de tilt au pointeur ici : il vit en plein écran (CardFullscreen). */}
      <div className={styles.sheetCard} onClick={onExpand}>
        <div className={[styles.flipScene, celebrationClass(celebration)].filter(Boolean).join(' ')}>
          <div className={styles.flipCard} data-flipped={flipped} style={flipStyle}>
            <div className={styles.face}>
              <CardBase
                card={card}
                questsCompleted={questsCompleted}
                questsTotal={questsTotal}
                stage={viewStage}
                holo="demo-repeat"
                holoPaused={holoPaused}
                imageSizes={CARD_IMAGE_SIZES.inspector}
              />
            </div>
            <div className={`${styles.face} ${styles.back}`} aria-hidden={!flipped}>
              <CardBack card={card} questsCompleted={questsCompleted} questsTotal={questsTotal} />
            </div>
          </div>
        </div>
      </div>
      <div className={styles.sheetTools}>
        <Button variant="quiet" className={TOOL_CLASS} aria-pressed={flipped} aria-label="Retourner la carte" onClick={onFlip}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path d="M21 3v5h-5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span>Retourner</span>
        </Button>
        <Button variant="quiet" className={TOOL_CLASS} aria-label={`Agrandir ${card.name_base}`} onClick={onExpand}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span>Agrandir</span>
        </Button>
      </div>
    </>
  );
}
