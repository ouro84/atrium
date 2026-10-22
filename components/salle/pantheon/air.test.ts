// components/salle/pantheon/air.test.ts
// Zones d'air du Panthéon (#193) : budget d'idle, aucune couche sur téléphone, longueurs relatives.
import { describe, it, expect } from 'vitest';
import { airBudgetWarnings, countVisibleZones } from '@/lib/salle-air';
import { airVariantFor, pantheonAirZones, type PantheonAirVariant } from './air';

const VARIANTS: PantheonAirVariant[] = ['nominal', 'hors-texte'];

describe('airVariantFor', () => {
  it('liste vide : nominal', () => expect(airVariantFor([])).toBe('nominal'));
  it('SR et LR : nominal', () => expect(airVariantFor([{ rarity: 'SR' }, { rarity: 'LR' }])).toBe('nominal'));
  it('UR et LR seulement : hors-texte', () => expect(airVariantFor([{ rarity: 'UR' }, { rarity: 'LR' }])).toBe('hors-texte'));
  it('une SSR parmi des UR : nominal', () => expect(airVariantFor([{ rarity: 'UR' }, { rarity: 'SSR' }])).toBe('nominal'));
});

describe.each(VARIANTS)('pantheonAirZones(%s)', variant => {
  const zones = pantheonAirZones(variant);

  it('au plus 6 zones, aucun avertissement de budget', () => {
    expect(zones.length).toBeLessThanOrEqual(6);
    expect(airBudgetWarnings(zones)).toEqual([]);
  });

  it('aucune couche sur téléphone (mobile: null partout)', () => {
    expect(zones.filter(z => z.mobile !== null)).toHaveLength(0);
    expect(countVisibleZones(zones, 'phone', 'day')).toBe(0);
    expect(countVisibleZones(zones, 'phone', 'night')).toBe(0);
  });

  it('bureau : au plus 6 couches visibles, jour comme nuit', () => {
    expect(countVisibleZones(zones, 'desktop', 'day')).toBeLessThanOrEqual(6);
    expect(countVisibleZones(zones, 'desktop', 'night')).toBeLessThanOrEqual(6);
  });

  it('jamais de pixels de page : aucune valeur x, y, w, h ne finit par px', () => {
    for (const z of zones) {
      for (const value of [z.x, z.y, z.w, z.h]) expect(value, `${z.layer} : ${value}`).not.toMatch(/px\)?$/);
    }
  });

  it('périodes deux à deux distinctes, entre 6 et 12 s', () => {
    const periods = zones.map(z => z.period);
    expect(new Set(periods).size).toBe(periods.length);
    for (const p of periods) {
      expect(p).toBeGreaterThanOrEqual(6);
      expect(p).toBeLessThanOrEqual(12);
    }
  });

  it('délai positif (Air l’écrit négatif), 0 <= lo < hi <= 1', () => {
    for (const z of zones) {
      expect(z.delay ?? 0).toBeGreaterThanOrEqual(0);
      expect(z.lo).toBeGreaterThanOrEqual(0);
      expect(z.lo).toBeLessThan(z.hi);
      expect(z.hi).toBeLessThanOrEqual(1);
    }
  });
});

describe('lampe de nuit (défaut 10 du verdict boucle 11 : plus d’ovale à bord net)', () => {
  it.each(VARIANTS)('%s : boîte peu étirée, centrée sur le haut du RoomShell, poussière au cœur de la nappe', variant => {
    const zones = pantheonAirZones(variant);
    const lamp = zones.find(z => z.layer === 'lamp')!;
    const motes = zones.find(z => z.layer === 'motes')!;
    const w = parseFloat(lamp.w);
    const h = parseFloat(lamp.h);
    // lamp.webp fait 512 × 448 ; l'ancienne boîte (34 % × 9 rem) l'étirait à plus de 3 : 1.
    expect(lamp.w).toMatch(/rem$/);
    expect(w / h).toBeLessThanOrEqual(1.6);
    expect(parseFloat(lamp.y)).toBeCloseTo(-h / 2, 5);
    expect(lamp.x).toBe('max(calc(100% - 37rem), 47rem)');
    const offset = (w - parseFloat(motes.w)) / 2;
    expect(motes.x).toBe(`max(calc(100% - ${37 - offset}rem), ${47 + offset}rem)`);
  });
});

describe('couches par variante', () => {
  it('nominal : deux sun, une lamp, une motes, aucune leaves', () => {
    const layers = pantheonAirZones('nominal').map(z => z.layer);
    expect(layers.filter(l => l === 'sun')).toHaveLength(2);
    expect(layers).toContain('lamp');
    expect(layers).toContain('motes');
    expect(layers).not.toContain('leaves');
  });

  it('hors-texte : une leaves, une lamp, une motes, aucune sun', () => {
    const layers = pantheonAirZones('hors-texte').map(z => z.layer);
    expect(layers.filter(l => l === 'leaves')).toHaveLength(1);
    expect(layers).toContain('lamp');
    expect(layers).toContain('motes');
    expect(layers).not.toContain('sun');
  });

  it('une copie est rendue à chaque appel (le tableau du module n’est pas partagé)', () => {
    expect(pantheonAirZones('nominal')).not.toBe(pantheonAirZones('nominal'));
  });
});
