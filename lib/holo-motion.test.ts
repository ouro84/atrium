import { describe, it, expect } from 'vitest';
import { HOLO, Spring, demoTarget, holoVars } from './holo-motion';

const FRAME_60 = 1000 / 60;

describe('holoVars', () => {
  it('au centre : pointeur 50 %, parallaxe compressée, aucun tilt', () => {
    expect(holoVars(50, 50, 0.28)).toEqual({
      '--px': '50%',
      '--py': '50%',
      '--bx': '50%',
      '--by': '50%',
      '--fc': '0.000',
      '--op': '0.280',
      '--rx': '0.00deg',
      '--ry': '0.00deg',
    });
  });

  it('dans un coin : tilt ≈ ±14°, distance au centre plafonnée à 1', () => {
    const v = holoVars(100, 0, 1);
    expect(v['--bx']).toBe('63%');
    expect(v['--by']).toBe('33%');
    expect(v['--rx']).toBe('14.29deg');
    expect(v['--ry']).toBe('14.29deg');
    expect(v['--fc']).toBe('1.000');
  });

  it('arrondit les pourcentages non entiers à 2 décimales', () => {
    const v = holoVars(33.333, 66.666, 0.5);
    expect(v['--px']).toBe('33.33%');
    expect(v['--py']).toBe('66.67%');
  });

  it('n’émet jamais « -0.00deg »', () => {
    expect(holoVars(50, 50.001, 0)['--ry']).toBe('0.00deg');
  });
});

describe('demoTarget', () => {
  it('part et revient au centre, opacité maximale au milieu', () => {
    expect(demoTarget(0)).toEqual({ x: 50, y: 50, op: 0.25 });
    expect(demoTarget(1).x).toBeCloseTo(50, 5);
    expect(demoTarget(0.5).op).toBeCloseTo(1, 5);
  });

  it('reste dans la carte', () => {
    for (let t = 0; t <= 1; t += 0.01) {
      const p = demoTarget(t);
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(100);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeLessThanOrEqual(100);
    }
  });
});

describe('Spring', () => {
  it('converge vers sa cible et finit par s’arrêter', () => {
    const s = new Spring(0, HOLO.FOLLOW.k, HOLO.FOLLOW.d);
    s.target = 100;
    let n = 0;
    while (s.step(FRAME_60) && n < 10000) n++;
    expect(s.value).toBeCloseTo(100, 2);
    expect(n).toBeLessThan(10000);
  });

  it('immobile quand valeur = cible : step renvoie false', () => {
    const s = new Spring(42, HOLO.FOLLOW.k, HOLO.FOLLOW.d);
    expect(s.step(FRAME_60)).toBe(false);
    expect(s.value).toBe(42);
  });

  it('indépendant de la cadence : 60 pas de 16,67 ms et 12 pas de 83,3 ms donnent la même valeur', () => {
    const fast = new Spring(0, HOLO.DEMO.k, HOLO.DEMO.d);
    const slow = new Spring(0, HOLO.DEMO.k, HOLO.DEMO.d);
    fast.target = slow.target = 100;
    for (let i = 0; i < 60; i++) fast.step(1000 / 60);
    for (let i = 0; i < 12; i++) slow.step(1000 / 12);
    expect(Math.abs(fast.value - slow.value)).toBeLessThan(1e-3);
    expect(Math.abs(fast.velocity - slow.velocity)).toBeLessThan(1e-3);
  });

  it('un dt de 5000 ms est borné à 100 ms (onglet qui revient)', () => {
    const big = new Spring(0, HOLO.FOLLOW.k, HOLO.FOLLOW.d);
    const capped = new Spring(0, HOLO.FOLLOW.k, HOLO.FOLLOW.d);
    big.target = capped.target = 100;
    big.step(5000);
    capped.step(100);
    expect(big.value).toBeCloseTo(capped.value, 6);
  });

  it('un dt inférieur à un pas fixe n’avance pas mais le reste s’accumule', () => {
    const s = new Spring(0, HOLO.FOLLOW.k, HOLO.FOLLOW.d);
    s.target = 100;
    expect(s.step(10)).toBe(true);
    expect(s.value).toBe(0);
    s.step(10);
    expect(s.value).toBeGreaterThan(0);
  });
});
