// components/atelier/etabli/EtabliHandoff.tsx
// La passation de l'établi au graveur (issue #194, PR c ; spec §4.5). Posée par Etabli à la
// soumission valide : un calque fixe plein écran (portal sur body, au-dessus des barres de
// navigation, décoratif) qui
//   1. mesure la place de la plaque du graveur sur un fantôme portant la géométrie de la scène
//      (EtabliHandoff.module.css, comparé à RevealScene.module.css par son test) ;
//   2. fait glisser la plaque témoin de sa place dans l'établi jusque-là (FLIP en transform seul,
//      cubic-bezier(.4, 0, .2, 1), 920 ms sous 768 px, 950 ms au-dessus), pendant que le mur
//      recouvre la salle et la navigation ;
//   3. inscrit sur le fantôme la réglure, le cartel de l'indice et le statut, à la place exacte de
//      ceux de la scène (mêmes classes que RevealScene, état d'arrivée de l'entrée continue) ;
//   4. appelle `onArrived` à l'arrivée (le conteneur monte RevealOverlay, dessous) ; la scène
//      peinte, retire son mur et son fantôme (identiques à elle), laisse la plaque du moteur faire
//      son fondu d'entrée sous la plaque témoin, puis efface celle-ci : ses marques cèdent à la
//      plaque du graveur (décision (a)) ; enfin `onDone` (le conteneur le retire).
// Mouvement réduit : aucun trajet, la plaque est d'emblée à sa place ; le calque paraît en fondu
// de 200 ms et `onArrived` est appelé aussitôt. Sans Web Animations (jsdom), tout se résout
// immédiatement.
// Rien n'est atteignable pendant le trajet : un clic ou un lien suivi démonterait l'établi alors
// que /api/generate continue (carte créée sans reveal). Au pointeur, le calque prend les clics
// (`pointer-events: auto`) ; au clavier, il entre dans la pile des dialogues (dialog-stack), qui
// rend inerte tout autre enfant de body (barres de navigation comprises). À l'arrivée, le Dialog
// de RevealOverlay se pose au-dessus dans la pile, et le calque repasse en `pointer-events: none`
// pour ne pas prendre « Passer » pendant son propre fondu. Il quitte la pile au démontage.

'use client';

import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { RevealHint } from '@/lib/reveal';
import { STATUS_COPY, cartelText } from '@/lib/engraving/timeline';
import { pushDialog, removeDialog } from '@/components/ui/dialog-stack';
import { CabinetWall } from '../CabinetWall';
import scene from '../RevealScene.module.css';
import styles from './EtabliHandoff.module.css';

export interface EtabliHandoffProps {
  /** La plaque de l'établi au moment de la soumission (vignette ou pleine). */
  from: DOMRect;
  /** La plaque témoin, rendue à sa taille d'arrivée (EtabliPlate `still`). */
  plate: ReactNode;
  hint: RevealHint | null;
  reducedMotion: boolean;
  /** La plaque est à la place de celle du graveur : monter le reveal. */
  onArrived: () => void;
  /** Le calque s'est effacé au-dessus de la scène : le retirer. */
  onDone?: () => void;
}

export const HANDOFF_EASE = 'cubic-bezier(.4, 0, .2, 1)';
/** Trajet de la plaque : 920 ms sous 768 px (depuis la vignette), 950 ms au bureau. */
export const HANDOFF_TRAVEL_MS = { mobile: 920, desktop: 950 } as const;
/** Le mur recouvre la salle et la navigation (prototype e3 : 200 ms au téléphone, 380 au bureau). */
const WALL_FADE_MS = { mobile: 200, desktop: 380 } as const;
/** Mouvement réduit : le calque paraît d'un fondu. */
const REDUCED_FADE_MS = 200;
/** La scène peinte dessous, le mur et le fantôme (identiques à elle) se retirent d'un coup ; la
 *  plaque témoin s'efface en 360 ms, une fois la plaque du moteur entière dessous : son fondu
 *  d'entrée dure 360 ms (WebGL), 900 ms pour l'image fixe du mouvement réduit (le calque a déjà paru
 *  200 ms). Fondre les deux plaques en même temps creusait le cuivre (≈ 72 % de couverture à
 *  mi-course) ; garder le fantôme pendant le fondu superposait son cartel à celui de la carte quand
 *  elle arrive vite. */
const LEAVE_MS = 360;
const LEAVE_DELAY_MS = { motion: 360, reduced: 700 } as const;

const CROP_MARKS = [
  ['cmTl', 'cmH'], ['cmTl', 'cmV'], ['cmTr', 'cmH'], ['cmTr', 'cmV'],
  ['cmBl', 'cmH'], ['cmBl', 'cmV'], ['cmBr', 'cmH'], ['cmBr', 'cmV'],
] as const;

function isDesktop(): boolean {
  return typeof window.matchMedia !== 'function' || window.matchMedia('(min-width: 768px)').matches;
}

type Animatable = HTMLElement & { animate?: HTMLElement['animate'] };

export function EtabliHandoff({ from, plate, hint, reducedMotion, onArrived, onDone }: EtabliHandoffProps) {
  const layerRef = useRef<HTMLDivElement>(null);
  const wallRef = useRef<HTMLDivElement>(null);
  const ghostRef = useRef<HTMLDivElement>(null);
  const slotRef = useRef<HTMLDivElement>(null);
  const plateRef = useRef<HTMLDivElement>(null);
  const festonRef = useRef<HTMLDivElement>(null);
  const shadowRef = useRef<HTMLDivElement>(null);
  const cropRef = useRef<HTMLDivElement>(null);
  const guideRef = useRef<HTMLElement>(null);
  const hintRef = useRef<HTMLParagraphElement>(null);
  const statusRef = useRef<HTMLParagraphElement>(null);

  // Rappels et rectangle de départ lus au montage : un parent qui les recrée ne relance rien.
  const latest = useRef({ from, reducedMotion, onArrived, onDone });
  useLayoutEffect(() => {
    latest.current = { from, reducedMotion, onArrived, onDone };
  });
  // Une seule arrivée et une seule fin, même si StrictMode rejoue l'effet.
  const calledRef = useRef({ arrived: false, done: false });

  // Le reste de la page est inerte tant que le calque est monté (déclaré avant l'effet du trajet :
  // en mouvement réduit, l'arrivée est immédiate et le Dialog du reveal doit se poser au-dessus).
  useLayoutEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;
    pushDialog(layer);
    return () => removeDialog(layer);
  }, []);

  useLayoutEffect(() => {
    const layer = layerRef.current;
    const slot = slotRef.current;
    const plateEl = plateRef.current;
    if (!layer || !slot || !plateEl) return;
    const { from: start, reducedMotion: reduced } = latest.current;
    const running: Animation[] = [];
    let alive = true;

    const arrive = () => {
      if (!alive || calledRef.current.arrived) return;
      calledRef.current.arrived = true;
      // L'overlay monte dessous : ses boutons doivent recevoir les clics pendant le fondu du calque.
      layer.style.pointerEvents = 'none';
      latest.current.onArrived();
    };
    const done = () => {
      if (!alive || calledRef.current.done) return;
      calledRef.current.done = true;
      latest.current.onDone?.();
    };
    /** Anime si le navigateur le sait ; sinon l'état final est déjà posé et `then` part aussitôt. */
    const play = (
      el: Animatable,
      keyframes: Keyframe[],
      options: KeyframeAnimationOptions,
      then?: () => void
    ): void => {
      if (typeof el.animate !== 'function') {
        then?.();
        return;
      }
      const anim = el.animate(keyframes, options);
      running.push(anim);
      if (then) anim.onfinish = then;
    };
    const fadeOut = () => {
      for (const el of [wallRef.current, ghostRef.current]) if (el) el.style.visibility = 'hidden';
      play(
        plateEl,
        [{ opacity: 1 }, { opacity: 0 }],
        {
          duration: LEAVE_MS,
          delay: reduced ? LEAVE_DELAY_MS.reduced : LEAVE_DELAY_MS.motion,
          easing: 'ease-in-out',
          fill: 'forwards',
        },
        done
      );
    };
    // Le montage de la scène est une longue tâche (moteur, shader) : le calque ne s'efface qu'une
    // fois la scène peinte dessous (deux images plus tard), sinon le compositeur pourrait le fondre
    // sur la salle avant qu'elle ne paraisse.
    let frame = 0;
    const leave = () => {
      if (typeof layer.animate !== 'function' || typeof window.requestAnimationFrame !== 'function') {
        fadeOut();
        return;
      }
      frame = window.requestAnimationFrame(() => {
        frame = window.requestAnimationFrame(() => {
          frame = 0;
          if (alive) fadeOut();
        });
      });
    };

    // 1. La place de la plaque du graveur : le rectangle du fantôme (échelle de la colonne comprise).
    const to = slot.getBoundingClientRect();
    plateEl.style.left = `${to.left}px`;
    plateEl.style.top = `${to.top}px`;
    plateEl.style.width = `${to.width}px`;
    // La plaque témoin se dimensionne sur --etabli-plate-w (et sa variante de bureau).
    plateEl.style.setProperty('--etabli-plate-w', `${to.width}px`);
    plateEl.style.setProperty('--etabli-plate-w-desktop', `${to.width}px`);

    // État d'arrivée du fantôme : celui que la scène pose en entrée continue (engine.ts, waiting).
    const visible = [festonRef.current, shadowRef.current, cropRef.current];
    for (const el of visible) if (el) el.style.opacity = '1';
    if (guideRef.current) {
      guideRef.current.style.opacity = '1';
      guideRef.current.style.transform = 'none';
    }

    if (reduced) {
      // Aucun trajet : la plaque est à sa place, le calque paraît, la scène est montée dessous.
      arrive();
      play(layer, [{ opacity: 0 }, { opacity: 1 }], { duration: REDUCED_FADE_MS, easing: 'ease-out' }, leave);
      return () => {
        alive = false;
        if (frame) window.cancelAnimationFrame(frame);
        for (const a of running) a.cancel();
      };
    }

    const desktop = isDesktop();
    const travel = desktop ? HANDOFF_TRAVEL_MS.desktop : HANDOFF_TRAVEL_MS.mobile;
    const wallFade = desktop ? WALL_FADE_MS.desktop : WALL_FADE_MS.mobile;
    const fadeIn = (el: HTMLElement | null, delay: number, duration: number) => {
      if (el) play(el, [{ opacity: 0 }, { opacity: 1 }], { duration, delay, easing: 'ease-out', fill: 'backwards' });
    };

    // 2. Le mur recouvre la salle et la navigation ; la lampe, l'ombre et les traits de coupe
    //    paraissent à l'arrivée ; la réglure se trace, puis le cartel, puis le statut.
    fadeIn(wallRef.current, 0, wallFade);
    fadeIn(festonRef.current, travel * 0.3, travel * 0.7);
    fadeIn(shadowRef.current, travel * 0.3, travel * 0.7);
    fadeIn(cropRef.current, travel * 0.6, travel * 0.4);
    if (guideRef.current) {
      play(guideRef.current, [{ transform: 'scaleX(0)' }, { transform: 'none' }], {
        duration: travel * 0.5,
        delay: travel * 0.3,
        easing: HANDOFF_EASE,
        fill: 'backwards',
      });
    }
    fadeIn(hintRef.current, travel * 0.45, travel * 0.45);
    fadeIn(statusRef.current, travel * 0.6, travel * 0.4);

    // 3. Le trajet de la plaque : de la plaque de l'établi à celle du graveur.
    const scale = to.width > 0 ? start.width / to.width : 1;
    const dx = start.left - to.left;
    const dy = start.top - to.top;
    play(
      plateEl,
      [{ transform: `translate(${dx}px, ${dy}px) scale(${scale})` }, { transform: 'none' }],
      { duration: travel, easing: HANDOFF_EASE },
      () => {
        arrive();
        leave();
      }
    );

    return () => {
      alive = false;
      if (frame) window.cancelAnimationFrame(frame);
      for (const a of running) a.cancel();
    };
  }, []);

  const hintText = hint ? (hint.rarity ? cartelText(hint.rarity, hint.typeLabel) : hint.typeLabel) : null;

  return createPortal(
    <div ref={layerRef} className={styles.layer} data-etabli-handoff="" aria-hidden="true">
      <div ref={wallRef} className={styles.wall} data-handoff-part="wall">
        <CabinetWall still />
      </div>

      {/* Le fantôme : la colonne de la scène, à l'état d'arrivée de l'entrée continue. */}
      <div ref={ghostRef} className={styles.ghost} data-handoff-part="ghost">
        <div className={scene.col}>
          <div ref={festonRef} className={scene.feston}>
            <i className={scene.festonIn} />
          </div>
          <div ref={shadowRef} className={scene.shadow} />
          <div ref={slotRef} className={scene.slot}>
            <div ref={cropRef} className={scene.crop}>
              {CROP_MARKS.map(([corner, axis]) => (
                <i key={`${corner}-${axis}`} className={`${scene.cm} ${scene[corner]} ${scene[axis]}`} />
              ))}
            </div>
          </div>
          <div className={scene.insc}>
            <i ref={guideRef} className={scene.iGuide} />
            <div className={scene.iRow}>
              {/* Le cachet est invisible avant la carte, mais il tient sa place dans la rangée. */}
              <span className={scene.seal}>
                <i className={scene.sealD} />
              </span>
              <div className={scene.iTexts}>
                {hintText ? (
                  <p ref={hintRef} data-hint="" className={scene.iHint}>
                    {hintText}
                  </p>
                ) : null}
                <p className={scene.iText} />
              </div>
            </div>
            <p ref={statusRef} className={scene.status}>
              <span className={scene.st}>{STATUS_COPY.composing}</span>
            </p>
          </div>
        </div>
      </div>

      <div ref={plateRef} className={styles.plate} data-handoff-part="plate">
        {plate}
      </div>
    </div>,
    document.body
  );
}
