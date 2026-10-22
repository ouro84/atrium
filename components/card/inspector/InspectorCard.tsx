// components/card/inspector/InspectorCard.tsx
// Carte de la fiche (#195) : scène de retournement (recto CardBase, verso CardBack) et bouton
// « Retourner la carte ». Présentationnel : les états (retournement, plein écran, célébration)
// vivent dans CardInspector.
'use client';

import type { CSSProperties } from 'react';
import { CardBase, TYPE_COLOR_VAR } from '@/components/card/CardBase';
import { CardBack } from '@/components/card/CardBack';
import { celebrationClass, type CelebrationKind } from '@/components/card/celebration';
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

export function InspectorCard({
  card, questsCompleted, questsTotal, viewStage, flipped, holoPaused, celebration, onFlip, onExpand,
}: InspectorCardProps) {
  const flipStyle: FlipStyle = { '--card-type-color': TYPE_COLOR_VAR[card.type] };
  return (
    // Card preview — pas de tilt au pointeur ici (tiroir étroit, malaisé au
    // pouce) : il vit uniquement en plein écran (CardFullscreen), ouvert
    // par un clic/tap sur la carte. L'aperçu joue une démonstration du
    // holo à l'ouverture puis toutes les 10 s (`demo-repeat`), suspendue
    // quand la carte est retournée ou le plein écran ouvert. Le flip du
    // tiroir reste indépendant, via son propre bouton "Retourner".
    <div className="mx-auto flex w-[200px] flex-col items-center gap-2">
      <button
        type="button"
        className={[
          styles.flipScene,
          'cursor-pointer',
          celebrationClass(celebration),
        ].filter(Boolean).join(' ')}
        onClick={onExpand}
        aria-label={`Agrandir ${card.name_base}`}
      >
        <div className={styles.flipCard} data-flipped={flipped} style={flipStyle}>
          <div className={styles.face}>
            <CardBase
              card={card}
              questsCompleted={questsCompleted}
              questsTotal={questsTotal}
              stage={viewStage}
              holo="demo-repeat"
              holoPaused={holoPaused}
            />
          </div>
          <div className={`${styles.face} ${styles.back}`} aria-hidden={!flipped}>
            <CardBack card={card} questsCompleted={questsCompleted} questsTotal={questsTotal} />
          </div>
        </div>
      </button>
      <button
        type="button"
        className="flex min-h-11 items-center gap-1.5 text-[0.6875rem] font-medium uppercase tracking-wider text-muted transition-colors hover:text-ink"
        aria-pressed={flipped}
        aria-label="Retourner la carte"
        onClick={onFlip}
      >
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d="M21 3v5h-5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {flipped ? 'Revenir' : 'Retourner'}
      </button>
    </div>
  );
}
