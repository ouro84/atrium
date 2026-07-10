'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { Card, CardStage, CardType } from '@/types';
import { getShineTier } from '@/lib/card-evolution';
import styles from './CardBase.module.css';

export const TYPE_COLORS: Record<CardType, string> = {
  METAL:     'oklch(0.38 0.025 220)',
  EARTH:     'oklch(0.40 0.135 62)',
  PLANT:     'oklch(0.35 0.155 145)',
  FIRE:      'oklch(0.40 0.195 35)',
  WATER:     'oklch(0.35 0.145 210)',
  LIGHTNING: 'oklch(0.44 0.190 90)',
};

export const TYPE_LABELS: Record<CardType, string> = {
  METAL:     'Métal',
  EARTH:     'Terre',
  PLANT:     'Plante',
  FIRE:      'Feu',
  WATER:     'Eau',
  LIGHTNING: 'Foudre',
};

export const STAGE_LABELS: Record<CardStage, string> = {
  base: 'Base',
  nv1:  'Nv. 1',
  nv2:  'Nv. 2',
};

const EVOLUTION_FLASH_MS = 800;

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
  /** Rendu enrichi (gradient conique + particules) — réservé au contexte CardInspector, jamais en grille (perf). */
  richEffects?: boolean;
}

// Repli progressif (nv2 → nv1 → base), cohérent avec getStageContent : une
// carte < 4 quêtes n'a pas d'image nv1/nv2, mais peut avoir atteint nv2 via
// une décompte de quêtes différent du nombre d'images générées.
function getStageImageUrl(card: Card, stage: CardStage): string | null {
  if (stage === 'nv2') return card.image_url_nv2 ?? card.image_url_nv1 ?? card.image_url_base ?? null;
  if (stage === 'nv1') return card.image_url_nv1 ?? card.image_url_base ?? null;
  return card.image_url_base ?? null;
}

function getStageContent(card: Card, stage: CardStage): { name: string; lore: string } {
  switch (stage) {
    case 'nv2':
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
  richEffects = false,
}: CardBaseProps) {
  const typeColor = TYPE_COLORS[card.type];
  const progressPercent = questsTotal > 0
    ? Math.min(100, Math.round((questsCompleted / questsTotal) * 100))
    : 0;
  const { name, lore } = getStageContent(card, stage);

  const isHand     = card.status === 'HAND';
  const isDeck     = card.status === 'DECK';
  const isArchived = card.status === 'ARCHIVED';
  const shineTier      = getShineTier(card.rarity);
  const isHolo         = shineTier === 'holo';
  const isHoloSupreme  = shineTier === 'holo-supreme';
  const isClickable = isHand || isArchived;

  const cardStyle: CardStyle = {
    '--card-type-color': typeColor,
    '--progress-scale': `${progressPercent / 100}`,
  };

  const imageUrl = getStageImageUrl(card, stage);

  const [prevImageUrl, setPrevImageUrl] = useState<string | null>(null);
  const [flashing, setFlashing] = useState(false);
  const imageUrlRef = useRef(imageUrl);

  useEffect(() => {
    const previous = imageUrlRef.current;
    imageUrlRef.current = imageUrl;
    if (previous === imageUrl || previous === null) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    setPrevImageUrl(previous);
    setFlashing(true);
    const t = setTimeout(() => {
      setFlashing(false);
      setPrevImageUrl(null);
    }, EVOLUTION_FLASH_MS);
    return () => clearTimeout(t);
  }, [imageUrl]);

  const [pulsing, setPulsing] = useState(false);
  const pulseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const classNames = [
    styles.card,
    isHand         && styles.cardHand,
    isDeck         && styles.cardDeck,
    isArchived     && styles.cardArchived,
    isHolo         && styles.cardHolo,
    isHoloSupreme  && styles.cardHoloSupreme,
    (isHolo || isHoloSupreme) && styles.holoShimmer,
    richEffects && isHolo        && styles.richHolo,
    richEffects && isHoloSupreme && styles.richHoloSupreme,
    pulsing && styles.pulse,
    className,
  ].filter(Boolean).join(' ');

  function handleKeyDown(e: React.KeyboardEvent) {
    if (onClick && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      onClick();
    }
  }

  function handleClickPulse() {
    if (!richEffects || shineTier === 'none') return;
    setPulsing(true);
    if (pulseTimerRef.current) clearTimeout(pulseTimerRef.current);
    pulseTimerRef.current = setTimeout(() => setPulsing(false), 500);
  }

  function handleArticleClick() {
    handleClickPulse();
    if (isClickable) onClick?.();
  }

  // Holo Suprême (LR) only: pointer-driven tilt + foil highlight. Bypassed under
  // prefers-reduced-motion (spec requires a static fallback — aura without parallax).
  function handlePointerMove(e: React.PointerEvent<HTMLElement>) {
    if (!isHoloSupreme || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    e.currentTarget.style.setProperty('--tilt-x', `${((0.5 - py) * 14).toFixed(2)}deg`);
    e.currentTarget.style.setProperty('--tilt-y', `${((px - 0.5) * 14).toFixed(2)}deg`);
    e.currentTarget.style.setProperty('--foil-x', `${(px * 100).toFixed(1)}%`);
    e.currentTarget.style.setProperty('--foil-y', `${(py * 100).toFixed(1)}%`);
  }

  function handlePointerLeave(e: React.PointerEvent<HTMLElement>) {
    if (!isHoloSupreme) return;
    e.currentTarget.style.setProperty('--tilt-x', '0deg');
    e.currentTarget.style.setProperty('--tilt-y', '0deg');
    e.currentTarget.style.setProperty('--foil-x', '50%');
    e.currentTarget.style.setProperty('--foil-y', '50%');
  }

  return (
    <article
      style={cardStyle}
      data-status={card.status.toLowerCase()}
      data-stage={stage}
      data-rarity={card.rarity.toLowerCase()}
      data-shine={shineTier}
      className={classNames}
      onClick={handleArticleClick}
      role={isClickable && onClick ? 'button' : undefined}
      tabIndex={isClickable && onClick ? 0 : undefined}
      onKeyDown={isClickable ? handleKeyDown : undefined}
      onPointerMove={isHoloSupreme ? handlePointerMove : undefined}
      onPointerLeave={isHoloSupreme ? handlePointerLeave : undefined}
      aria-label={`${name} — ${TYPE_LABELS[card.type]}, ${card.rarity}, ${card.hp} HP`}
    >
      {/* Art zone */}
      <div
        className={[
          styles.artZone,
          flashing ? styles.evolutionFlash : '',
        ].filter(Boolean).join(' ')}
      >
        {flashing && prevImageUrl && (
          <img src={prevImageUrl} alt="" className={`${styles.artImage} ${styles.artImagePrev}`} />
        )}
        {imageUrl && (
          <img
            src={imageUrl}
            alt=""
            className={[styles.artImage, flashing ? styles.artImageEntering : ''].filter(Boolean).join(' ')}
          />
        )}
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
          className={[styles.progressFill, isHoloSupreme ? styles.progressHoloSupreme : ''].filter(Boolean).join(' ')}
        />
      </div>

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
