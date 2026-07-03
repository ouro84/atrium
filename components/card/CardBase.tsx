'use client';

import type { CSSProperties } from 'react';
import type { Card, CardStage, CardType } from '@/types';
import styles from './CardBase.module.css';

export const TYPE_COLORS: Record<CardType, string> = {
  METAL:     'oklch(0.38 0.025 220)',
  EARTH:     'oklch(0.40 0.135 62)',
  PLANT:     'oklch(0.35 0.155 145)',
  FIRE:      'oklch(0.40 0.195 35)',
  WATER:     'oklch(0.35 0.145 210)',
  LIGHTNING: 'oklch(0.44 0.190 90)',
};

const TYPE_LABELS: Record<CardType, string> = {
  METAL:     'Métal',
  EARTH:     'Terre',
  PLANT:     'Plante',
  FIRE:      'Feu',
  WATER:     'Eau',
  LIGHTNING: 'Foudre',
};

const STAGE_LABELS: Record<CardStage, string> = {
  base:  'Base',
  nv1:   'Nv. 1',
  nv2:   'Nv. 2',
  shiny: 'Shiny ✦',
};

interface CardStyle extends CSSProperties {
  '--card-type-color'?: string;
  '--progress-scale'?: string;
}

export interface CardBaseProps {
  card: Card;
  questsCompleted: number;
  questsTotal: number;
  stage: CardStage;
  onClick?: () => void;
  className?: string;
}

function getStageContent(card: Card, stage: CardStage): { name: string; lore: string } {
  switch (stage) {
    case 'nv2':
    case 'shiny':
      return {
        name: card.name_nv2 ?? card.name_nv1 ?? card.name_base,
        lore: card.lore_nv2 ?? card.lore_nv1 ?? card.lore_base,
      };
    case 'nv1':
      return {
        name: card.name_nv1 ?? card.name_base,
        lore: card.lore_nv1 ?? card.lore_base,
      };
    default:
      return { name: card.name_base, lore: card.lore_base };
  }
}

export function CardBase({
  card,
  questsCompleted,
  questsTotal,
  stage,
  onClick,
  className,
}: CardBaseProps) {
  const typeColor = TYPE_COLORS[card.type];
  const progressPercent = questsTotal > 0
    ? Math.min(100, Math.round((questsCompleted / questsTotal) * 100))
    : 0;
  const { name, lore } = getStageContent(card, stage);

  const isHand     = card.status === 'HAND';
  const isDeck     = card.status === 'DECK';
  const isArchived = card.status === 'ARCHIVED';
  const isShiny    = stage === 'shiny';
  const isLr       = card.rarity === 'LR';
  const isUr       = card.rarity === 'UR';
  const isClickable = isHand || isArchived;

  const cardStyle: CardStyle = {
    '--card-type-color': typeColor,
    '--progress-scale': `${progressPercent / 100}`,
  };

  const classNames = [
    styles.card,
    isHand     && styles.cardHand,
    isDeck     && styles.cardDeck,
    isArchived && styles.cardArchived,
    isShiny    && styles.cardShiny,
    isLr       && styles.cardLr,
    isUr       && styles.cardUr,
    className,
  ].filter(Boolean).join(' ');

  function handleKeyDown(e: React.KeyboardEvent) {
    if (onClick && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      onClick();
    }
  }

  return (
    <article
      style={cardStyle}
      data-status={card.status.toLowerCase()}
      data-stage={stage}
      data-rarity={card.rarity.toLowerCase()}
      className={classNames}
      onClick={isClickable ? onClick : undefined}
      role={isClickable && onClick ? 'button' : undefined}
      tabIndex={isClickable && onClick ? 0 : undefined}
      onKeyDown={isClickable ? handleKeyDown : undefined}
      aria-label={`${name} — ${TYPE_LABELS[card.type]}, ${card.rarity}, ${card.hp} HP`}
    >
      {/* Art zone */}
      <div className={[styles.artZone, isShiny ? styles.shinyShimmer : ''].filter(Boolean).join(' ')}>
        <span className={styles.stageBadge} aria-hidden="true">
          {STAGE_LABELS[stage]}
        </span>
      </div>

      {/* Card content */}
      <div className={styles.content}>
        {/* Stat strip: HP — type — rarity */}
        <div className={styles.statStrip}>
          <span className={styles.hp}>{card.hp} HP</span>
          <span className={styles.typeBadge}>{TYPE_LABELS[card.type]}</span>
          <span className={styles.rarityBadge}>{card.rarity}</span>
        </div>

        {/* Name (stage-conditional) */}
        <h2 className={styles.cardName} title={name}>{name}</h2>

        {/* Lore (stage-conditional, 3 lines max) */}
        <p className={styles.cardLore}>{lore}</p>

        {/* Divider */}
        <hr className={styles.divider} />

        {/* Attack block */}
        <div className={styles.attackBlock} aria-label="Attaques">
          <div className={styles.attack}>
            <span className={styles.attackName}>{card.attack_1_name}</span>
            <span className={styles.attackDmg}>{card.attack_1_dmg}</span>
          </div>
          {card.attack_2_name != null && card.attack_2_dmg != null && (
            <div className={styles.attack}>
              <span className={styles.attackName}>{card.attack_2_name}</span>
              <span className={styles.attackDmg}>{card.attack_2_dmg}</span>
            </div>
          )}
        </div>
      </div>

      {/* Progress bar */}
      <div className={styles.progressTrack} role="progressbar" aria-valuenow={progressPercent} aria-valuemin={0} aria-valuemax={100} aria-label={`Progression : ${questsCompleted}/${questsTotal} quêtes`}>
        <div
          className={[styles.progressFill, isShiny ? styles.progressShiny : ''].filter(Boolean).join(' ')}
        />
      </div>

      {/* DECK frozen scrim */}
      {isDeck && (
        <div className={styles.deckScrim} aria-hidden="true" />
      )}
    </article>
  );
}

export function CardBaseSkeleton({ className }: { className?: string }) {
  return (
    <div
      className={[styles.skeleton, className].filter(Boolean).join(' ')}
      aria-label="Chargement de la carte…"
      role="status"
    >
      <div className={styles.skeletonArt} />
      <div className={styles.skeletonContent}>
        <div className={styles.skeletonLine} style={{ width: '55%' }} />
        <div className={styles.skeletonLine} style={{ width: '88%' }} />
        <div className={styles.skeletonLine} style={{ width: '70%' }} />
        <div className={styles.skeletonLine} style={{ width: '45%' }} />
      </div>
    </div>
  );
}
