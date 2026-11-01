'use client';

import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import type { Card, CardStage, CardType } from '@/types';
import { getShineTier } from '@/lib/card-evolution';
import { decorUrlFor } from '@/lib/card-decor';
import { CARD_IMAGE_SIZES, LR_RAW_ART_FACTOR, UR_RAW_ART_FACTOR, scaleSizes } from '@/lib/card-image-sizes';
import { TYPE_LABELS } from '@/lib/card-types';
import { texturePlacementStyle } from '@/lib/texture-placement';
import type { HoloMode } from '@/lib/holo-motion';
import { useHoloMotion } from './useHoloMotion';
import { CardImage } from './CardImage';
import {
  NICHE_ARCH,
  NICHE_EDGE_IN,
  NICHE_EDGE_OUT,
  KEY_MASK_URL,
  NICHE_EXTRADOS_LR,
  NICHE_EXTRADOS_UR,
  NICHE_FILLET,
  NICHE_GRADIENT,
  NICHE_KEY,
  NICHE_KEY_GEM,
  NICHE_MASK_URL_LR,
  NICHE_MASK_URL_UR,
  NICHE_VIEW_BOX,
} from './niche-geometry';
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

// Défini dans lib/card-types.ts (logique pure sans composant client), réexporté ici.
export { TYPE_LABELS };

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
  '--card-type-ink'?: string;
  '--progress-scale'?: string;
  '--lore-lines'?: number;
  /** Masque de FORME de la moulure (famille de niches, #215) : découpe le calque `.nicheLit`. */
  '--niche-mask'?: string;
  /** Masque de FORME de la clef de voûte LR : découpe `.lrKeyLit`. */
  '--lr-key-mask'?: string;
}

export interface CardBaseProps {
  card: Card;
  questsCompleted: number;
  questsTotal: number;
  stage: CardStage;
  onClick?: () => void;
  className?: string;
  /**
   * Holo (issue #153) : `static` (défaut, grille : reflet figé, aucune écoute ni animation),
   * `demo` (une démonstration, reveal), `demo-repeat` (aperçu de l'inspecteur : toutes les
   * 10 s), `interactive` (plein écran : le reflet suit le pointeur). Tout mode autre que
   * `static` clampe aussi le lore à 2 lignes (le sous-titre d'origine déborde à 3, issue #133).
   */
  holo?: HoloMode;
  /** Suspend la démonstration (carte retournée, plein écran ouvert…) ; pose `data-holo-paused`. */
  holoPaused?: boolean;
  /** Illustration attendue (poll en cours, voir PendingCardArt) : zone d'art en attente, reste de la carte intact. */
  artPending?: boolean;
  /**
   * `sizes` des images (issue #154) : largeur CSS maximale de la carte dans son écran, un preset de
   * `CARD_IMAGE_SIZES` (lib/card-image-sizes.ts). Défaut : `CARD_IMAGE_SIZES.default`.
   */
  imageSizes?: string;
  /** Carte visible dès l'arrivée sur l'écran : ses images ne sont pas lazy (défaut `false`). */
  imagePriority?: boolean;
  /**
   * Illustrations et détourages en URL brute, sans optimiseur (défaut `false`). Le reveal de l'Atelier
   * précharge et décode l'URL brute : il doit afficher cette même ressource.
   */
  imageUnoptimized?: boolean;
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
// d'évolution pour que décor et créature fondent ensemble. `cutoutInWindow` à `false` (LR, #215) :
// la créature est posée hors de la fenêtre (statue en frame break), la couche ne rend que le décor.
function ArtLayer({
  art,
  decorUrl,
  showCutout,
  cutoutInWindow = true,
  className,
  onFail,
  sizes,
  rawSizes,
  priority,
  unoptimized,
}: {
  art: StageArt;
  decorUrl: string;
  showCutout: boolean;
  cutoutInWindow?: boolean;
  className?: string;
  onFail?: () => void;
  sizes: string;
  /** `sizes` de l'illustration BRUTE : plus large que la carte en full art (voir `rawArtSizes`). */
  rawSizes: string;
  priority: boolean;
  unoptimized: boolean;
}) {
  if (showCutout && art.cutoutUrl) {
    return (
      <div className={[styles.artLayer, className].filter(Boolean).join(' ')}>
        <CardImage src={decorUrl} kind="decor" sizes={sizes} priority={priority} aria-hidden className={styles.artDecor} onError={onFail} />
        {cutoutInWindow && (
          <CardImage src={art.cutoutUrl} kind="art" sizes={sizes} unoptimized={unoptimized} priority={priority} className={styles.artCutout} onError={onFail} />
        )}
      </div>
    );
  }
  if (!art.imageUrl) return null;
  return (
    <CardImage
      src={art.imageUrl}
      kind="art"
      sizes={rawSizes}
      unoptimized={unoptimized}
      priority={priority}
      className={[styles.artImage, className].filter(Boolean).join(' ')}
    />
  );
}

// Dégradé de la moulure (lumière en haut à gauche, ombre en bas à droite). `stop-color` en attribut
// ne lit pas `var()` : les arrêts passent par des classes `<prefix>Stop0|1|2`.
function NicheGradient({ id, prefix }: { id: string; prefix: 'ur' | 'lr' }) {
  return (
    <linearGradient
      id={id}
      gradientUnits="userSpaceOnUse"
      x1={NICHE_GRADIENT.x1}
      y1={NICHE_GRADIENT.y1}
      x2={NICHE_GRADIENT.x2}
      y2={NICHE_GRADIENT.y2}
    >
      {NICHE_GRADIENT.stops.map(([offset, stop], i) => (
        <stop key={i} offset={offset} className={styles[`${prefix}Stop${stop}`]} />
      ))}
    </linearGradient>
  );
}

export function getStageContent(card: Card, stage: CardStage): { name: string; lore: string } {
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
  holo = 'static',
  holoPaused = false,
  artPending = false,
  imageSizes = CARD_IMAGE_SIZES.default,
  imagePriority = false,
  imageUnoptimized = false,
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
  const shineTier  = getShineTier(card.rarity);
  const isUR       = card.rarity === 'UR';
  const isLR       = card.rarity === 'LR';
  const isFull     = isUR || isLR;
  // `sizes` de l'illustration brute : en UR/LR elle est calée sur la hauteur de la fenêtre (cover) et dépasse
  // la carte (x 1,65 / x 1,88) ; partout ailleurs elle fait la largeur de la carte.
  const rawArtSizes = isLR
    ? scaleSizes(imageSizes, LR_RAW_ART_FACTOR)
    : isUR
      ? scaleSizes(imageSizes, UR_RAW_ART_FACTOR)
      : imageSizes;
  const isClickable = isHand || isArchived;
  // Carte prise en main (inspecteur, reveal, plein écran) : les calques d'effet LR ne sont montés qu'ici.
  const live       = holo !== 'static';
  const stageIndex = stage === 'nv2' ? 2 : stage === 'nv1' ? 1 : 0;
  // Un seul dégradé de moulure par carte (UR ou LR) : id unique, sinon deux cartes d'une même page
  // se prêteraient leur dégradé.
  const nicheGradientId = useId();

  const cardStyle: CardStyle = {
    '--card-type-color': typeColor,
    '--card-type-ink': TYPE_INK_VAR[card.type],
    '--progress-scale': `${progressPercent / 100}`,
    // Veinage / brossage propre à la carte (position, échelle, rotation de la
    // texture tirées de l'id) : deux cartes de même rareté ne se ressemblent pas.
    ...texturePlacementStyle(card.id),
    // Grille (holo statique) : lore 3 lignes, inchangé. Holo vivant (inspecteur,
    // plein écran, reveal) : clampé à 2 lignes — le sous-titre origin_title
    // (issue #133) fait déborder le tiroir à 3.
    '--lore-lines': holo === 'static' ? 3 : 2,
    ...(isUR ? { '--niche-mask': NICHE_MASK_URL_UR } : {}),
    ...(isLR ? { '--niche-mask': NICHE_MASK_URL_LR, '--lr-key-mask': KEY_MASK_URL } : {}),
  };

  // Le holo n'écrit que des variables CSS sur l'article. SR n'a pas de reflet coloré :
  // seul le plein écran lui donne un glare doux. Les gestionnaires de pointeur ne
  // sont renvoyés qu'en `interactive`.
  const articleRef = useRef<HTMLElement>(null);
  const holoHandlers = useHoloMotion(articleRef, holo, {
    paused: holoPaused,
    enabled: card.rarity !== 'SR' || holo === 'interactive',
  });

  const { imageUrl, cutoutUrl } = getStageArt(card, stage);
  // Décor ou détourage en erreur (fichier absent, réseau) : repli sur
  // l'illustration brute. L'état retient l'URL en échec, donc il se remet
  // tout seul à zéro quand le détourage change (nouvelle illustration).
  const [failedCutoutUrl, setFailedCutoutUrl] = useState<string | null>(null);
  const showCutout = cutoutUrl !== null && failedCutoutUrl !== cutoutUrl;
  // LR (#215) : la créature détourée est une statue hors de la fenêtre (une seule image détourée).
  const statueUrl = isLR && showCutout ? cutoutUrl : null;
  const decorUrl = decorUrlFor(card);
  // Clé du fondu d'évolution : ce qui est réellement affiché.
  const artKey = cutoutUrl ?? imageUrl;

  type PrevArt = { art: StageArt; showCutout: boolean };
  const [prevArt, setPrevArt] = useState<PrevArt | null>(null);
  const [flashing, setFlashing] = useState(false);
  const artRef = useRef<{ key: string | null } & PrevArt>({ key: artKey, art: { imageUrl, cutoutUrl }, showCutout });
  // LR : la statue sortante fond pendant le flash d'évolution, comme le décor (#215).
  const prevStatueUrl = isLR && flashing && prevArt?.showCutout ? prevArt.art.cutoutUrl : null;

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

  const classNames = [
    styles.card,
    isFull ? styles.layoutFull : styles.layoutStd,
    styles[`rar${card.rarity}`],
    isHand     && styles.statusHand,
    isDeck     && styles.statusDeck,
    isArchived && styles.statusArchived,
    holo === 'static' ? styles.holoStatic : styles.holoLive,
    holo === 'interactive' && styles.holoInteractive,
    statueUrl && styles.lrHasStatue,
    className,
  ].filter(Boolean).join(' ');


  function handleKeyDown(e: React.KeyboardEvent) {
    if (onClick && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      onClick();
    }
  }

  function handleArticleClick() {
    if (isClickable) onClick?.();
  }


  return (
    <article
      ref={articleRef}
      style={cardStyle}
      data-status={card.status.toLowerCase()}
      data-stage={stage}
      data-rarity={card.rarity.toLowerCase()}
      data-shine={shineTier}
      data-holo-paused={holoPaused ? 'true' : undefined}
      className={classNames}
      {...holoHandlers}
      onClick={handleArticleClick}
      role={isClickable && onClick ? 'button' : undefined}
      tabIndex={isClickable && onClick ? 0 : undefined}
      onKeyDown={isClickable ? handleKeyDown : undefined}
      aria-label={`${name} — ${TYPE_LABELS[card.type]}, ${card.rarity}, ${card.hp} PV`}
    >
      {/* Calques absolus empilés (gabarit TCG, #153). Ordre = contrat avec les PR b/c. */}
      <div className={styles.face}>
        <div className={styles.mat}>
          {/* UR : barre de lumière du soleillé, puis rayons qui s'allument dedans (décor). */}
          {isUR && (
            <>
              <span className={styles.urSun} aria-hidden="true" />
              <span className={styles.urRays} aria-hidden="true" />
            </>
          )}
        </div>

        {/* Fenêtre d'illustration */}
        <div
          className={[
            styles.win,
            flashing ? styles.evolutionFlash : '',
            artPending && !imageUrl ? styles.artPending : '',
          ].filter(Boolean).join(' ')}
        >
          {artPending && !imageUrl && (
            <span className="sr-only" role="status" aria-label="Illustration en cours…" />
          )}
          {flashing && prevArt && (
            <ArtLayer
              art={prevArt.art}
              decorUrl={decorUrl}
              showCutout={prevArt.showCutout}
              cutoutInWindow={!isLR}
              className={styles.artImagePrev}
              sizes={imageSizes}
              rawSizes={rawArtSizes}
              unoptimized={imageUnoptimized}
              priority={imagePriority}
            />
          )}
          {imageUrl && (
            <ArtLayer
              art={{ imageUrl, cutoutUrl }}
              decorUrl={decorUrl}
              showCutout={showCutout}
              cutoutInWindow={!isLR}
              className={flashing ? styles.artImageEntering : undefined}
              onFail={() => setFailedCutoutUrl(cutoutUrl)}
              sizes={imageSizes}
              rawSizes={rawArtSizes}
              unoptimized={imageUnoptimized}
              priority={imagePriority}
            />
          )}
        </div>

        {/* Famille de niches : moulure et tablette de l'alcôve SR / SSR (CSS pur). */}
        {!isFull && <span className={styles.niche} aria-hidden="true" />}

        {/* UR : porte d'argent (moulure, filet, extrados, arêtes) et éclat de moulure. */}
        {isUR && (
          <>
            <svg
              className={styles.urNiche}
              viewBox={NICHE_VIEW_BOX}
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <defs>
                <NicheGradient id={nicheGradientId} prefix="ur" />
              </defs>
              <path d={NICHE_EXTRADOS_UR} className={styles.urExtrados} />
              <path d={NICHE_FILLET} className={styles.urFillet} stroke={`url(#${nicheGradientId})`} />
              <path d={NICHE_ARCH} className={styles.urBead} stroke={`url(#${nicheGradientId})`} />
              <path d={NICHE_EDGE_OUT} className={styles.urEdge} />
              <path d={NICHE_EDGE_IN} className={styles.urEdge} />
            </svg>
            <span className={styles.nicheLit} aria-hidden="true" />
          </>
        )}

        {/* LR : rai de l'oculus, laque et or (moulure, filet, extrados, clef de voûte), éclat de moulure,
            clef allumée, puis la statue hors de la fenêtre. Ordre = contrat avec la PR b. */}
        {isLR && (
          <>
            <span className={styles.lrBeam} aria-hidden="true">
              <span className={styles.lrRay} />
            </span>
            <svg
              className={styles.lrNiche}
              viewBox={NICHE_VIEW_BOX}
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <defs>
                <NicheGradient id={nicheGradientId} prefix="lr" />
              </defs>
              <path d={NICHE_EXTRADOS_LR} className={styles.lrExtrados} />
              <path d={NICHE_FILLET} className={styles.lrFillet} stroke={`url(#${nicheGradientId})`} />
              <path d={NICHE_ARCH} className={styles.lrBead} stroke={`url(#${nicheGradientId})`} />
              <path d={NICHE_KEY} className={styles.lrKey} stroke={`url(#${nicheGradientId})`} />
              <path d={NICHE_KEY_GEM} className={styles.lrKeyGem} fill={`url(#${nicheGradientId})`} />
            </svg>
            <span className={styles.nicheLit} aria-hidden="true" />
            {/* Prise en main seulement : halo de l'or poli, voile de la salle (avec son rai, sous la
                statue) et copies de la statue (ombre, éclairée). Jamais en grille : une seule image. */}
            {live && <span className={styles.lrBloom} aria-hidden="true" />}
            <span className={styles.lrKeyLit} aria-hidden="true" />
            {live && statueUrl && (
              <span className={styles.lrHaze} aria-hidden="true">
                <span className={styles.lrRay} />
              </span>
            )}
            {(statueUrl || prevStatueUrl) && (
              <span className={styles.lrStatueFrame} aria-hidden="true">
                {/* Évolution : l'ancienne statue fond avec l'ancien décor (mêmes classes que la fenêtre),
                    sans copies ni repli. */}
                {prevStatueUrl && (
                  <span className={`${styles.lrStatueWrap} ${styles.artImagePrev}`}>
                    <CardImage className={styles.lrStatue} src={prevStatueUrl} kind="art" sizes={imageSizes} unoptimized={imageUnoptimized} priority={imagePriority} />
                  </span>
                )}
                {statueUrl && (
                  <span className={[styles.lrStatueWrap, flashing ? styles.artImageEntering : ''].filter(Boolean).join(' ')}>
                    <CardImage
                      className={styles.lrStatue}
                      src={statueUrl}
                      kind="art"
                      sizes={imageSizes}
                      unoptimized={imageUnoptimized}
                      priority={imagePriority}
                      onError={() => setFailedCutoutUrl(cutoutUrl)}
                    />
                    {/* Copies : même URL (donc même variante optimisée, un seul téléchargement), sans onError. */}
                    {live && (
                      <CardImage className={styles.lrStatueShade} src={statueUrl} kind="art" sizes={imageSizes} unoptimized={imageUnoptimized} priority={imagePriority} />
                    )}
                    {live && (
                      <span className={styles.lrLitMover}>
                        <span className={styles.lrLitPivot}>
                          <CardImage className={styles.lrStatueLit} src={statueUrl} kind="art" sizes={imageSizes} unoptimized={imageUnoptimized} priority={imagePriority} />
                        </span>
                      </span>
                    )}
                  </span>
                )}
              </span>
            )}
          </>
        )}

        {/* Calque holo : reverse holo SSR, relighting du décor LR ; SR : masqué en CSS ; jamais en UR. */}
        {!isUR && (
          <div className={styles.shine} aria-hidden="true">
            {isLR && <span className={styles.lrRay} />}
          </div>
        )}

        {isFull && <div className={styles.plaque} aria-hidden="true" />}

        <div className={styles.title}>
          <h2 className={styles.name} title={name}>{name}</h2>
          <span className={styles.pv}>
            <small>PV</small>
            {card.hp}
          </span>
        </div>

        {/* Titre du projet réel — repère pour ne pas perdre le fil entre le nom
            fantaisiste et le projet d'origine (issue #133). Absent sur les
            cartes créées avant la migration origin_title, pas de placeholder. */}
        {card.origin_title != null && (
          <p className={styles.origin} title={card.origin_title}>{card.origin_title}</p>
        )}

        <div className={styles.foot}>
          <div className={styles.strip}>
            <span className={styles.typeChip}>
              <TypeIcon />
              {TYPE_LABELS[card.type]}
            </span>
            <span className={styles.stages} aria-hidden="true">
              {[0, 1, 2].map(i => (
                <i key={i} data-on={i <= stageIndex ? 'true' : 'false'} />
              ))}
            </span>
          </div>

          <div className={styles.attacks} aria-label="Attaques">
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

          <p className={styles.lore}>{lore}</p>

          <div
            className={[styles.progressTrack, isArchived ? styles.srOnlyTrack : ''].filter(Boolean).join(' ')}
            role="progressbar"
            aria-valuenow={progressPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`Progression : ${questsCompleted}/${questsTotal} quêtes`}
          >
            <div className={styles.progressFill} />
          </div>

          {isArchived && (
            <span className={styles.seal}>
              <LaurelBranch />
              <span className={styles.sealText}>Achevée</span>
              <LaurelBranch mirrored />
            </span>
          )}
        </div>

        {isDeck && <span className={styles.glass} aria-hidden="true" />}

        {/* Reflet dynamique : seul calque au-dessus des textes, en fusion douce. Absent en grille. */}
        <div className={styles.glare} aria-hidden="true" />
      </div>
    </article>
  );
}

// Deux branches de laurier encadrent le sceau « Achevée » (carte ARCHIVED).
// Décoratives : le texte du sceau porte le sens, le progressbar reste dans le DOM.
function LaurelBranch({ mirrored = false }: { mirrored?: boolean }) {
  return (
    <svg
      className={styles.laurel}
      viewBox="0 0 16 32"
      fill="currentColor"
      aria-hidden="true"
      style={mirrored ? { transform: 'scaleX(-1)' } : undefined}
    >
      <path d="M12 31C5 26 2 17 3 4" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
      <ellipse cx="6.6" cy="6" rx="2" ry="4" transform="rotate(-24 6.6 6)" />
      <ellipse cx="3" cy="12" rx="2" ry="4" transform="rotate(-62 3 12)" />
      <ellipse cx="7" cy="14.5" rx="2" ry="4" transform="rotate(14 7 14.5)" />
      <ellipse cx="3.8" cy="20.5" rx="2" ry="4" transform="rotate(-52 3.8 20.5)" />
      <ellipse cx="8.4" cy="22.5" rx="2" ry="4" transform="rotate(26 8.4 22.5)" />
      <ellipse cx="7.2" cy="28" rx="2" ry="3.6" transform="rotate(-40 7.2 28)" />
    </svg>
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
