// lib/exposition-lamp.test.ts
// Visée du projecteur et respiration des couronnes de l'Exposition (#190) : pur et déterministe.
import { describe, it, expect } from 'vitest';
import { BREATH_PERIODS, breathFor, lampAim, lampStyle } from './exposition-lamp';

const ids = Array.from({ length: 200 }, (_, i) => `card-${i}-${(i * 7919).toString(16)}`);

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

describe('lampAim', () => {
  it('est déterministe', () => {
    expect(lampAim('abc')).toEqual(lampAim('abc'));
  });

  it('reste dans les bornes sur 200 identifiants, avec de la variété', () => {
    const lxs = new Set<number>();
    for (const id of ids) {
      const { lx, ls, lo } = lampAim(id);
      expect(Number.isInteger(lx)).toBe(true);
      expect(lx).toBeGreaterThanOrEqual(-8);
      expect(lx).toBeLessThanOrEqual(8);
      expect(ls).toBeGreaterThanOrEqual(0.95);
      expect(ls).toBeLessThanOrEqual(1.05);
      expect(lo).toBeGreaterThanOrEqual(0.84);
      expect(lo).toBeLessThanOrEqual(1);
      lxs.add(lx);
    }
    expect(lxs.size).toBeGreaterThanOrEqual(10);
  });
});

describe('lampStyle', () => {
  it('rend --lx, --ls et --lo en chaînes avec leurs unités', () => {
    const { lx, ls, lo } = lampAim('abc');
    expect(lampStyle('abc')).toEqual({ '--lx': `${lx}px`, '--ls': String(ls), '--lo': String(lo) });
  });
});

describe('breathFor', () => {
  it('la nuit : indices pairs seulement (0, 2, 4)', () => {
    expect(breathFor(0).night).toBe(true);
    expect(breathFor(1).night).toBe(false);
    expect(breathFor(2).night).toBe(true);
    expect(breathFor(3).night).toBe(false);
    expect(breathFor(4).night).toBe(true);
  });

  it('les périodes, en dixièmes de seconde, sont premières entre elles deux à deux', () => {
    const tenths = BREATH_PERIODS.map(p => Math.round(p * 10));
    for (let i = 0; i < tenths.length; i++) {
      for (let j = i + 1; j < tenths.length; j++) expect(gcd(tenths[i], tenths[j]), `${tenths[i]} / ${tenths[j]}`).toBe(1);
    }
  });

  it('chaque délai est négatif (la couche démarre en milieu de course)', () => {
    for (let i = 0; i < 5; i++) expect(breathFor(i).delay).toBeLessThan(0);
  });

  it('retombe modulo 5', () => {
    expect(breathFor(7)).toEqual(breathFor(2));
    expect(breathFor(7).period).toBeGreaterThan(0);
  });
});
