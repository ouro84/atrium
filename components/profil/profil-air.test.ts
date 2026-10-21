import { describe, it, expect } from 'vitest';
import { airBudgetWarnings, airZoneStyle, countVisibleZones } from '@/lib/salle-air';
import { PROFIL_AIR } from './profil-air';

describe('PROFIL_AIR', () => {
  it('au plus 3 couches sur téléphone, 6 sur bureau, par thème', () => {
    expect(PROFIL_AIR.filter(z => z.mobile !== null).length).toBeLessThanOrEqual(3);
    expect(PROFIL_AIR.length).toBeLessThanOrEqual(6);
    expect(airBudgetWarnings(PROFIL_AIR)).toEqual([]);
    for (const theme of ['day', 'night'] as const) {
      expect(countVisibleZones(PROFIL_AIR, 'phone', theme)).toBeLessThanOrEqual(3);
      expect(countVisibleZones(PROFIL_AIR, 'desktop', theme)).toBeLessThanOrEqual(2);
    }
  });

  it('le jour sur téléphone n’a aucune zone', () => {
    expect(countVisibleZones(PROFIL_AIR, 'phone', 'day')).toBe(0);
    for (const z of PROFIL_AIR.filter(z => z.layer === 'sun' || z.layer === 'leaves')) {
      expect(z.mobile).toBeNull();
    }
  });

  it('pas d’ombre de feuillage sans source : le jour sur bureau est du soleil', () => {
    expect(PROFIL_AIR.some(z => z.layer === 'leaves')).toBe(false);
    expect(PROFIL_AIR.some(z => z.layer === 'sun')).toBe(true);
  });

  it('bornes d’opacité et période valides', () => {
    for (const z of PROFIL_AIR) {
      expect(z.lo).toBeGreaterThanOrEqual(0);
      expect(z.lo).toBeLessThan(z.hi);
      expect(z.hi).toBeLessThanOrEqual(1);
      expect(z.period).toBeGreaterThan(0);
    }
  });

  it('la lampe reste sous 0,75 de crête', () => {
    const lamp = PROFIL_AIR.find(z => z.layer === 'lamp');
    expect(lamp).toBeDefined();
    expect(lamp!.hi).toBeLessThanOrEqual(0.75);
  });

  it('les soleils sont désynchronisés, avec un délai rendu négatif et valide', () => {
    const suns = PROFIL_AIR.filter(z => z.layer === 'sun');
    expect(new Set(suns.map(z => z.delay ?? 0)).size).toBe(suns.length);
    for (const z of suns) expect(airZoneStyle(z)['--air-delay']).toMatch(/^-\d+(\.\d+)?s$/);
  });
});
