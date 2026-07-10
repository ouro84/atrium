'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { CardBase } from '@/components/card/CardBase';
import { getStage } from '@/lib/card-evolution';
import { pickRevealSteps } from './reveal-messages';
import { useCardImagePoll } from './useCardImagePoll';
import type { CardRarity } from '@/types';
import styles from './RevealOverlay.module.css';

export const STEP_MS = 2200;
export const SUSPENSE_MS = 900;
const STEP_COUNT_MIN = 4;
const STEP_COUNT_MAX = 5;

export type GenerateResponse =
  | { cardId: string; status: 'HAND' | 'DECK' }
  | { error: string };

type Phase = 'steps' | 'polling' | 'suspense' | 'reveal';

const SHAKE_AMPLITUDE_PX: Record<CardRarity, number> = { SR: 0, SSR: 1, UR: 3, LR: 6 };
const HALO_COLOR: Record<CardRarity, string> = {
  SR: 'transparent',
  SSR: 'transparent',
  UR: 'color-mix(in oklch, oklch(0.55 0.180 55) 45%, transparent)',
  LR: 'color-mix(in oklch, oklch(0.45 0.210 278) 45%, transparent)',
};

export interface RevealOverlayProps {
  request: Promise<GenerateResponse>;
  onComplete: (status: 'HAND' | 'DECK') => void;
  onError: (message: string) => void;
}

export function RevealOverlay({ request, onComplete, onError }: RevealOverlayProps) {
  const [phase, setPhase] = useState<Phase>('steps');
  const [stepIndex, setStepIndex] = useState(0);
  const [steps] = useState(() =>
    pickRevealSteps(STEP_COUNT_MIN + Math.floor(Math.random() * (STEP_COUNT_MAX - STEP_COUNT_MIN + 1)))
  );
  const [generateResult, setGenerateResult] = useState<{ cardId: string; status: 'HAND' | 'DECK' } | null>(null);

  // Ne PAS conditionner cardId sur `phase === 'polling'` : une fois le poll démarré,
  // il doit garder son cardId (donc son état ready/card) inchangé même quand phase
  // avance vers 'suspense'/'reveal' — sinon useCardImagePoll reçoit `null`, reset son
  // état interne (ready→false) via le pattern "reset pendant le rendu", ce qui
  // redéclenche l'effet ci-dessous (dépendance poll.ready) et annule, via son cleanup,
  // le setTimeout qui devait faire passer phase en 'reveal'.
  const poll = useCardImagePoll(generateResult?.cardId ?? null);

  useEffect(() => {
    let cancelled = false;
    let stepTimer: ReturnType<typeof setTimeout>;
    let currentStepEndsAt = Date.now() + STEP_MS;
    const sequenceStartedAt = Date.now();
    const sequenceDurationMs = steps.length * STEP_MS;

    function scheduleNextStep(index: number) {
      if (index >= steps.length - 1) return;
      stepTimer = setTimeout(() => {
        if (cancelled) return;
        setStepIndex(index + 1);
        currentStepEndsAt = Date.now() + STEP_MS;
        scheduleNextStep(index + 1);
      }, STEP_MS);
    }
    scheduleNextStep(0);

    request.then(result => {
      if (cancelled) return;

      if ('error' in result) {
        const remaining = Math.max(0, currentStepEndsAt - Date.now());
        setTimeout(() => {
          if (!cancelled) onError(result.error);
        }, remaining);
        return;
      }

      const remaining = Math.max(0, sequenceDurationMs - (Date.now() - sequenceStartedAt));
      setTimeout(() => {
        if (!cancelled) {
          setGenerateResult(result);
          setPhase('polling');
        }
      }, remaining);
    });

    return () => {
      cancelled = true;
      clearTimeout(stepTimer);
    };
  }, [request, steps, onError]);

  const suspenseTriggeredRef = useRef(false);

  useEffect(() => {
    if (!poll.ready || suspenseTriggeredRef.current) return;
    suspenseTriggeredRef.current = true;
    setPhase('suspense');
    const t = setTimeout(() => setPhase('reveal'), SUSPENSE_MS);
    return () => clearTimeout(t);
  }, [poll.ready]);

  if (phase === 'steps' || phase === 'polling') {
    return (
      <div className={styles.overlay}>
        <p role="status" aria-live="polite" className={styles.stepText}>
          {phase === 'polling' ? "Révélation de l'illustration..." : steps[stepIndex]}
        </p>
        {phase === 'polling' && (
          <button type="button" className={styles.skipButton} onClick={poll.skip}>
            Passer
          </button>
        )}
      </div>
    );
  }

  if (!generateResult) return null; // ne devrait pas arriver (poll actif ⇒ generateResult défini)

  const rarity = poll.card?.rarity ?? 'SR';
  const shakeStyle = {
    '--shake-amplitude': `${SHAKE_AMPLITUDE_PX[rarity]}px`,
    '--halo-color': HALO_COLOR[rarity],
  } as CSSProperties;

  return (
    <div className={styles.overlay}>
      <div
        className={phase === 'suspense' ? `${styles.suspense} ${styles.suspenseHalo}` : undefined}
        style={shakeStyle}
      >
        {poll.card && (
          <CardBase
            card={poll.card}
            questsCompleted={0}
            questsTotal={0}
            stage={getStage(0, 0)}
          />
        )}
      </div>
      {phase === 'reveal' && (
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
