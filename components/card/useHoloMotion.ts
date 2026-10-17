'use client';

// Mouvement du holo d'une carte (issue #153, PR b) : écrit les variables CSS
// `--px --py --bx --by --fc --op --rx --ry` sur l'élément de la carte. Une boucle
// rAF ne tourne que pendant une démonstration ou un mouvement du ressort ; en mode
// `static`, rien n'est écouté ni animé. Le CSS (`CardBase.module.css`) lit ces
// variables : aucune animation CSS infinie. Pas de gyroscope, jamais de
// `preventDefault` (le swipe de retournement du plein écran reste libre).

import { useEffect, useMemo, useRef, type PointerEvent, type PointerEventHandler, type RefObject } from 'react';
import { HOLO, Spring, demoTarget, holoVars, type HoloMode } from '@/lib/holo-motion';

export interface HoloMotionOptions {
  /** Suspend la démonstration (carte retournée, plein écran ouvert…). À la reprise, la suivante part `REPEAT_GAP_MS` plus tard. */
  paused?: boolean;
  /** `false` : le hook ne fait rien (ex. SR hors plein écran). */
  enabled?: boolean;
}

export interface HoloHandlers {
  onPointerMove?: PointerEventHandler;
  onPointerDown?: PointerEventHandler;
  onPointerUp?: PointerEventHandler;
  onPointerLeave?: PointerEventHandler;
  onPointerCancel?: PointerEventHandler;
}

const REST = { x: 50, y: 50 } as const;
// Position du reflet figé (mouvement réduit), la même que les valeurs par défaut du CSS.
const REDUCED = { x: 35, y: 25 } as const;

interface Controller {
  setPaused(paused: boolean): void;
  move(e: PointerEvent): void;
  leave(): void;
  dispose(): void;
}

function prefersReducedMotion(): boolean {
  // jsdom n'a pas matchMedia : sans lui, on considère que le mouvement est permis.
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function writeVars(el: HTMLElement, x: number, y: number, op: number): void {
  const vars = holoVars(x, y, op);
  for (const name of Object.keys(vars) as (keyof typeof vars)[]) el.style.setProperty(name, vars[name]);
}

function createController(el: () => HTMLElement | null, mode: HoloMode, initiallyPaused: boolean): Controller {
  const sx = new Spring(REST.x, HOLO.RETURN.k, HOLO.RETURN.d);
  const sy = new Spring(REST.y, HOLO.RETURN.k, HOLO.RETURN.d);
  const so = new Spring(HOLO.REST_OPACITY, HOLO.RETURN.k, HOLO.RETURN.d);
  const springs = [sx, sy, so];

  let disposed = false;
  let paused = initiallyPaused;
  let raf = 0;
  // Date de la dernière image (null : boucle arrêtée, la première image compte pour un pas à 60 i/s).
  let lastTick: number | null = null;
  let demoStart: number | null = null;
  let played = false;
  let demoTimer: ReturnType<typeof setTimeout> | null = null;
  let leaveTimer: ReturnType<typeof setTimeout> | null = null;

  const suspended = () => paused || document.hidden;

  const setSprings = (p: { k: number; d: number }) => {
    for (const s of springs) {
      s.k = p.k;
      s.d = p.d;
    }
  };

  const goRest = () => {
    sx.target = REST.x;
    sy.target = REST.y;
    so.target = HOLO.REST_OPACITY;
  };

  const clearTimers = () => {
    if (demoTimer !== null) clearTimeout(demoTimer);
    if (leaveTimer !== null) clearTimeout(leaveTimer);
    demoTimer = null;
    leaveTimer = null;
  };

  const stopLoop = () => {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    lastTick = null;
  };

  const scheduleDemo = (delay: number) => {
    if (demoTimer !== null) clearTimeout(demoTimer);
    demoTimer = setTimeout(startDemo, delay);
  };

  const endDemo = () => {
    demoStart = null;
    played = true;
    setSprings(HOLO.RETURN);
    goRest();
    if (mode === 'demo-repeat') scheduleDemo(HOLO.REPEAT_GAP_MS);
  };

  const tick = () => {
    raf = 0;
    if (disposed) return;
    const target = el();
    if (!target) return;

    // Le ressort intègre le temps réel écoulé (indépendant de la cadence d'affichage) ;
    // la trajectoire de démonstration, elle, est pilotée par le temps (`t = écoulé / DEMO_MS`).
    const now = performance.now();
    const dt = lastTick === null ? 1000 / 60 : now - lastTick;
    lastTick = now;

    if (demoStart !== null) {
      const t = (now - demoStart) / HOLO.DEMO_MS;
      if (t >= 1) {
        endDemo();
      } else {
        const d = demoTarget(t);
        sx.target = d.x;
        sy.target = d.y;
        so.target = d.op;
      }
    }

    let moving = false;
    for (const s of springs) if (s.step(dt)) moving = true;
    writeVars(target, sx.value, sy.value, so.value);
    if (moving || demoStart !== null) raf = requestAnimationFrame(tick);
    else lastTick = null;
  };

  const kick = () => {
    if (!raf && !disposed) raf = requestAnimationFrame(tick);
  };

  function startDemo() {
    demoTimer = null;
    if (disposed || suspended()) return;
    demoStart = performance.now();
    setSprings(HOLO.DEMO);
    kick();
  }

  // Suspension : plus de démonstration ni de minuteur, retour immédiat au repos.
  const suspend = () => {
    clearTimers();
    stopLoop();
    demoStart = null;
    setSprings(HOLO.RETURN);
    sx.value = sx.target = REST.x;
    sy.value = sy.target = REST.y;
    so.value = so.target = HOLO.REST_OPACITY;
    sx.velocity = sy.velocity = so.velocity = 0;
    const target = el();
    if (target) writeVars(target, REST.x, REST.y, HOLO.REST_OPACITY);
  };

  // Reprise après une suspension : en `demo-repeat`, la prochaine démonstration
  // attend l'intervalle complet (jamais de rafale au retour sur l'onglet) ; les
  // autres modes ne rejouent que la démonstration d'ouverture si elle n'a pas eu lieu.
  const resume = () => {
    if (mode === 'demo-repeat') scheduleDemo(HOLO.REPEAT_GAP_MS);
    else if (!played) scheduleDemo(HOLO.DEMO_DELAY_MS);
  };

  const onVisibility = () => {
    if (suspended()) suspend();
    else resume();
  };
  document.addEventListener('visibilitychange', onVisibility);

  if (suspended()) suspend();
  else scheduleDemo(HOLO.DEMO_DELAY_MS);

  return {
    setPaused(next) {
      if (next === paused || disposed) return;
      paused = next;
      if (suspended()) suspend();
      else resume();
    },

    move(e) {
      const target = el();
      if (disposed || !target || suspended()) return;
      const r = target.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      if (demoStart !== null) {
        demoStart = null;
        played = true;
      }
      if (demoTimer !== null) clearTimeout(demoTimer);
      demoTimer = null;
      if (leaveTimer !== null) clearTimeout(leaveTimer);
      leaveTimer = null;
      sx.target = Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100));
      sy.target = Math.max(0, Math.min(100, ((e.clientY - r.top) / r.height) * 100));
      so.target = 1;
      setSprings(HOLO.FOLLOW);
      kick();
    },

    leave() {
      if (disposed) return;
      if (leaveTimer !== null) clearTimeout(leaveTimer);
      leaveTimer = setTimeout(() => {
        leaveTimer = null;
        if (disposed) return;
        setSprings(HOLO.RETURN);
        goRest();
        kick();
      }, HOLO.LEAVE_DELAY_MS);
    },

    dispose() {
      disposed = true;
      document.removeEventListener('visibilitychange', onVisibility);
      clearTimers();
      stopLoop();
    },
  };
}

export function useHoloMotion(
  ref: RefObject<HTMLElement | null>,
  mode: HoloMode,
  options: HoloMotionOptions = {},
): HoloHandlers {
  const { paused = false, enabled = true } = options;
  const active = enabled && mode !== 'static';
  const controllerRef = useRef<Controller | null>(null);
  const pausedRef = useRef(paused);

  // Avant l'effet principal : au montage, il lit la valeur déjà à jour.
  useEffect(() => {
    pausedRef.current = paused;
    controllerRef.current?.setPaused(paused);
  }, [paused]);

  useEffect(() => {
    if (!active) return;
    const el = ref.current;
    if (!el) return;
    if (prefersReducedMotion()) {
      writeVars(el, REDUCED.x, REDUCED.y, HOLO.REST_OPACITY);
      return;
    }
    const controller = createController(() => ref.current, mode, pausedRef.current);
    controllerRef.current = controller;
    return () => {
      controller.dispose();
      controllerRef.current = null;
    };
  }, [active, mode, ref]);

  return useMemo<HoloHandlers>(() => {
    if (!active || mode !== 'interactive') return {};
    const move: PointerEventHandler = e => controllerRef.current?.move(e);
    const leave: PointerEventHandler = () => controllerRef.current?.leave();
    return {
      onPointerMove: move,
      onPointerDown: e => {
        // La capture garde le suivi quand le doigt ou la souris sort de la carte.
        e.currentTarget.setPointerCapture?.(e.pointerId);
        move(e);
      },
      onPointerUp: leave,
      onPointerLeave: leave,
      onPointerCancel: leave,
    };
  }, [active, mode]);
}
