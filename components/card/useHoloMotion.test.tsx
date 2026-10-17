// @vitest-environment jsdom
// components/card/useHoloMotion.test.tsx
// Hook de mouvement holo (#153) : démonstration, ressort, pause, démontage,
// mouvement réduit. Horloge simulée (setTimeout, rAF, performance).

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, cleanup, fireEvent, act } from '@testing-library/react';
import { useRef } from 'react';
import { useHoloMotion } from './useHoloMotion';
import type { HoloMode } from '@/lib/holo-motion';

function Probe({ mode, paused, enabled }: { mode: HoloMode; paused?: boolean; enabled?: boolean }) {
  const ref = useRef<HTMLElement>(null);
  const handlers = useHoloMotion(ref, mode, { paused, enabled });
  return <article ref={ref} data-testid="card" {...handlers} />;
}

let hidden = false;
function setHidden(next: boolean) {
  hidden = next;
  document.dispatchEvent(new Event('visibilitychange'));
}

const FRAME_MS = 16;

/** Avance l'horloge image par image et relève `--op` et `--rx` à chaque pas. */
function run(el: HTMLElement, ms: number, log: { t: number; op: number; rx: number }[] = [], t0 = 0) {
  for (let t = 0; t < ms; t += FRAME_MS) {
    act(() => {
      vi.advanceTimersByTime(FRAME_MS);
    });
    log.push({
      t: t0 + t + FRAME_MS,
      op: Number(el.style.getPropertyValue('--op') || 'NaN'),
      rx: parseFloat(el.style.getPropertyValue('--rx') || 'NaN'),
    });
  }
  return log;
}

/** Fronts montants de l'opacité : début de chaque démonstration (heure simulée). */
function demoStarts(log: { t: number; op: number }[]): number[] {
  const starts: number[] = [];
  let armed = true;
  for (const p of log) {
    if (p.op < 0.4) armed = true;
    else if (armed && p.op > 0.6) {
      starts.push(p.t);
      armed = false;
    }
  }
  return starts;
}

beforeEach(() => {
  hidden = false;
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('useHoloMotion', () => {
  it('sans window.matchMedia (jsdom brut), aucun montage ne lève d’exception', () => {
    expect(typeof window.matchMedia).not.toBe('function');
    for (const mode of ['static', 'demo', 'demo-repeat', 'interactive'] as const) {
      expect(() => render(<Probe mode={mode} />)).not.toThrow();
      cleanup();
    }
  });

  it('static : aucune variable posée après 20 s', () => {
    const { getByTestId } = render(<Probe mode="static" />);
    const el = getByTestId('card');
    run(el, 20000);
    expect(el.getAttribute('style')).toBeNull();
  });

  it('enabled: false : ne fait rien, même en démonstration', () => {
    const { getByTestId } = render(<Probe mode="demo" enabled={false} />);
    const el = getByTestId('card');
    run(el, 10000);
    expect(el.getAttribute('style')).toBeNull();
  });

  it('demo : une seule démonstration, opacité > 0.9 au sommet, retour sous 0.3 vers 8 s', () => {
    const { getByTestId } = render(<Probe mode="demo" />);
    const el = getByTestId('card');
    const log = run(el, 8000);
    expect(Math.max(...log.map(p => p.op).filter(op => !Number.isNaN(op)))).toBeGreaterThan(0.9);
    expect(log[log.length - 1].op).toBeLessThan(0.3);
    const more = run(el, 22000, [], 8000);
    expect(demoStarts(more)).toEqual([]);
  });

  it('cadence lente (12 i/s) : la démonstration atteint quand même --op > 0.9 et |--rx| > 6°', () => {
    // rAF simulé à 12 images/s : le ressort doit intégrer le temps réel, pas compter les images.
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) =>
      setTimeout(() => cb(performance.now()), 1000 / 12) as unknown as number);
    vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id));
    const { getByTestId } = render(<Probe mode="demo" />);
    const el = getByTestId('card');
    let maxOp = 0;
    let maxRx = 0;
    for (let t = 0; t < 5000; t += 20) {
      act(() => {
        vi.advanceTimersByTime(20);
      });
      const op = Number(el.style.getPropertyValue('--op'));
      const rx = Math.abs(parseFloat(el.style.getPropertyValue('--rx')));
      if (!Number.isNaN(op)) maxOp = Math.max(maxOp, op);
      if (!Number.isNaN(rx)) maxRx = Math.max(maxRx, rx);
    }
    expect(maxOp).toBeGreaterThan(0.9);
    expect(maxRx).toBeGreaterThan(6);
  });

  it('demo-repeat : deux démonstrations séparées d’au moins 10 s', () => {
    const { getByTestId } = render(<Probe mode="demo-repeat" />);
    const log = run(getByTestId('card'), 30000);
    const starts = demoStarts(log);
    expect(starts.length).toBeGreaterThanOrEqual(2);
    // Début de la 2e − fin de la 1re (début + 3,2 s) ≥ 10 s.
    expect(starts[1] - (starts[0] + 3200)).toBeGreaterThanOrEqual(9500);
  });

  it('demo-repeat : paused coupe tout, la reprise relance 10 s plus tard', () => {
    const { getByTestId, rerender } = render(<Probe mode="demo-repeat" paused />);
    const el = getByTestId('card');
    expect(demoStarts(run(el, 25000))).toEqual([]);

    rerender(<Probe mode="demo-repeat" paused={false} />);
    const log = run(el, 25000, [], 25000);
    const starts = demoStarts(log);
    expect(starts.length).toBeGreaterThanOrEqual(1);
    expect(starts[0] - 25000).toBeGreaterThanOrEqual(10000);
  });

  it('demo-repeat : paused en pleine démonstration la stoppe et ramène au repos', () => {
    const { getByTestId, rerender } = render(<Probe mode="demo-repeat" />);
    const el = getByTestId('card');
    run(el, 2000);
    expect(Number(el.style.getPropertyValue('--op'))).toBeGreaterThan(0.5);
    rerender(<Probe mode="demo-repeat" paused />);
    expect(el.style.getPropertyValue('--op')).toBe('0.280');
    expect(el.style.getPropertyValue('--rx')).toBe('0.00deg');
    expect(demoStarts(run(el, 20000, [], 2000))).toEqual([]);
  });

  it('onglet caché : aucune démonstration pendant, une seule 10 s après le retour (pas de rafale)', () => {
    const { getByTestId } = render(<Probe mode="demo-repeat" />);
    const el = getByTestId('card');
    run(el, 1500);
    act(() => setHidden(true));
    expect(demoStarts(run(el, 40000, [], 1500))).toEqual([]);
    act(() => setHidden(false));
    const log = run(el, 20000, [], 41500);
    const starts = demoStarts(log);
    expect(starts.length).toBe(1);
    expect(starts[0] - 41500).toBeGreaterThanOrEqual(10000);
  });

  it('démontage en pleine démonstration : rAF annulé, plus aucune écriture, aucune erreur', () => {
    const cancel = vi.spyOn(window, 'cancelAnimationFrame');
    const { getByTestId, unmount } = render(<Probe mode="demo-repeat" />);
    const el = getByTestId('card');
    run(el, 2000);
    const setProperty = vi.spyOn(el.style, 'setProperty');
    unmount();
    expect(cancel).toHaveBeenCalled();
    expect(() => run(el, 30000)).not.toThrow();
    expect(setProperty).not.toHaveBeenCalled();
  });

  it('prefers-reduced-motion : opacité de repos, aucune démonstration, handlers sans effet', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce'), media: query }));
    const { getByTestId } = render(<Probe mode="interactive" />);
    const el = getByTestId('card');
    expect(el.style.getPropertyValue('--op')).toBe('0.280');
    const setProperty = vi.spyOn(el.style, 'setProperty');
    vi.spyOn(el, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 200, height: 280, right: 200, bottom: 280, x: 0, y: 0, toJSON: () => ({}) });
    fireEvent.pointerMove(el, { clientX: 200, clientY: 0 });
    run(el, 10000);
    expect(setProperty).not.toHaveBeenCalled();
    expect(el.style.getPropertyValue('--op')).toBe('0.280');
  });

  it('interactive : le pointeur incline vers 14.29deg, la sortie ramène à 0.00deg après le délai', () => {
    const { getByTestId } = render(<Probe mode="interactive" />);
    const el = getByTestId('card');
    vi.spyOn(el, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 200, height: 280, right: 200, bottom: 280, x: 0, y: 0, toJSON: () => ({}) });
    el.setPointerCapture = vi.fn();

    // On laisse passer la démonstration d'ouverture, puis on prend la main.
    run(el, 500);
    fireEvent.pointerMove(el, { clientX: 200, clientY: 0, pointerId: 1 });
    run(el, 4000, [], 500);
    expect(parseFloat(el.style.getPropertyValue('--rx'))).toBeGreaterThan(13.5);
    expect(parseFloat(el.style.getPropertyValue('--ry'))).toBeGreaterThan(13.5);
    expect(Number(el.style.getPropertyValue('--op'))).toBeGreaterThan(0.95);

    fireEvent.pointerLeave(el, { pointerId: 1 });
    run(el, 15000, [], 4500);
    expect(Math.abs(parseFloat(el.style.getPropertyValue('--rx')))).toBeLessThan(0.5);
    expect(Number(el.style.getPropertyValue('--op'))).toBeLessThan(0.3);
  });

  it('interactive : le glisser n’appelle jamais preventDefault (le swipe de flip reste libre)', () => {
    const { getByTestId } = render(<Probe mode="interactive" />);
    const el = getByTestId('card');
    vi.spyOn(el, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 200, height: 280, right: 200, bottom: 280, x: 0, y: 0, toJSON: () => ({}) });
    const seen: boolean[] = [];
    for (const type of ['pointerdown', 'pointermove', 'pointerup'] as const) {
      const event = new Event(type, { bubbles: true, cancelable: true });
      Object.assign(event, { clientX: 100, clientY: 100, pointerId: 1 });
      act(() => {
        el.dispatchEvent(event);
      });
      seen.push(event.defaultPrevented);
    }
    expect(seen).toEqual([false, false, false]);
  });

  it('les modes démo n’exposent aucun gestionnaire de pointeur', () => {
    function Spy({ mode }: { mode: HoloMode }) {
      const ref = useRef<HTMLElement>(null);
      const handlers = useHoloMotion(ref, mode);
      return <article ref={ref} data-testid="card" data-keys={Object.keys(handlers).join(',')} />;
    }
    for (const mode of ['static', 'demo', 'demo-repeat'] as const) {
      const { getByTestId } = render(<Spy mode={mode} />);
      expect(getByTestId('card').getAttribute('data-keys')).toBe('');
      cleanup();
    }
    const { getByTestId } = render(<Spy mode="interactive" />);
    expect(getByTestId('card').getAttribute('data-keys')).toContain('onPointerMove');
  });
});
