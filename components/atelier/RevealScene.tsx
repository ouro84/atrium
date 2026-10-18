'use client';

// Scène du reveal de l'Atelier (issue #194, PR a) : présentationnelle, sans
// réseau ni Supabase, pilotée par la phase que lui donne le conteneur
// (RevealOverlay) ou le banc (/dev/reveal-lab). Mise en scène PROVISOIRE : un
// fondu sobre. La PR b y installe l'inauguration du gagnant du concours, en
// gardant ces props.

import { useEffect, useRef, type CSSProperties } from 'react';
import { CardBase } from '@/components/card/CardBase';
import { getStage } from '@/lib/card-evolution';
import type { RevealPhase } from '@/lib/reveal';
import type { Card } from '@/types';
import styles from './RevealScene.module.css';

export const UNVEIL_MS = 700;
export const UNVEIL_REDUCED_MS = 300;

export interface RevealSceneProps {
  card: Card | null;
  phase: RevealPhase;
  /** Force le mouvement réduit (banc) ; sinon lu sur `prefers-reduced-motion`. */
  reducedMotion?: boolean;
  onUnveilEnd: () => void;
  onSkipToEnd: () => void;
}

function systemPrefersReducedMotion(): boolean {
  // jsdom n'a pas matchMedia.
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function RevealScene({ card, phase, reducedMotion, onUnveilEnd, onSkipToEnd }: RevealSceneProps) {
  const reduced = reducedMotion ?? systemPrefersReducedMotion();
  const unveilMs = reduced ? UNVEIL_REDUCED_MS : UNVEIL_MS;

  // Dernier callback reçu, lu par le minuteur : un parent qui recrée
  // onUnveilEnd à chaque rendu ne doit pas relancer le dévoilement.
  const onUnveilEndRef = useRef(onUnveilEnd);
  useEffect(() => {
    onUnveilEndRef.current = onUnveilEnd;
  }, [onUnveilEnd]);

  useEffect(() => {
    if (phase !== 'unveiling') return;
    const timer = setTimeout(() => onUnveilEndRef.current(), unveilMs);
    return () => clearTimeout(timer);
  }, [phase, unveilMs]);

  const showCard = card !== null && phase !== 'waiting';

  return (
    // Clic ou tape pendant le dévoilement = saut à l'état final ; au clavier,
    // c'est Échap (géré par le Dialog du conteneur).
    <div
      data-phase={phase}
      className={[styles.scene, reduced ? styles.reduced : ''].filter(Boolean).join(' ')}
      style={{ '--unveil-ms': `${unveilMs}ms` } as CSSProperties}
      onClick={phase === 'unveiling' ? onSkipToEnd : undefined}
    >
      {/* Une seule région live, montée en permanence : l'attente, puis le nom de
          la carte dès qu'elle est dévoilée (masqué visuellement, la carte parle). */}
      <p role="status" className={showCard ? 'sr-only' : styles.waitingText}>
        {showCard ? `Carte dévoilée : ${card.name_base}` : 'L’Atelier façonne ta carte…'}
      </p>
      {showCard && (
        <div className={[styles.slot, phase === 'unveiling' ? styles.unveiling : ''].filter(Boolean).join(' ')}>
          <CardBase
            card={card}
            questsCompleted={0}
            questsTotal={0}
            stage={getStage(0, 0)}
            // Une seule démonstration du holo, lancée à l'état final.
            holo="demo"
            holoPaused={phase !== 'revealed'}
          />
        </div>
      )}
    </div>
  );
}
