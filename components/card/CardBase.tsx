'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { Card, CardStage, CardType } from '@/types';
import { getShineTier } from '@/lib/card-evolution';
import { decorUrlFor } from '@/lib/card-decor';
import styles from './CardBase.module.css';

// Palette de types UNIQUE, identique en jour et en nuit (issue #185) : les
// valeurs vivent dans les jetons `--color-type-*` de app/globals.css, jamais ici.
// On n'expose que des références `var(--…)` : la carte et l'overlay de révélation
// lisent donc la même source, et un test de contraste (lib/__tests__/
// design-contrast.test.ts) vérifie chaque aplat contre son texte `-ink`.
// Un type colore un aplat, une bordure ou une lueur — jamais un texte posé sur
// le fond de l'interface ; le texte posé SUR l'aplat prend TYPE_INK_VAR.
export const TYPE_COLOR_VAR: Record<CardType, string> = {
  METAL:     'var(--color-type-metal)',
  EARTH:     'var(--color-type-earth)',
  PLANT:     'var(--color-type-plant)',
  FIRE:      'var(--color-type-fire)',
  WATER:     'var(--color-type-water)',
  LIGHTNING: 'var(--color-type-lightning)',
};

/** Jumeau `-ink` de chaque type : couleur du texte posé sur l'aplat de type. */
export const TYPE_INK_VAR: Record<CardType, string> = {
  METAL:     'var(--color-type-metal-ink)',
  EARTH:     'var(--color-type-earth-ink)',
  PLANT:     'var(--color-type-plant-ink)',
  FIRE:      'var(--color-type-fire-ink)',
  WATER:     'var(--color-type-water-ink)',
  LIGHTNING: 'var(--color-type-lightning-ink)',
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

// Chemin de silhouette pleine par type, réutilisé pour le motif tuilé SSR
// (masque du foil, entrée « --type-pattern » ci-dessous). PLANT n'est pas dans
// TYPE_ICON_PATHS (icône composite) — on reprend ici sa seule feuille pleine.
const TYPE_SILHOUETTE_PATHS: Record<CardType, string> = {
  ...TYPE_ICON_PATHS,
  PLANT: 'M20 4C10 4 4 10 4 20c10 0 16-6 16-16Z',
};

// Motif SSR « reverse holo » : le symbole du type tuilé en maillage diamant
// (deux instances décalées par tuile de 40 u.), en BLANC sur transparent —
// servi comme `mask-image` du foil métallisé (CardBase.module.css). Le canal
// alpha découpe le reflet : la brillance n'apparaît qu'À TRAVERS les symboles,
// jamais en aplat. Data-URI encodé une fois par type (bon marché au rendu).
function buildTypePatternUri(type: CardType): string {
  const d = TYPE_SILHOUETTE_PATHS[type];
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40">` +
    `<path d="${d}" fill="white" transform="translate(3 3) scale(0.58)"/>` +
    `<path d="${d}" fill="white" transform="translate(23 23) scale(0.58)"/>` +
    `</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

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
  '--card-type-ink'?: string;
  '--progress-scale'?: string;
  '--type-pattern'?: string;
  '--lr-stars-pos'?: string;
  '--lore-lines'?: number;
}

// Décalage déterministe du masque d'étoiles LR, dérivé de l'id de carte : chaque
// LR montre un arrangement d'étoiles différent (feedback : "que toutes les
// cartes LR ne se ressemblent pas"), stable au rerender/reload (pas de random
// runtime qui bougerait à chaque render). La tuile stars.webp fait 300px et se
// répète : un offset 0-300px sur chaque axe change le cadrage → autre motif.
function starsOffset(id: string): string {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  const x = h % 300;
  const y = Math.floor(h / 300) % 300;
  return `${x}px ${y}px`;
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
  /** Illustration attendue (poll en cours, voir PendingCardArt) : zone d'art en attente, reste de la carte intact. */
  artPending?: boolean;
}

// Repli progressif (nv2 → nv1 → base), cohérent avec getStageContent : une
// carte < 4 quêtes n'a pas d'image nv1/nv2, mais peut avoir atteint nv2 via
// une décompte de quêtes différent du nombre d'images générées.
//
// Issue #188 : le détourage est celui du stade DONT VIENT l'illustration
// retenue, jamais celui d'un autre stade (sinon une créature de base serait
// posée sur la fenêtre d'un nv2 dont l'image est celle du nv1).
type StageArt = { imageUrl: string | null; cutoutUrl: string | null };

function getStageArt(card: Card, stage: CardStage): StageArt {
  const chain: CardStage[] = stage === 'nv2' ? ['nv2', 'nv1', 'base'] : stage === 'nv1' ? ['nv1', 'base'] : ['base'];
  for (const s of chain) {
    const imageUrl = card[`image_url_${s}`];
    if (imageUrl != null) return { imageUrl, cutoutUrl: card[`cutout_url_${s}`] ?? null };
  }
  return { imageUrl: null, cutoutUrl: null };
}

// Une couche d'illustration : décor de type + créature détourée (issue #188)
// ou, en repli, l'illustration brute. Le conteneur porte l'animation
// d'évolution pour que décor et créature fondent ensemble.
function ArtLayer({
  art,
  decorUrl,
  showCutout,
  className,
  onFail,
}: {
  art: StageArt;
  decorUrl: string;
  showCutout: boolean;
  className?: string;
  onFail?: () => void;
}) {
  if (showCutout && art.cutoutUrl) {
    return (
      <div className={[styles.artLayer, className].filter(Boolean).join(' ')}>
        <img src={decorUrl} alt="" aria-hidden="true" className={styles.artDecor} onError={onFail} />
        <img src={art.cutoutUrl} alt="" className={styles.artCutout} onError={onFail} />
      </div>
    );
  }
  if (!art.imageUrl) return null;
  return <img src={art.imageUrl} alt="" className={[styles.artImage, className].filter(Boolean).join(' ')} />;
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
  artPending = false,
}: CardBaseProps) {
  const typeColor = TYPE_COLOR_VAR[card.type];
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
    '--card-type-ink': TYPE_INK_VAR[card.type],
    '--progress-scale': `${progressPercent / 100}`,
    // Motif tuilé du symbole de type — masque du foil SSR (reverse holo).
    // Posé pour tous, consommé uniquement par .richSatinSSR (rendu enrichi).
    ...(card.rarity === 'SSR' ? { '--type-pattern': buildTypePatternUri(card.type) } : {}),
    // Décalage aléatoire (déterministe) des étoiles LR — consommé par .lrStars.
    ...(card.rarity === 'LR' ? { '--lr-stars-pos': starsOffset(card.id) } : {}),
    // Grille (richEffects=false) : lore 3 lignes, inchangé. Rendu enrichi
    // (CardInspector/CardFullscreen, richEffects=true) : clampé à 2 lignes —
    // le sous-titre origin_title (issue #133) fait déborder le tiroir à 3.
    '--lore-lines': richEffects ? 2 : 3,
  };

  const { imageUrl, cutoutUrl } = getStageArt(card, stage);
  // Décor ou détourage en erreur (fichier absent, réseau) : repli sur
  // l'illustration brute. L'état retient l'URL en échec, donc il se remet
  // tout seul à zéro quand le détourage change (nouvelle illustration).
  const [failedCutoutUrl, setFailedCutoutUrl] = useState<string | null>(null);
  const showCutout = cutoutUrl !== null && failedCutoutUrl !== cutoutUrl;
  const decorUrl = decorUrlFor(card);
  // Clé du fondu d'évolution : ce qui est réellement affiché.
  const artKey = cutoutUrl ?? imageUrl;

  type PrevArt = { art: StageArt; showCutout: boolean };
  const [prevArt, setPrevArt] = useState<PrevArt | null>(null);
  const [flashing, setFlashing] = useState(false);
  const artRef = useRef<{ key: string | null } & PrevArt>({ key: artKey, art: { imageUrl, cutoutUrl }, showCutout });

  useEffect(() => {
    const previous = artRef.current;
    artRef.current = { key: artKey, art: { imageUrl, cutoutUrl }, showCutout };
    if (previous.key === artKey || previous.key === null) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    setPrevArt({ art: previous.art, showCutout: previous.showCutout });
    setFlashing(true);
    const t = setTimeout(() => {
      setFlashing(false);
      setPrevArt(null);
    }, EVOLUTION_FLASH_MS);
    return () => clearTimeout(t);
  }, [artKey, imageUrl, cutoutUrl, showCutout]);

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
      aria-label={`${name} — ${TYPE_LABELS[card.type]}, ${card.rarity}, ${card.hp} PV`}
    >
      {/* Art zone */}
      <div
        className={[
          styles.artZone,
          flashing ? styles.evolutionFlash : '',
          artPending && !imageUrl ? styles.artPending : '',
        ].filter(Boolean).join(' ')}
      >
        {artPending && !imageUrl && (
          <span className="sr-only" role="status" aria-label="Illustration en cours…" />
        )}
        {flashing && prevArt && (
          <ArtLayer art={prevArt.art} decorUrl={decorUrl} showCutout={prevArt.showCutout} className={styles.artImagePrev} />
        )}
        {imageUrl && (
          <ArtLayer
            art={{ imageUrl, cutoutUrl }}
            decorUrl={decorUrl}
            showCutout={showCutout}
            className={flashing ? styles.artImageEntering : undefined}
            onFail={() => setFailedCutoutUrl(cutoutUrl)}
          />
        )}
        <span className={styles.stageBadge} aria-hidden="true">
          {STAGE_LABELS[stage]}
        </span>
      </div>

      {/* Card content */}
      <div className={styles.content}>
        {/* Stat strip: PV — type — rarity */}
        <div className={styles.statStrip}>
          <span className={styles.hp}>{card.hp} PV</span>
          <span className={styles.typeBadge}>
            <TypeIcon />
            {TYPE_LABELS[card.type]}
          </span>
          <span className={styles.rarityBadge}>{card.rarity}</span>
        </div>

        {/* Name (stage-conditional) */}
        <h2 className={styles.cardName} title={name}>{name}</h2>

        {/* Titre du projet réel — repère pour ne pas perdre le fil entre le nom
            fantaisiste et le projet d'origine (issue #133). Absent sur les
            cartes créées avant la migration origin_title, pas de placeholder. */}
        {card.origin_title != null && (
          <p className={styles.cardOrigin} title={card.origin_title}>{card.origin_title}</p>
        )}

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

      {/* Étoiles jaunes LR (façon Shiny Vault Minccino) — en grille ET en rendu
          enrichi (feedback : ajoutées à la grille, les anciens coins dorés
          .lrGoldRing ayant été retirés). Dernier enfant du DOM → peint
          par-dessus tout. Position du motif randomisée par carte
          (--lr-stars-pos). */}
      {isHoloSupreme && <span className={styles.lrStars} aria-hidden="true" />}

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
