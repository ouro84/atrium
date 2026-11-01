'use client';

// Scène du reveal de l'Atelier, « l'Atelier du graveur » (issue #194, PR b) : présentationnelle,
// sans réseau ni Supabase, pilotée par la phase que lui donne le conteneur (RevealOverlay) ou le
// banc (/dev/reveal-lab). React rend le DOM du cabinet (mur, colonne, plaque à deux faces,
// cartel) ; le moteur impératif (`EngravingEngine`) anime ce DOM, dessine la plaque gravée et pose
// l'état sur la racine par attributs `data-step`, `data-rar`, `data-static`, `data-reduced` et
// `data-turning` (React ne rend jamais ces attributs). Les props sont celles de la PR a.

import { useLayoutEffect, useRef, useState } from 'react';
import { CardBack } from '@/components/card/CardBack';
import { CardBase, TYPE_LABELS } from '@/components/card/CardBase';
import { CARD_IMAGE_SIZES } from '@/lib/card-image-sizes';
import { getStage } from '@/lib/card-evolution';
import { STATUS_COPY, cartelText, dateText, paintingStatus } from '@/lib/engraving/timeline';
import type { RevealHint, RevealPhase } from '@/lib/reveal';
import type { Card } from '@/types';
import { CabinetWall } from './CabinetWall';
import { EngravingEngine, type EngravingInfo, type EngravingRefs } from './engraving/engine';
import styles from './RevealScene.module.css';

export interface RevealSceneProps {
  card: Card | null;
  phase: RevealPhase;
  /** Force le mouvement réduit (banc) ; sinon lu sur `prefers-reduced-motion`. */
  reducedMotion?: boolean;
  onUnveilEnd: () => void;
  onSkipToEnd: () => void;
  /** Indice de cartel avant que la carte existe (type, rareté forcée) : fondu vers le vrai cartel. */
  hint?: RevealHint;
  /** `continuous` : l'établi a déjà posé la plaque, la scène n'en refait pas l'entrée en fondu. */
  entrance?: 'fade' | 'continuous';
}

function systemPrefersReducedMotion(): boolean {
  // jsdom n'a pas matchMedia.
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function engravingInfo(card: Card): EngravingInfo {
  return { rarity: card.rarity, typeLabel: TYPE_LABELS[card.type], name: card.name_base };
}

// Une vie du moteur (StrictMode en crée deux de suite : seule la dernière est vivante).
interface EngineRun {
  engine: EngravingEngine;
  knownId: string | null;
  unveilStarted: boolean;
  unveilRunning: boolean;
  finalized: boolean;
}

// Traits de coupe aux quatre angles : un horizontal et un vertical par angle.
const CROP_MARKS = [
  ['cmTl', 'cmH'], ['cmTl', 'cmV'], ['cmTr', 'cmH'], ['cmTr', 'cmV'],
  ['cmBl', 'cmH'], ['cmBl', 'cmV'], ['cmBr', 'cmH'], ['cmBr', 'cmV'],
] as const;

export function RevealScene({ card, phase, reducedMotion, onUnveilEnd, onSkipToEnd, hint, entrance }: RevealSceneProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const festonRef = useRef<HTMLDivElement>(null);
  const festonInRef = useRef<HTMLElement>(null);
  const shadowRef = useRef<HTMLDivElement>(null);
  const slotRef = useRef<HTMLDivElement>(null);
  const cropRef = useRef<HTMLDivElement>(null);
  const flipRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLDivElement>(null);
  const backDomRef = useRef<HTMLDivElement>(null);
  const frontRef = useRef<HTMLDivElement>(null);
  const shadeRef = useRef<HTMLDivElement>(null);
  const sweepRef = useRef<HTMLElement>(null);
  const iGuideRef = useRef<HTMLElement>(null);
  const iRuleRef = useRef<HTMLElement>(null);
  const sealRef = useRef<HTMLSpanElement>(null);
  const iTextRef = useRef<HTMLParagraphElement>(null);
  const dateRef = useRef<HTMLParagraphElement>(null);

  // Dernières props, lues par le moteur et par la promesse du dévoilement : un parent qui
  // recrée onUnveilEnd à chaque rendu ne relance rien. Mises à jour avant les autres effets.
  const latest = useRef({ card, phase, reducedMotion, onUnveilEnd, entrance });
  useLayoutEffect(() => {
    latest.current = { card, phase, reducedMotion, onUnveilEnd, entrance };
  });

  const runRef = useRef<EngineRun | null>(null);

  // Le moteur : créé une fois les refs posées, détruit au démontage.
  useLayoutEffect(() => {
    const el = <T extends HTMLElement>(ref: { current: T | null }, name: string): T => {
      if (!ref.current) throw new Error(`[engraving] élément ${name} absent`);
      return ref.current;
    };
    const refs: EngravingRefs = {
      root: el(rootRef, 'root'),
      feston: el(festonRef, 'feston'),
      festonIn: el(festonInRef, 'festonIn'),
      shadow: el(shadowRef, 'shadow'),
      slot: el(slotRef, 'slot'),
      crop: el(cropRef, 'crop'),
      flip: el(flipRef, 'flip'),
      back: el(backRef, 'back'),
      backDom: el(backDomRef, 'backDom'),
      front: el(frontRef, 'front'),
      iGuide: el(iGuideRef, 'iGuide'),
      iRule: el(iRuleRef, 'iRule'),
      seal: el(sealRef, 'seal'),
      iText: el(iTextRef, 'iText'),
      date: el(dateRef, 'date'),
      sweep: sweepRef.current,
      shade: el(shadeRef, 'shade'),
    };
    const reduced = latest.current.reducedMotion ?? systemPrefersReducedMotion();
    const engine = new EngravingEngine(refs, { reduced, continuous: latest.current.entrance === 'continuous' });
    const run: EngineRun = { engine, knownId: null, unveilStarted: false, unveilRunning: false, finalized: false };
    runRef.current = run;
    engine.waiting('composing');
    return () => {
      engine.destroy();
      if (runRef.current === run) runRef.current = null;
    };
  }, []);

  // Carte connue : le `CardBack` est déjà dans backDom, le moteur peut le mesurer et le graver.
  const cardId = card?.id ?? null;
  useLayoutEffect(() => {
    const run = runRef.current;
    const known = latest.current.card;
    if (!run || !known || run.knownId !== null || run.finalized) return;
    run.knownId = known.id;
    run.engine.cardKnown(engravingInfo(known));
    run.engine.waiting('painting');
  }, [cardId]);

  // Dévoilement, puis état final.
  useLayoutEffect(() => {
    const run = runRef.current;
    if (!run) return;
    if (phase === 'unveiling' && !run.unveilStarted) {
      const known = latest.current.card;
      if (!known) return;
      run.unveilStarted = true;
      run.unveilRunning = true;
      const info = engravingInfo(known);
      if (run.knownId === null) {
        run.knownId = known.id;
        run.engine.cardKnown(info);
      }
      void run.engine.unveil(info).then(() => {
        run.unveilRunning = false;
        if (runRef.current === run && latest.current.phase === 'unveiling') latest.current.onUnveilEnd();
      });
    }
    if (phase === 'revealed' && !run.finalized) {
      run.finalized = true;
      if (run.unveilRunning) run.engine.skipToEnd();
      run.engine.final();
    }
  }, [phase]);

  // Date d'entrée au musée, fixée au premier rendu qui la montre.
  const [entryDate] = useState(() => dateText(new Date()));

  const shown = card !== null && phase !== 'waiting';
  const statusText = card === null ? STATUS_COPY.composing : paintingStatus(card.name_base);
  // La première ligne d'état paraît telle quelle ; les suivantes entrent d'un fondu.
  const [firstStatus] = useState(statusText);

  return (
    // Clic ou tape pendant le dévoilement = saut à l'état final ; au clavier, c'est Échap (géré
    // par le Dialog du conteneur).
    <div
      ref={rootRef}
      data-phase={phase}
      className={styles.scene}
      onClick={phase === 'unveiling' ? onSkipToEnd : undefined}
    >
      {/* Le cabinet : mur d'enduit sombre, l'atelier flou, une seule lampe. */}
      <CabinetWall />

      <div className={styles.col}>
        <div ref={festonRef} className={styles.feston} aria-hidden="true">
          <i ref={festonInRef} className={styles.festonIn} />
        </div>
        <div ref={shadowRef} className={styles.shadow} aria-hidden="true" />

        {/* La plaque : un seul objet qui se retourne ; son dos est la plaque gravée. */}
        <div ref={slotRef} className={styles.slot}>
          <div ref={cropRef} className={styles.crop} aria-hidden="true">
            {CROP_MARKS.map(([corner, axis]) => (
              <i key={`${corner}-${axis}`} className={`${styles.cm} ${styles[corner]} ${styles[axis]}`} />
            ))}
          </div>
          <div ref={flipRef} className={styles.flip}>
            <div ref={backRef} className={`${styles.face} ${styles.back}`} aria-hidden="true">
              <div ref={backDomRef} className={styles.backDom}>
                {card && <CardBack card={card} questsCompleted={0} questsTotal={0} />}
              </div>
            </div>
            <div ref={frontRef} className={`${styles.face} ${styles.front}`} aria-hidden={!shown}>
              {card && (
                <CardBase
                  card={card}
                  questsCompleted={0}
                  questsTotal={0}
                  stage={getStage(0, 0)}
                  // Une seule démonstration du holo, lancée à l'état final.
                  holo="demo"
                  holoPaused={phase !== 'revealed'}
                  imageSizes={CARD_IMAGE_SIZES.reveal}
                  // Le reveal précharge et décode l'URL brute (useRevealArt) : il affiche exactement celle-là.
                  imageUnoptimized
                />
              )}
              <div ref={shadeRef} className={styles.shade} />
              {/* Nappe d'or : animée en LR seulement, toujours montée (ref du moteur). */}
              <div className={styles.sweepClip}>
                <i ref={sweepRef} className={styles.sweep} />
              </div>
            </div>
          </div>
        </div>

        {/* Cartel : réglure, cachet et inscription, puis la ligne d'état (la date à la fin). */}
        <div className={styles.insc}>
          <i ref={iGuideRef} className={styles.iGuide} aria-hidden="true" />
          <i ref={iRuleRef} className={styles.iRule} aria-hidden="true" />
          <div className={styles.iRow}>
            <span ref={sealRef} className={styles.seal} aria-hidden="true">
              <i className={styles.sealD} />
            </span>
            {/* Le vrai cartel (moteur) et l'indice (React, fondu par CSS sur data-step) se superposent. */}
            <div className={styles.iTexts}>
              {hint && (
                <p data-hint="" aria-hidden={card !== null} className={styles.iHint}>
                  {hint.rarity ? cartelText(hint.rarity, hint.typeLabel) : hint.typeLabel}
                </p>
              )}
              <p ref={iTextRef} className={styles.iText}>
                {card ? cartelText(card.rarity, TYPE_LABELS[card.type]) : null}
              </p>
            </div>
          </div>
          <p ref={dateRef} className={styles.date}>
            {shown ? entryDate : null}
          </p>
          {/* Une seule région live, montée en permanence : l'attente, puis le nom de la carte dès
              qu'elle est dévoilée (masqué visuellement, la carte parle). */}
          <p role="status" className={shown ? 'sr-only' : styles.status}>
            {shown ? (
              `Carte dévoilée : ${card.name_base}`
            ) : (
              <span key={statusText} className={statusText === firstStatus ? styles.st : `${styles.st} ${styles.stIn}`}>
                {statusText}
              </span>
            )}
          </p>
        </div>
      </div>
    </div>
  );
}
