import { describe, it, expect } from 'vitest';
import { getStage, getShineTier, getProgressPercent } from './card-evolution';

describe('getStage', () => {
  it('returns base when questsTotal is 0', () => {
    expect(getStage(0, 0)).toBe('base');
  });

  it('returns base for 0–3 completed', () => {
    expect(getStage(0, 10)).toBe('base');
    expect(getStage(1, 10)).toBe('base');
    expect(getStage(3, 10)).toBe('base');
  });

  it('returns nv1 for 4–9 completed', () => {
    expect(getStage(4, 10)).toBe('nv1');
    expect(getStage(7, 12)).toBe('nv1');
    expect(getStage(9, 15)).toBe('nv1');
  });

  it('returns nv2 for 10+ completed, including at 100%', () => {
    expect(getStage(10, 15)).toBe('nv2');
    expect(getStage(12, 15)).toBe('nv2');
    expect(getStage(14, 15)).toBe('nv2');
    expect(getStage(10, 10)).toBe('nv2');
    expect(getStage(15, 15)).toBe('nv2');
  });

  it('small project (3 quests total) caps at base even at 100%', () => {
    expect(getStage(0, 3)).toBe('base');
    expect(getStage(2, 3)).toBe('base');
    expect(getStage(3, 3)).toBe('base');
  });
});

describe('getShineTier', () => {
  it('SR → none', () => {
    expect(getShineTier('SR')).toBe('none');
  });

  it('SSR → none', () => {
    expect(getShineTier('SSR')).toBe('none');
  });

  it('UR → holo', () => {
    expect(getShineTier('UR')).toBe('holo');
  });

  it('LR → holo-supreme', () => {
    expect(getShineTier('LR')).toBe('holo-supreme');
  });
});

describe('getProgressPercent', () => {
  it('returns 0 when questsTotal is 0', () => {
    expect(getProgressPercent(0, 0)).toBe(0);
  });

  it('returns 0 when nothing completed', () => {
    expect(getProgressPercent(0, 10)).toBe(0);
  });

  it('returns 100 when all completed', () => {
    expect(getProgressPercent(10, 10)).toBe(100);
  });

  it('rounds to nearest integer', () => {
    expect(getProgressPercent(1, 3)).toBe(33);
    expect(getProgressPercent(2, 3)).toBe(67);
    expect(getProgressPercent(7, 12)).toBe(58);
  });
});

// P2 — bornes exactes + entrées adverses (tests de caractérisation :
// figent le comportement ACTUEL, y compris les cas non clampés).
describe('getStage — bornes exactes (U-05)', () => {
  it('transition 3→4 : 3 cochées = base, 4 = nv1', () => {
    expect(getStage(3, 10)).toBe('base');
    expect(getStage(4, 10)).toBe('nv1');
  });
  it('transition 9→10 : 9 = nv1, 10 = nv2', () => {
    expect(getStage(9, 15)).toBe('nv1');
    expect(getStage(10, 15)).toBe('nv2');
  });
  it('total 4 rend nv1 atteignable même à 100% ; total 15 rend nv2 atteignable', () => {
    expect(getStage(4, 4)).toBe('nv1');
    expect(getStage(10, 15)).toBe('nv2');
  });
});

describe('getStage — entrées adverses (U-06)', () => {
  it('overshoot completed > total → seuils absolus toujours appliqués', () => {
    expect(getStage(5, 3)).toBe('nv1');
    expect(getStage(11, 3)).toBe('nv2');
  });
  it('completed négatif → base', () => {
    expect(getStage(-1, 5)).toBe('base');
  });
  it('NaN sur completed → base ; NaN sur total → non nul, seuils numériques appliqués', () => {
    expect(getStage(Number.NaN, 5)).toBe('base');
    // total NaN : NaN===0 est faux, donc les seuils sur completed s'appliquent.
    expect(getStage(5, Number.NaN)).toBe('nv1');
  });
});

describe('getProgressPercent — entrées adverses (U-08)', () => {
  it('total 0 → 0 même si completed > 0', () => {
    expect(getProgressPercent(3, 0)).toBe(0);
  });
  it('NON clampé côté logique pure : overshoot > 100 (le clamp est dans CardBase)', () => {
    expect(getProgressPercent(5, 3)).toBe(167);
  });
  it('valeurs négatives → pourcentage négatif (non clampé)', () => {
    expect(getProgressPercent(-2, 4)).toBe(-50);
  });
});
