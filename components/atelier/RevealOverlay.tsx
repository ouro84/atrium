'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { CardBase, TYPE_COLORS } from '@/components/card/CardBase';
import cardStyles from '@/components/card/CardBase.module.css';
import { getStage } from '@/lib/card-evolution';
import { createRevealCycle } from './reveal-messages';
import { useCardImagePoll } from '@/components/card/useCardImagePoll';
import type { CardRarity } from '@/types';
import styles from './RevealOverlay.module.css';

export const MESSAGE_STEP_MIN_MS = 3000;
export const MESSAGE_STEP_MAX_MS = 4000;
export const SKELETON_AT_MS = 3000;
export const AURA_AT_MS = 8000;
export const BANNER_AT_MS = 13000;
export const FLIP_MS = 900;

export type GenerateResponse =
  | { cardId: string; status: 'HAND' | 'DECK' }
  | { error: string };

type Phase = 'sequence' | 'reveal';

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
  const cycleRef = useRef(createRevealCycle());
  const [message, setMessage] = useState(() => cycleRef.current());
  const [showSkeleton, setShowSkeleton] = useState(false);
  const [auraTimerDone, setAuraTimerDone] = useState(false);
  const [bannerTimerDone, setBannerTimerDone] = useState(false);
  const [generateResult, setGenerateResult] = useState<{ cardId: string; status: 'HAND' | 'DECK' } | null>(null);
  const stepEndAtRef = useRef(Date.now() + MESSAGE_STEP_MIN_MS);

  const poll = useCardImagePoll(generateResult?.cardId ?? null);

  const showAura = auraTimerDone && poll.card != null;
  const showBanner = bannerTimerDone && poll.card != null;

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
        setMessage(cycleRef.current());
        scheduleNext();
      }, delay);
    }
    scheduleNext();

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [phase]);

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
    const t = setTimeout(() => setAuraTimerDone(true), AURA_AT_MS);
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

  if (phase === 'sequence') {
    const rarity = poll.card?.rarity;
    const auraStyle = poll.card
      ? ({ '--card-type-color': TYPE_COLORS[poll.card.type] } as CSSProperties)
      : undefined;

    return (
      <div className={styles.overlay}>
        <p role="status" aria-live="polite" className={styles.stepText}>
          {message}
        </p>

        {showSkeleton && (
          // Skeleton décoratif dédié (pas CardBaseSkeleton, dont le role="status"
          // entrerait en conflit avec le message ci-dessus qui porte déjà ce rôle).
          <div
            aria-hidden="true"
            style={auraStyle}
            className={[styles.cardSlot, showAura ? styles.cardSlotAura : ''].filter(Boolean).join(' ')}
          >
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
        )}

        {showBanner && rarity && <p className={styles.rarityBanner}>{RARITY_BANNER_LABEL[rarity]}</p>}

        {generateResult && (
          <button type="button" className={styles.skipButton} onClick={handleSkip}>
            Passer
          </button>
        )}
      </div>
    );
  }

  if (!generateResult) return null; // ne devrait pas arriver (reveal ⇒ generateResult défini)

  const rarity = poll.card?.rarity ?? 'SR';
  const shakeStyle = {
    '--shake-amplitude': `${SHAKE_AMPLITUDE_PX[rarity]}px`,
    '--halo-color': HALO_COLOR[rarity],
  } as CSSProperties;

  return (
    <div className={styles.overlay}>
      <div className={`${styles.flip} ${styles.flipHalo}`} style={shakeStyle}>
        {poll.card && (
          <CardBase card={poll.card} questsCompleted={0} questsTotal={0} stage={getStage(0, 0)} />
        )}
      </div>
      <button
        type="button"
        className={styles.skipButton}
        onClick={() => onComplete(generateResult.status)}
      >
        Continuer
      </button>
    </div>
  );
}
