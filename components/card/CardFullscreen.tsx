'use client';

// components/card/CardFullscreen.tsx
// Plein écran par-dessus le tiroir (CardInspector) — c'est ICI que vit le tilt
// réel (HoloTilt), jamais dans l'aperçu du tiroir : sur mobile (80% de
// l'usage), un tilt au pouce dans un tiroir de 200px de large est malaisé ;
// un plein écran dédié donne la place et l'intention ("je regarde cette carte
// de près") qu'un simple aperçu n'a pas. Flip indépendant du tiroir (son
// propre état) : bouton "Retourner" + swipe gauche/droite, la rotation
// continue (pas juste un booléen 0/180) pour que le sens du swipe se ressente
// dans le sens de la rotation plutôt que de toujours retomber sur le même 180°.
import { useRef, useState } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { CardBase } from '@/components/card/CardBase';
import { HoloTilt } from '@/components/card/HoloTilt';
import { getShineTier, isStageReachable, isStageUnlocked } from '@/lib/card-evolution';
import type { Card, CardStage } from '@/types';
import styles from './CardFullscreen.module.css';

const SWIPE_THRESHOLD_PX = 40;

interface CardFullscreenProps {
  card: Card;
  questsCompleted: number;
  questsTotal: number;
  stage: CardStage;
  onClose: () => void;
}

export function CardFullscreen({ card, questsCompleted, questsTotal, stage, onClose }: CardFullscreenProps) {
  const [rotation, setRotation] = useState(0);
  const touchStartX = useRef<number | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  // SSR (Reverse Holo) a aussi droit au tilt réel en plein écran, en plus des
  // paliers holo (UR/LR) déjà couverts par getShineTier — SR reste statique.
  const hasHolo = getShineTier(card.rarity) !== 'none' || card.rarity === 'SSR';

  // Pair/impair de 180° détermine quelle face est "devant" — indépendant du
  // signe/de l'ampleur de rotation, pour que des swipes répétés dans le même
  // sens continuent de tourner (0 → 180 → 360 → 540…) plutôt que de revenir
  // sans arrêt à 180.
  const turns = Math.round(rotation / 180);
  const flipped = ((turns % 2) + 2) % 2 === 1;

  function flip(direction: 1 | -1) {
    setRotation(r => r + direction * 180);
  }

  function handleTouchStart(e: React.TouchEvent) {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  }

  function handleTouchEnd(e: React.TouchEvent) {
    const startX = touchStartX.current;
    touchStartX.current = null;
    if (startX == null) return;
    const dx = (e.changedTouches[0]?.clientX ?? startX) - startX;
    if (Math.abs(dx) < SWIPE_THRESHOLD_PX) return;
    flip(dx < 0 ? -1 : 1);
  }

  // Dialogue modal (#187) : focus initial sur « Retour », Échap, piège de Tab,
  // couche --z-viewer (au-dessus de l'inspecteur). Le voile scrim/flou est celui
  // du panneau (.backdrop) ; le clic dans le vide ferme via .dismissArea.
  return (
    <Dialog
      open
      layer="viewer"
      label={`Vue plein écran : ${card.name_base}`}
      onClose={onClose}
      initialFocusRef={closeButtonRef}
      closeOnBackdrop={false}
      backdropClassName="bg-transparent"
      panelClassName={styles.backdrop}
    >
      <div className={styles.dismissArea} onClick={onClose}>
        <button
          ref={closeButtonRef}
          type="button"
          onClick={e => { e.stopPropagation(); onClose(); }}
          className={styles.closeButton}
          aria-label="Fermer la vue plein écran"
        >
          &#8592; Retour
        </button>

        <div
          className={styles.flipScene}
          onClick={e => e.stopPropagation()}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          <div
            className={styles.flipCard}
            style={{ transform: `rotateY(${rotation}deg)` }}
          >
            <div className={styles.face}>
              {hasHolo ? (
                <HoloTilt>
                  <CardBase card={card} questsCompleted={questsCompleted} questsTotal={questsTotal} stage={stage} richEffects />
                </HoloTilt>
              ) : (
                <CardBase card={card} questsCompleted={questsCompleted} questsTotal={questsTotal} stage={stage} richEffects />
              )}
            </div>
            <div className={`${styles.face} ${styles.back}`} aria-hidden={!flipped}>
              <p className={styles.backLore}>{card.lore_base}</p>
              {isStageReachable('nv1', questsTotal) && (
                <p className={[styles.backLore, !isStageUnlocked('nv1', questsCompleted) ? styles.backLoreLocked : ''].filter(Boolean).join(' ')}>
                  {isStageUnlocked('nv1', questsCompleted) ? (card.lore_nv1 ?? card.lore_base) : 'Verrouillé — atteins le niveau 1.'}
                </p>
              )}
              {isStageReachable('nv2', questsTotal) && (
                <p className={[styles.backLore, !isStageUnlocked('nv2', questsCompleted) ? styles.backLoreLocked : ''].filter(Boolean).join(' ')}>
                  {isStageUnlocked('nv2', questsCompleted) ? (card.lore_nv2 ?? card.lore_nv1 ?? card.lore_base) : 'Verrouillé — atteins le niveau 2.'}
                </p>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={e => { e.stopPropagation(); flip(1); }}
          className={styles.controls}
          aria-pressed={flipped}
          aria-label="Retourner la carte"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M21 3v5h-5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Retourner
        </button>
        <p className={styles.hint} onClick={e => e.stopPropagation()}>
          Glisse à gauche ou à droite pour retourner la carte
        </p>
      </div>
    </Dialog>
  );
}
