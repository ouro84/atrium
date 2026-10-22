'use client';

// Conteneur du reveal de l'Atelier (issue #194, PR a) : attend la réponse de
// /api/generate, puis l'illustration de base décodée (useRevealArt, plafond de
// 45 s), et pilote les phases attente → dévoilement → état final. La mise en
// scène vit dans RevealScene (présentationnelle, rejouée par /dev/reveal-lab).
// Aucune attente imposée : la carte est dévoilée dès qu'elle est prête.

import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { escapeAction, revealReducer, type RevealHint } from '@/lib/reveal';
import { RevealScene } from './RevealScene';
import { useRevealArt } from './useRevealArt';
import styles from './RevealOverlay.module.css';

export type GenerateResponse =
  | { cardId: string; status: 'HAND' | 'DECK' }
  | { error: string };

type GenerateResult = { cardId: string; status: 'HAND' | 'DECK' };

export interface RevealOverlayProps {
  request: Promise<GenerateResponse>;
  onComplete: (status: 'HAND' | 'DECK') => void;
  onError: (message: string) => void;
  /** Saut immédiat vers la salle (pendant l'attente) : n'attend ni l'image ni le dévoilement. */
  onSkip: (status: 'HAND' | 'DECK') => void;
  /** Indice de cartel affiché avant que la carte existe (transmis à la scène). */
  hint?: RevealHint;
  /** `continuous` : l'établi a déjà posé la plaque (transmis à la scène). */
  entrance?: 'fade' | 'continuous';
}

export function RevealOverlay({ request, onComplete, onError, onSkip, hint, entrance }: RevealOverlayProps) {
  const [result, setResult] = useState<GenerateResult | null>(null);
  const [phase, dispatch] = useReducer(revealReducer, 'waiting');
  const { card, artReady } = useRevealArt(result?.cardId ?? null);
  const completedRef = useRef(false);
  const skipButtonRef = useRef<HTMLButtonElement>(null);
  const continueButtonRef = useRef<HTMLButtonElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    request.then(response => {
      if (cancelled) return;
      if ('error' in response) onError(response.error);
      else setResult(response);
    });
    return () => {
      cancelled = true;
    };
  }, [request, onError]);

  const ready = result !== null && card !== null && artReady;
  useEffect(() => {
    if (ready) dispatch('ready');
  }, [ready]);

  // Plafond atteint sans avoir pu lire la carte : elle existe en base, on mène
  // à sa salle plutôt que de rester sur l'attente.
  const unreadable = result !== null && card === null && artReady;
  useEffect(() => {
    if (unreadable && result) onSkip(result.status);
  }, [unreadable, result, onSkip]);

  const handleUnveilEnd = useCallback(() => dispatch('unveilEnd'), []);
  const handleSkipToEnd = useCallback(() => dispatch('skipToEnd'), []);

  function complete() {
    if (!result || completedRef.current) return;
    completedRef.current = true;
    onComplete(result.status);
  }

  function handleEscape() {
    switch (escapeAction(phase, result !== null)) {
      case 'skip':
        if (result) onSkip(result.status);
        break;
      case 'toEnd':
        dispatch('skipToEnd');
        break;
      case 'continue':
        complete();
        break;
      case 'none':
        break;
    }
  }

  // Focus (#187) : « Passer » dès qu'il apparaît, la scène pendant le
  // dévoilement (« Passer » vient d'être démonté : le focus ne doit pas tomber
  // sur body), « Continuer » à l'état final.
  const hasResult = result !== null;
  const revealed = phase === 'revealed';
  useEffect(() => {
    if (!hasResult) return;
    if (phase === 'revealed') continueButtonRef.current?.focus();
    else if (phase === 'unveiling') stageRef.current?.focus();
    else skipButtonRef.current?.focus();
  }, [hasResult, phase]);

  return (
    // Dialogue modal (#187) : pas de fermeture par clic sur le voile ; Échap
    // suit la phase (lib/reveal.ts, escapeAction).
    <Dialog
      open
      layer="modal"
      label="Révélation de ta carte"
      closeOnBackdrop={false}
      backdropClassName="bg-transparent"
      panelClassName={styles.overlay}
      initialFocusRef={skipButtonRef}
      onClose={handleEscape}
    >
      <div ref={stageRef} tabIndex={-1} className={styles.stage}>
        <RevealScene
          card={card}
          phase={phase}
          hint={hint}
          entrance={entrance}
          onUnveilEnd={handleUnveilEnd}
          onSkipToEnd={handleSkipToEnd}
        />
      </div>

      {phase === 'waiting' && result && (
        <button ref={skipButtonRef} type="button" className={styles.actionButton} onClick={() => onSkip(result.status)}>
          Passer
        </button>
      )}
      {revealed && (
        <button ref={continueButtonRef} type="button" className={styles.actionButton} onClick={complete}>
          Continuer
        </button>
      )}
    </Dialog>
  );
}
