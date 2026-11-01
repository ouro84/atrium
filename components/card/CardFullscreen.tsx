'use client';

// components/card/CardFullscreen.tsx
// Plein écran par-dessus le tiroir (CardInspector) — c'est ICI que la carte suit
// le pointeur (holo `interactive`, ressort maison de useHoloMotion : souris et
// glisser au doigt, pas de gyroscope), jamais dans l'aperçu du tiroir : sur
// mobile (80% de l'usage), un tilt au pouce dans un tiroir de 200px de large
// est malaisé ; un plein écran dédié donne la place et l'intention ("je regarde
// cette carte de près") qu'un simple aperçu n'a pas. Flip indépendant du tiroir
// (son propre état) : bouton "Retourner" + swipe gauche/droite, la rotation
// continue (pas juste un booléen 0/180) pour que le sens du swipe se ressente
// dans le sens de la rotation plutôt que de toujours retomber sur le même 180°.
// Le holo n'appelle jamais `preventDefault` : le swipe horizontal rapide qui
// retourne la carte (touchstart/touchend ci-dessous) reste libre.
import { useRef, useState } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { CardBack } from '@/components/card/CardBack';
import { CardBase, getStageContent } from '@/components/card/CardBase';
import { CARD_IMAGE_SIZES } from '@/lib/card-image-sizes';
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
  // couche --z-viewer (au-dessus de l'inspecteur). Fiche de conservation (#195) : voile OPAQUE
  // (`scrim`, « en nuit » quel que soit le thème, le tiroir n'est plus visible derrière), trois
  // rangées (barre, scène, pied) : aucune commande ne chevauche la carte, réglée sur la hauteur
  // libre de la scène (container query). Un clic dans le vide de la scène ferme.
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
      <div className={styles.bar}>
        <span className={styles.title}>{getStageContent(card, stage).name}</span>
        <button
          ref={closeButtonRef}
          type="button"
          onClick={onClose}
          className={styles.closeButton}
          aria-label="Fermer la vue plein écran"
        >
          &#8592; Retour
        </button>
      </div>

      <div className={styles.stage} onClick={onClose}>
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
              {/* Toutes raretés (SR : glare doux seulement). Suspendu quand la carte est retournée.
                  `max-w-none!` : le plafond de 320 px de `.card` saute ici seulement (cadre et
                  article de même taille, plus d'écart au retournement). */}
              <CardBase
                card={card}
                questsCompleted={questsCompleted}
                questsTotal={questsTotal}
                stage={stage}
                holo="interactive"
                holoPaused={flipped}
                imageSizes={CARD_IMAGE_SIZES.fullscreen}
                className="max-w-none!"
              />
            </div>
            <div className={`${styles.face} ${styles.back}`} aria-hidden={!flipped}>
              <CardBack card={card} questsCompleted={questsCompleted} questsTotal={questsTotal} />
            </div>
          </div>
        </div>
      </div>

      <div className={styles.foot}>
        <button
          type="button"
          onClick={() => flip(1)}
          className={styles.controls}
          aria-pressed={flipped}
          aria-label="Retourner la carte"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M21 3v5h-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Retourner
        </button>
        <p className={styles.hint}>Glisse à gauche ou à droite pour retourner la carte</p>
      </div>
    </Dialog>
  );
}
