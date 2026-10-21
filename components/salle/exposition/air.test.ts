// components/salle/exposition/air.test.ts
// Zones d'air de l'Exposition (#190) : budget d'idle, téléphone seulement, longueurs relatives.
import { describe, it, expect } from 'vitest';
import { airBudgetWarnings, countVisibleZones } from '@/lib/salle-air';
import { EXPOSITION_AIR_MOBILE as zones } from './air';

describe('EXPOSITION_AIR_MOBILE', () => {
  it('exactement trois zones, dans les couches leaves, lamp, motes (aucune zone sun)', () => {
    expect(zones.map(z => z.layer)).toEqual(['leaves', 'lamp', 'motes']);
  });

  it('respecte le budget d’idle (aucun avertissement)', () => {
    expect(airBudgetWarnings(zones)).toEqual([]);
  });

  it('téléphone : une couronne de plus, jour comme nuit, ne dépasse pas 3 couches', () => {
    expect(countVisibleZones(zones, 'phone', 'night') + 1).toBeLessThanOrEqual(3);
    expect(countVisibleZones(zones, 'phone', 'day') + 1).toBeLessThanOrEqual(3);
  });

  it('bureau : aucune zone (desktop: null), la lumière est dans les couronnes des montages', () => {
    expect(countVisibleZones(zones, 'desktop', 'day')).toBe(0);
    expect(countVisibleZones(zones, 'desktop', 'night')).toBe(0);
    for (const zone of zones) expect(zone.desktop).toBeNull();
  });

  it('respiration valide : période > 0, délai >= 0 (Air l’écrit négatif), 0 <= lo < hi <= 1', () => {
    for (const z of zones) {
      expect(z.period).toBeGreaterThan(0);
      expect(z.delay ?? 0).toBeGreaterThanOrEqual(0);
      expect(z.lo).toBeGreaterThanOrEqual(0);
      expect(z.lo).toBeLessThan(z.hi);
      expect(z.hi).toBeLessThanOrEqual(1);
    }
  });

  it('longueurs relatives au conteneur : % ou calc()/min(), jamais un pixel absolu seul', () => {
    for (const z of zones) {
      for (const value of [z.x, z.y, z.w, z.h]) {
        expect(value, `${z.layer} : ${value}`).toMatch(/%$|^(calc|min|max|clamp)\(/);
      }
    }
  });
});
