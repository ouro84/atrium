'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { CardBase } from '@/components/card/CardBase';
import cardStyles from '@/components/card/CardBase.module.css';
import { getStage } from '@/lib/card-evolution';
import { createRevealCycle } from './reveal-messages';
import { useCardImagePoll } from '@/components/card/useCardImagePoll';
import type { CardRarity, CardType } from '@/types';
import styles from './RevealOverlay.module.css';

export const MESSAGE_STEP_MIN_MS = 3000;
export const MESSAGE_STEP_MAX_MS = 4000;
export const SKELETON_AT_MS = 3000;
export const BANNER_AT_MS = 13000;
// Doit couvrir la durée de l'animation du bandeau de rareté (bannerImpact,
// RevealOverlay.module.css) : sinon le flip démarre pendant que le bandeau
// est encore géant à l'écran et le cache visuellement (issue #125, feedback).
export const FLIP_MS = 1300;

export type GenerateResponse =
  | { cardId: string; status: 'HAND' | 'DECK' }
  | { error: string };

type Phase = 'sequence' | 'reveal';

// Variante "néon" de TYPE_COLORS (CardBase), réservée aux effets lumineux sur
// fond sombre de l'overlay (aura + glow du bandeau de rareté). TYPE_COLORS est
// calibrée pour une bordure/badge sur fond CLAIR (carte blanche) — volontairement
// sombre et peu saturée (ex. METAL oklch(0.40 0.035 250)). Réutilisée telle
// quelle comme couleur de glow sur fond quasi-noir (.overlay), elle se fond dans
// le fond au lieu de rayonner : c'est la cause du "cadre noir" ressenti entre la
// carte et le glow (feedback) — le dégradé est bien collé au bord (vérifié par
// échantillonnage pixel), mais sa couleur elle-même est trop sombre/désaturée
// pour lire comme un glow là où il touche la carte. Même teinte (hue) que
// TYPE_COLORS par type, lightness/chroma remontés pour un rendu néon lisible.
// Resynchronisé avec la repalette des 6 types (CardBase.tsx) pour que la carte
// révélée ait la même identité de couleur que la même carte vue ensuite en grille.
const NEON_TYPE_COLORS: Record<CardType, string> = {
  METAL:     'oklch(0.7 0.06 250)',
  EARTH:     'oklch(0.7 0.12 75)',
  PLANT:     'oklch(0.68 0.2 152)',
  FIRE:      'oklch(0.7 0.23 22)',
  WATER:     'oklch(0.71 0.18 200)',
  LIGHTNING: 'oklch(0.78 0.2 116)',
};

const SHAKE_AMPLITUDE_PX: Record<CardRarity, number> = { SR: 0, SSR: 1, UR: 3, LR: 6 };
const HALO_COLOR: Record<CardRarity, string> = {
  SR: 'transparent',
  SSR: 'transparent',
  UR: 'color-mix(in oklch, oklch(0.55 0.180 55) 45%, transparent)',
  LR: 'color-mix(in oklch, oklch(0.45 0.210 278) 45%, transparent)',
};
export const RARITY_BANNER_LABEL: Record<CardRarity, string> = {
  SR: 'SUPER RARE !',
  SSR: 'SUPER SUPER RARE !',
  UR: 'ULTRA RARE !',
  LR: 'LÉGENDAIRE !',
};

export interface RevealOverlayProps {
  request: Promise<GenerateResponse>;
  onComplete: (status: 'HAND' | 'DECK') => void;
  onError: (message: string) => void;
  /** Skip immédiat (redirect), distinct de onComplete : n'attend ni l'image ni le reveal. */
  onSkip: (status: 'HAND' | 'DECK') => void;
}

export function RevealOverlay({ request, onComplete, onError, onSkip }: RevealOverlayProps) {
  const [phase, setPhase] = useState<Phase>('sequence');
  const [cycle] = useState(() => createRevealCycle());
  const [message, setMessage] = useState(() => cycle());
  const [showSkeleton, setShowSkeleton] = useState(false);
  const [bannerTimerDone, setBannerTimerDone] = useState(false);
  const [generateResult, setGenerateResult] = useState<{ cardId: string; status: 'HAND' | 'DECK' } | null>(null);
  const stepEndAtRef = useRef(0);

  const poll = useCardImagePoll(generateResult?.cardId ?? null);
  const revealed = phase === 'reveal';

  // Le glow derrière le skeleton accompagne le skeleton dès qu'il apparaît
  // (pas de palier séparé) — dès que le type de la carte est connu.
  const showAura = showSkeleton && poll.card != null;
  const showBanner = bannerTimerDone && poll.card != null;
  const rarity = poll.card?.rarity;

  // Boucle de messages — tourne tant que la phase est 'sequence', s'arrête d'elle-même
  // (via le `return` en tête d'effet) une fois passé en 'reveal'.
  useEffect(() => {
    if (phase !== 'sequence') return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;

    function scheduleNext() {
      const delay = MESSAGE_STEP_MIN_MS + Math.random() * (MESSAGE_STEP_MAX_MS - MESSAGE_STEP_MIN_MS);
      stepEndAtRef.current = Date.now() + delay;
      timer = setTimeout(() => {
        if (cancelled) return;
        setMessage(cycle());
        scheduleNext();
      }, delay);
    }
    scheduleNext();

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [phase, cycle]);

  // Résolution du fetch /api/generate — indépendante des paliers cosmétiques.
  useEffect(() => {
    let cancelled = false;
    request.then(result => {
      if (cancelled) return;
      if ('error' in result) {
        const remaining = Math.max(0, stepEndAtRef.current - Date.now());
        setTimeout(() => {
          if (!cancelled) onError(result.error);
        }, remaining);
        return;
      }
      setGenerateResult(result);
    });
    return () => {
      cancelled = true;
    };
  }, [request, onError]);

  // Paliers fixes, ancrés sur le montage (indépendants de la latence réseau).
  useEffect(() => {
    const t = setTimeout(() => setShowSkeleton(true), SKELETON_AT_MS);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    const t = setTimeout(() => setBannerTimerDone(true), BANNER_AT_MS);
    return () => clearTimeout(t);
  }, []);

  // Flip vers le reveal final : image prête ET bandeau déjà affiché.
  const flipTriggeredRef = useRef(false);
  useEffect(() => {
    if (phase !== 'sequence' || flipTriggeredRef.current) return;
    if (!poll.ready || !showBanner) return;
    flipTriggeredRef.current = true;
    const t = setTimeout(() => setPhase('reveal'), FLIP_MS);
    return () => clearTimeout(t);
  }, [phase, poll.ready, showBanner]);

  function handleSkip() {
    if (!generateResult) return;
    onSkip(generateResult.status);
  }

  const auraStyle = poll.card
    ? ({ '--card-type-color': NEON_TYPE_COLORS[poll.card.type] } as CSSProperties)
    : undefined;
  // Bandeau de rareté : même variante néon que l'aura (fond sombre), distincte
  // de la couleur d'origine posée par CardBase elle-même sur l'article recto
  // (fond clair de la carte, inchangée par ce style — élément différent, pas
  // d'héritage entre les deux).
  const bannerStyle = poll.card
    ? ({ '--card-type-color': NEON_TYPE_COLORS[poll.card.type] } as CSSProperties)
    : undefined;
  const impactStyle = {
    '--shake-amplitude': `${SHAKE_AMPLITUDE_PX[rarity ?? 'SR']}px`,
    '--halo-color': HALO_COLOR[rarity ?? 'SR'],
  } as CSSProperties;

  return (
    <div className={styles.overlay}>
      {showSkeleton && (
        <div
          // aria-hidden tant que non révélée (skeleton = décoratif) ; retiré au
          // reveal pour laisser l'aria-label de CardBase devenir accessible.
          aria-hidden={revealed ? undefined : true}
          style={{ ...auraStyle, ...(revealed ? impactStyle : {}) }}
          className={[
            styles.cardSlot,
            showAura && !revealed ? styles.cardSlotAura : '',
            revealed ? styles.cardSlotImpact : '',
          ].filter(Boolean).join(' ')}
        >
          <div className={styles.flipScene}>
            <div className={[styles.flipCard, revealed ? styles.flipCardRevealed : ''].filter(Boolean).join(' ')}>
              {/* Face avant : skeleton, visible tant que non révélée. */}
              <div className={[styles.face, styles.skeletonFace].join(' ')} aria-hidden="true">
                <div className={cardStyles.skeleton}>
                  <div className={cardStyles.skeletonArt} />
                  <div className={cardStyles.skeletonContent}>
                    <div className={cardStyles.skeletonLine} style={{ width: '55%' }} />
                    <div className={cardStyles.skeletonLine} style={{ width: '88%' }} />
                    <div className={cardStyles.skeletonLine} style={{ width: '70%' }} />
                    <div className={cardStyles.skeletonLine} style={{ width: '45%' }} />
                  </div>
                </div>
              </div>
              {/* Face arrière : la vraie carte, pré-tournée à 180° — devient
                  face avant une fois flipCardRevealed appliqué au conteneur. */}
              <div className={[styles.face, styles.cardFace].join(' ')}>
                {poll.card && (
                  <CardBase
                    card={poll.card}
                    questsCompleted={0}
                    questsTotal={0}
                    stage={getStage(0, 0)}
                    // Reveal = moment "wow" : effets enrichis (foil/paillettes/
                    // étoiles) actifs, avec un reflet qui GLISSE automatiquement
                    // (revealHolo : --holo-interact forcé + pointeur animé), sans
                    // tilt réel — HoloTilt serait dans une face pré-tournée 180°
                    // et inverserait le sens du tilt (miroir).
                    richEffects
                    className={styles.revealHolo}
                  />
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {phase === 'sequence' && (
        <p role="status" aria-live="polite" className={styles.stepText}>
          {message}
        </p>
      )}

      {/* Reste affiché après le flip (pas de guard de phase) : le temps de
          lecture pendant le zoom seul était trop court (feedback). */}
      {showBanner && rarity && (
        <p className={styles.rarityBanner} style={bannerStyle}>{RARITY_BANNER_LABEL[rarity]}</p>
      )}

      {phase === 'sequence' && generateResult && (
        <button type="button" className={styles.skipButton} onClick={handleSkip}>
          Passer
        </button>
      )}
      {revealed && generateResult && (
        <button
          type="button"
          className={styles.skipButton}
          onClick={() => onComplete(generateResult.status)}
        >
          Continuer
        </button>
      )}
    </div>
  );
}
