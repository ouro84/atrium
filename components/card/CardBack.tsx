// components/card/CardBack.tsx
// Dos de carte gravé (issue #153, PR c) : commun à toutes les cartes, pierre polie,
// double filet pourpre, logo Atrium gravé et cartouche creusé qui garde le lore des
// stades (logique #89 : un stade n'apparaît que s'il est atteignable, son texte que
// s'il est débloqué). Objet physique : jetons fixes `card-*`, identique jour et nuit.
// Le composant remplit son parent (`position: absolute; inset: 0`) ; le retournement
// 3D et `aria-hidden` restent portés par le wrapper de l'inspecteur / du plein écran.
import type { CSSProperties } from 'react';
import { STAGE_LABELS } from '@/components/card/CardBase';
import { isStageReachable, isStageUnlocked } from '@/lib/card-evolution';
import { texturePlacementStyle } from '@/lib/texture-placement';
import { LOGO_PATH, LOGO_VIEW_BOX } from '@/components/ui/logo-path';
import type { Card, CardStage } from '@/types';
import styles from './CardBack.module.css';

// `texturePlacementStyle` renvoie un Record de variables CSS : il ne s'assigne pas
// à CSSProperties sans cette extension (même patron que CardBase).
interface BackStyle extends CSSProperties {
  '--tex-x'?: string;
  '--tex-y'?: string;
  '--tex-scale'?: string;
  '--tex-rotate'?: string;
}

// Placement fixe : le dos est identique pour toutes les cartes.
const BACK_STYLE: BackStyle = texturePlacementStyle('card-back');

const LOCKED_TEXT: Record<'nv1' | 'nv2', string> = {
  nv1: 'Verrouillé — atteins le niveau 1.',
  nv2: 'Verrouillé — atteins le niveau 2.',
};

interface CardBackProps {
  card: Pick<Card, 'lore_base' | 'lore_nv1' | 'lore_nv2'>;
  questsCompleted: number;
  questsTotal: number;
}

function loreFor(card: CardBackProps['card'], stage: CardStage): string {
  if (stage === 'nv1') return card.lore_nv1 ?? card.lore_base;
  if (stage === 'nv2') return card.lore_nv2 ?? card.lore_nv1 ?? card.lore_base;
  return card.lore_base;
}

export function CardBack({ card, questsCompleted, questsTotal }: CardBackProps) {
  const stages: CardStage[] = (['base', 'nv1', 'nv2'] as const).filter(
    s => s === 'base' || isStageReachable(s, questsTotal),
  );

  return (
    <div className={styles.back} data-testid="card-back" style={BACK_STYLE}>
      <div className={styles.plate}>
        <div className={styles.rules} aria-hidden="true" />
        <div className={styles.crest}>
          <svg className={styles.logo} viewBox={LOGO_VIEW_BOX} aria-hidden="true" focusable="false">
            <path d={LOGO_PATH} fill="currentColor" />
          </svg>
          <span className={styles.wordmark} aria-hidden="true">ATRIUM</span>
        </div>
        <div className={styles.cartouche}>
          {stages.map(stage => {
            const unlocked = stage === 'base' || isStageUnlocked(stage, questsCompleted);
            return (
              <section key={stage} className={styles.stage}>
                <span className={styles.label}>{STAGE_LABELS[stage]}</span>
                <p className={unlocked ? styles.lore : `${styles.lore} ${styles.locked}`}>
                  {unlocked ? loreFor(card, stage) : LOCKED_TEXT[stage as 'nv1' | 'nv2']}
                </p>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
