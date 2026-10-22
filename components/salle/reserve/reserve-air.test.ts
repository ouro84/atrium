// components/salle/reserve/reserve-air.test.ts
// Zones d'air de la Réserve (#191) : téléphone de jour sans zone, budget d'idle, jamais de pixels absolus.

import { describe, it, expect } from 'vitest';
import { RESERVE_AIR } from './reserve-air';
import { AIR_LIMITS, airBudgetWarnings, countVisibleZones } from '@/lib/salle-air';

describe('RESERVE_AIR', () => {
  it('toute zone sun ou leaves a mobile: null (téléphone de jour retiré, spec §8.3)', () => {
    const day = RESERVE_AIR.filter(z => z.layer === 'sun' || z.layer === 'leaves');
    expect(day.length).toBeGreaterThan(0);
    for (const zone of day) expect(zone.mobile).toBeNull();
  });

  it('les zones visibles sur téléphone sont des lamp ou motes, au plus 3 ; au plus 6 sur bureau', () => {
    const phone = RESERVE_AIR.filter(z => z.mobile !== null);
    for (const zone of phone) expect(['lamp', 'motes']).toContain(zone.layer);
    for (const theme of ['day', 'night'] as const) {
      expect(countVisibleZones(RESERVE_AIR, 'phone', theme)).toBeLessThanOrEqual(AIR_LIMITS.phone);
      expect(countVisibleZones(RESERVE_AIR, 'desktop', theme)).toBeLessThanOrEqual(AIR_LIMITS.desktop);
    }
    expect(countVisibleZones(RESERVE_AIR, 'phone', 'day')).toBe(0);
    expect(airBudgetWarnings(RESERVE_AIR)).toEqual([]);
  });

  it('aucune valeur x, y, w, h (mobile comprise) ne contient « px »', () => {
    for (const zone of RESERVE_AIR) {
      const boxes = [zone, ...(zone.mobile ? [zone.mobile] : [])];
      for (const box of boxes) {
        for (const key of ['x', 'y', 'w', 'h'] as const) {
          const value = box[key];
          if (value !== undefined) expect(value, `${zone.layer}.${key}`).not.toMatch(/px/);
        }
      }
    }
  });

  it('lo < hi et period > 0 pour chaque zone (mobile comprise)', () => {
    for (const zone of RESERVE_AIR) {
      expect(zone.lo).toBeLessThan(zone.hi);
      expect(zone.period).toBeGreaterThan(0);
      if (zone.mobile) {
        const lo = zone.mobile.lo ?? zone.lo;
        const hi = zone.mobile.hi ?? zone.hi;
        expect(lo).toBeLessThan(hi);
      }
    }
  });

  it('delay est une magnitude positive (Air l’écrit en animation-delay négatif)', () => {
    for (const zone of RESERVE_AIR) expect(zone.delay ?? 0).toBeGreaterThanOrEqual(0);
  });
});
