'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { Card, CardStage, CardType } from '@/types';
import { getShineTier } from '@/lib/card-evolution';
import styles from './CardBase.module.css';

// Écart de hue min. 36° entre deux types voisins, EARTH éloigné de `gold` en
// chroma (pas seulement en hue) pour ne jamais lire comme un liseré doré.
// Toutes ≥ 4.5:1 (AA) sur void/surface. LIGHTNING repositionné en violet-magenta
// (h330) — le premier essai en jaune-vert (h116) lisait comme un "vert bizarre"
// (feedback) : un jaune assez sombre pour l'AA sur fond quasi-blanc dérive
// immanquablement vers l'olive, jamais vers un vrai jaune électrique. Le violet
// évite ce piège de contraste, tout en restant à bonne distance de `primary`
// (h278, Δ52°) pour ne jamais lire comme le violet UI de l'app.
export const TYPE_COLORS: Record<CardType, string> = {
  METAL:     'oklch(0.4 0.035 250)',
  EARTH:     'oklch(0.4 0.1 75)',
  PLANT:     'oklch(0.38 0.165 152)',
  FIRE:      'oklch(0.42 0.205 22)',
  // h200 lisait trop vert/teal (feedback) — repoussé vers h235, un bleu plus
  // franc. Chroma de METAL (h250) trop faible (0.035, quasi gris) pour qu'un
  // écart de hue réduit avec l'eau crée une vraie confusion perceptuelle.
  WATER:     'oklch(0.38 0.155 235)',
  LIGHTNING: 'oklch(0.44 0.19 330)',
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

// Renfort visuel de la couleur de type — décoratif uniquement (aria-hidden),
// TYPE_LABELS reste le seul porteur d'accessibilité. Silhouettes PLEINES
// (fill, pas stroke) : un tracé fin (2.4px) sur une forme détaillée devient
// illisible à 10-11px (feedback — feu/métal méconnaissables) ; une silhouette
// simple remplie garde sa forme reconnaissable à cette taille.
const TYPE_ICON_PATHS: Record<Exclude<CardType, 'PLANT'>, string> = {
  // Bouclier (armure/matière dure).
  METAL:     'M12 2 4 5v6c0 5 3.5 9 8 11 4.5-2 8-6 8-11V5Z',
  // Montagne à 2 sommets.
  EARTH:     'M3 18 9 7l4 6 3-4 5 9Z',
  // Flamme (silhouette classique en goutte).
  FIRE:      'M12 2C9 6 6 9 6 13a6 6 0 1 0 12 0c0-2-1-3.5-2.2-4.8.2 1.8-.6 3-1.8 3.8.6-3-.6-6.5-2-10Z',
  // Goutte.
  WATER:     'M12 2C8 8 4 12.5 4 16a8 8 0 1 0 16 0c0-3.5-4-8-8-14Z',
  // Éclair.
  LIGHTNING: 'M13 2 4 14h6l-1 8 9-12h-6l1-8Z',
};

// Feuille : silhouette pleine + une nervure tracée (seule icône à mélanger
// fill et un trait fin — la nervure seule ne se lit pas sans le contour).
const PLANT_ICON = () => (
  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M20 4C10 4 4 10 4 20c10 0 16-6 16-16Z" fill="currentColor" />
    <path d="M8 16c2-3 5-6 9-8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" opacity="0.6" />
  </svg>
);

export const TYPE_ICONS: Record<CardType, () => React.JSX.Element> = {
  ...(Object.fromEntries(
    (Object.keys(TYPE_ICON_PATHS) as Exclude<CardType, 'PLANT'>[]).map(type => [
      type,
      () => (
        <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d={TYPE_ICON_PATHS[type]} />
        </svg>
      ),
    ])
  ) as Record<CardType, () => React.JSX.Element>),
  PLANT: PLANT_ICON,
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
  const TypeIcon = TYPE_ICONS[card.type];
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
    card.rarity === 'SR'  && styles.cardMatteSR,
    card.rarity === 'SSR' && styles.cardSatinSSR,
    isHolo         && styles.cardHolo,
    isHoloSupreme  && styles.cardHoloSupreme,
    // Le sweep ambiant automatique (::after, mix-blend-mode: overlay, PAR-DESSUS
    // tout y compris le texte) n'a de sens qu'en grille, où aucun tilt réel
    // n'est disponible. En richEffects (CardInspector), il se cumulait avec le
    // nouveau reflet piloté par le tilt (.richHolo/.richHoloSupreme::before) —
    // deux calques de blend-mode colorés superposés rendaient le nom/les badges
    // illisibles (texte teinté). Le tilt réel remplace le sweep automatique,
    // il ne s'ajoute pas à lui.
    (isHolo || isHoloSupreme) && !richEffects && styles.holoShimmer,
    richEffects && isHolo               && styles.richHolo,
    richEffects && isHoloSupreme        && styles.richHoloSupreme,
    richEffects && card.rarity === 'SSR' && styles.richSatinSSR,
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
        {/* SSR "reverse holo" : le symbole du type en filigrane dans le cadre,
            façon vraie carte reverse holo — décoratif, TYPE_LABELS reste le
            seul porteur d'accessibilité. */}
        {card.rarity === 'SSR' && (
          <div className={styles.ssrWatermark} aria-hidden="true">
            <TypeIcon />
          </div>
        )}
        {/* Stat strip: HP — type — rarity */}
        <div className={styles.statStrip}>
          <span className={styles.hp}>{card.hp} HP</span>
          <span className={styles.typeBadge}>
            <TypeIcon />
            {TYPE_LABELS[card.type]}
          </span>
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

      {/* Liseré or LR — distingue LR de UR au repos en grille, indépendant de
          l'animation du sweep (élément dédié : un box-shadow inset sur .card
          serait peint sous artZone/content, invisible ; ici, dernier enfant du
          DOM, il peint par-dessus tout, comme .holoShimmer::after). Réservé à
          la grille (!richEffects) : dans CardInspector, le rendu enrichi
          (.richHoloSupreme, reflet arc-en-ciel piloté par le tilt) porte déjà
          seul la distinction LR — un second liseré par-dessus ferait doublon. */}
      {isHoloSupreme && !richEffects && <span className={styles.lrGoldRing} aria-hidden="true" />}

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
