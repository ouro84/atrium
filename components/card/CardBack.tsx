// components/card/CardBack.tsx
// Dos de carte, niche retournée (issues #153 PR c puis #215 PR c) : il prend la matière du
// recto selon la rareté (pierre SR, acier SSR, argent UR, laque LR) et reprend l'arche en
// plein cintre du recto, gravée dans la matière : bourrelet et filet (SR, UR), chambranle
// de porte (SSR), rais guillochés autour de la statue (UR), double moulure d'or et clef de
// voûte (LR). Le logo Atrium se tient en bas-relief sur l'appui, au-dessus d'une tablette
// inscrite qui garde le lore des stades (logique #89 : un stade n'apparaît que s'il est
// atteignable, son texte que s'il est débloqué). Aucun pourpre. Objet physique : jetons
// fixes `card-*`, identique jour et nuit, aucune animation. Le composant remplit son parent
// (`position: absolute; inset: 0`) ; le retournement 3D et `aria-hidden` restent portés
// par le wrapper de l'inspecteur / du plein écran.
import { useId, type CSSProperties } from 'react';
import { STAGE_LABELS } from '@/components/card/CardBase';
import {
  BACK_BEAD,
  BACK_FILLET,
  BACK_INTERIOR,
  BACK_JAMB_BAND_R,
  BACK_JAMB_GROOVES_R,
  BACK_KEY,
  BACK_KEY_GEM,
  BACK_KEY_LIT,
  BACK_RAYS_MASK,
  BACK_SHADE_FRAME,
  backJamb,
} from '@/components/card/back-geometry';
import { isStageReachable, isStageUnlocked } from '@/lib/card-evolution';
import { texturePlacementStyle } from '@/lib/texture-placement';
import { LOGO_PATH, LOGO_VIEW_BOX } from '@/components/ui/logo-path';
import type { Card, CardRarity, CardStage } from '@/types';
import styles from './CardBack.module.css';

// `texturePlacementStyle` renvoie un Record de variables CSS : il ne s'assigne pas
// à CSSProperties sans cette extension (même patron que CardBase).
interface BackStyle extends CSSProperties {
  '--tex-x'?: string;
  '--tex-y'?: string;
  '--tex-scale'?: string;
  '--tex-rotate'?: string;
}

// Masque des rais UR : l'intérieur du cintre, fondu au centre (voir back-geometry.ts).
const RAYS_STYLE: CSSProperties = { maskImage: BACK_RAYS_MASK, WebkitMaskImage: BACK_RAYS_MASK };

const LOCKED_TEXT: Record<'nv1' | 'nv2', string> = {
  nv1: 'Verrouillé — atteins le niveau 1.',
  nv2: 'Verrouillé — atteins le niveau 2.',
};

interface CardBackProps {
  card: Pick<Card, 'id' | 'rarity' | 'lore_base' | 'lore_nv1' | 'lore_nv2'>;
  questsCompleted: number;
  questsTotal: number;
}

function loreFor(card: CardBackProps['card'], stage: CardStage): string {
  if (stage === 'nv1') return card.lore_nv1 ?? card.lore_base;
  if (stage === 'nv2') return card.lore_nv2 ?? card.lore_nv1 ?? card.lore_base;
  return card.lore_base;
}

// Ligne gravée : une lèvre claire décalée vers le bas-droite, puis le sillon (même tracé).
function Groove({ d, kind }: { d: string; kind: 'bead' | 'fillet' | 'jamb' }) {
  return (
    <>
      <path d={d} className={`${styles.grooveHi} ${styles[kind]}`} transform="translate(0.3 0.35)" />
      <path d={d} className={`${styles.groove} ${styles[kind]}`} />
    </>
  );
}

// Arche du dos, en unités du viewBox 100 × 140 (= cqi). Les ids des defs sortent d'un seul
// `useId()` suffixé : plusieurs dos sont à l'écran en même temps (card-lab, inspecteur et
// plein écran), et chaque `url(#…)` doit pointer vers un id du MÊME dos.
function BackArch({ rarity }: { rarity: CardRarity }) {
  const uid = useId();
  const clipId = `${uid}-in`;
  const blurId = `${uid}-blur`;
  const goldId = `${uid}-gold`;
  const keyId = `${uid}-key`;
  const gold = `url(#${goldId})`;

  return (
    <svg
      className={styles.arch}
      data-part="arch"
      viewBox="0 0 100 140"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <clipPath id={clipId}>
          <path d={BACK_INTERIOR} />
        </clipPath>
        <filter id={blurId} x="-10%" y="-10%" width="120%" height="120%">
          <feGaussianBlur stdDeviation="0.9" />
        </filter>
        {rarity === 'LR' && (
          <>
            <linearGradient id={goldId} gradientUnits="userSpaceOnUse" x1={10} y1={4} x2={90} y2={134}>
              <stop offset={0} className={styles.archGold0} />
              <stop offset={0.3} className={styles.archGold1} />
              <stop offset={0.62} className={styles.archGold2} />
              <stop offset={1} className={styles.archGold1} />
            </linearGradient>
            <mask
              id={keyId}
              maskUnits="userSpaceOnUse"
              x={0}
              y={0}
              width={100}
              height={140}
              className={styles.keyMask}
            >
              <rect width={100} height={140} className={styles.keyMaskKeep} />
              <path d={BACK_KEY} className={styles.keyMaskCut} />
            </mask>
          </>
        )}
      </defs>

      {/* Creux de la niche : ombre portée par l'arête haut-gauche, liseré clair en bas à droite. */}
      <g clipPath={`url(#${clipId})`}>
        <path d={BACK_INTERIOR} className={styles.floor} />
        <path
          d={`${BACK_SHADE_FRAME} ${BACK_INTERIOR}`}
          transform="translate(1.1 1.4)"
          fillRule="evenodd"
          className={styles.shade}
          filter={`url(#${blurId})`}
        />
        <path
          d={`${BACK_SHADE_FRAME} ${BACK_INTERIOR}`}
          transform="translate(-0.5 -0.6)"
          fillRule="evenodd"
          className={styles.lit}
        />
      </g>

      {/* L'appui n'est pas dans le SVG : c'est l'arête haute (border-top) de .cartouche. */}
      {rarity === 'SSR' && (
        <>
          <path d={backJamb(BACK_JAMB_BAND_R)} className={styles.jambBand} />
          {BACK_JAMB_GROOVES_R.map(r => (
            <Groove key={r} d={backJamb(r)} kind="jamb" />
          ))}
        </>
      )}

      {rarity === 'LR' ? (
        <>
          <g mask={`url(#${keyId})`}>
            <path d={BACK_FILLET} className={`${styles.bed} ${styles.filletW}`} />
            <path d={BACK_BEAD} className={`${styles.bed} ${styles.beadW}`} />
            <path d={BACK_FILLET} className={`${styles.goldLine} ${styles.filletW}`} stroke={gold} />
            <path d={BACK_BEAD} className={`${styles.goldLine} ${styles.beadW}`} stroke={gold} />
          </g>
          <path d={BACK_KEY} className={styles.key} stroke={gold} />
          <path d={BACK_KEY_GEM} className={styles.gem} fill={gold} />
          <path d={BACK_KEY_LIT} className={styles.keyLit} />
        </>
      ) : (
        <>
          {rarity !== 'SSR' && <Groove d={BACK_FILLET} kind="fillet" />}
          <Groove d={BACK_BEAD} kind="bead" />
        </>
      )}
    </svg>
  );
}

export function CardBack({ card, questsCompleted, questsTotal }: CardBackProps) {
  const goldGradientId = useId();
  const isLacquer = card.rarity === 'LR';
  // Même veinage / brossage que le recto de la carte (placement tiré de son id).
  const backStyle: BackStyle = texturePlacementStyle(card.id);
  const stages: CardStage[] = (['base', 'nv1', 'nv2'] as const).filter(
    s => s === 'base' || isStageReachable(s, questsTotal),
  );

  return (
    <div className={styles.back} data-testid="card-back" style={backStyle}>
      <div
        className={`${styles.plate} ${styles[`rar${card.rarity}`]}`}
        data-part="plate"
        data-rarity={card.rarity}
      >
        <BackArch rarity={card.rarity} />
        {card.rarity === 'UR' && <span className={styles.rays} style={RAYS_STYLE} aria-hidden="true" />}
        <div className={styles.crest}>
          <svg
            className={isLacquer ? `${styles.logo} ${styles.logoGold}` : styles.logo}
            data-part="logo"
            viewBox={LOGO_VIEW_BOX}
            aria-hidden="true"
            focusable="false"
          >
            {isLacquer && (
              <defs>
                <linearGradient id={goldGradientId} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0" className={styles.goldStop0} />
                  <stop offset="0.35" className={styles.goldStop1} />
                  <stop offset="0.6" className={styles.goldStop2} />
                  <stop offset="1" className={styles.goldStop3} />
                </linearGradient>
              </defs>
            )}
            <path d={LOGO_PATH} fill={isLacquer ? `url(#${goldGradientId})` : 'currentColor'} />
          </svg>
          <span className={styles.wordmark} data-part="wordmark" aria-hidden="true">ATRIUM</span>
        </div>
        <div className={styles.cartouche} data-part="cartouche">
          {stages.map(stage => {
            const unlocked = stage === 'base' || isStageUnlocked(stage, questsCompleted);
            return (
              <section key={stage} className={styles.stage}>
                <span className={styles.label} data-part="label">{STAGE_LABELS[stage]}</span>
                <p className={unlocked ? styles.lore : `${styles.lore} ${styles.locked}`} data-part="lore">
                  {unlocked ? loreFor(card, stage) : LOCKED_TEXT[stage as 'nv1' | 'nv2']}
                </p>
              </section>
            );
          })}
        </div>
        {isLacquer && <span className={styles.keyGlow} data-part="keyGlow" aria-hidden="true" />}
      </div>
    </div>
  );
}
