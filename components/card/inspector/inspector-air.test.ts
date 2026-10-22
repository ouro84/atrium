// components/card/inspector/inspector-air.test.ts
// Lumière de la fiche de conservation (#195) : budget d'idle, rien sur téléphone de jour,
// longueurs relatives, et pause de l'air de la salle derrière tout dialogue (data-modal-open).
import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { airBudgetWarnings, countVisibleZones } from '@/lib/salle-air';
import { INSPECTOR_AIR } from './inspector-air';

describe('INSPECTOR_AIR', () => {
  it('au plus une couche par thème et par largeur ; aucune sur téléphone de jour', () => {
    expect(countVisibleZones(INSPECTOR_AIR, 'phone', 'day')).toBe(0);
    expect(countVisibleZones(INSPECTOR_AIR, 'phone', 'night')).toBe(1);
    expect(countVisibleZones(INSPECTOR_AIR, 'desktop', 'day')).toBe(1);
    expect(countVisibleZones(INSPECTOR_AIR, 'desktop', 'night')).toBe(1);
    expect(airBudgetWarnings(INSPECTOR_AIR)).toEqual([]);
  });

  it('soleil le jour (bureau), lampe la nuit ; longueurs relatives, jamais en pixels', () => {
    expect(INSPECTOR_AIR.map(z => z.layer).sort()).toEqual(['lamp', 'sun']);
    for (const zone of INSPECTOR_AIR) {
      for (const v of [zone.x, zone.y, zone.w, zone.h]) expect(v).not.toMatch(/px/);
      expect(zone.delay ?? 0).toBeGreaterThanOrEqual(0);
    }
    expect(INSPECTOR_AIR.find(z => z.layer === 'sun')!.mobile).toBeNull();
  });
});

describe('app/globals.css : air de la salle en pause derrière un dialogue', () => {
  it('html[data-modal-open] main [data-air] → animation-play-state: paused', () => {
    const css = readFileSync('app/globals.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const rule = css.match(/html\[data-modal-open\]\s+main\s+\[data-air\]\s*\{([^}]*)\}/);
    expect(rule).not.toBeNull();
    expect(rule![1]).toMatch(/animation-play-state:\s*paused/);
  });
});
