import { describe, it, expect } from 'vitest';
import {
  AIR_LIMITS,
  airBudgetWarnings,
  airLayerTheme,
  airZoneStyle,
  countVisibleZones,
  isZoneVisible,
  type AirZone,
} from './salle-air';

// Zones d'air des salles (Cabinet des feuilles, PR 0b ; spec §6). Logique pure : style des zones
// (variables CSS lues par components/salle/Air.module.css), visibilité et garde de budget.

const leaves: AirZone = {
  layer: 'leaves', x: 'calc(100% - 640px)', y: '70px', w: '600px', h: '432px', lo: 0.05, hi: 0.34, period: 7.1, delay: 1.8,
  mobile: { x: 'calc(100% - 330px)', y: '60px', w: '340px', h: '245px' },
};

describe('salle-air', () => {
  it('AIR_LIMITS : 3 couches sur téléphone, 6 sur bureau', () => {
    expect(AIR_LIMITS).toEqual({ phone: 3, desktop: 6 });
  });

  it('airLayerTheme : feuillage et soleil le jour, lampe et poussière la nuit', () => {
    expect((['leaves', 'sun', 'lamp', 'motes'] as const).map(airLayerTheme)).toEqual(['day', 'day', 'night', 'night']);
  });

  it('airZoneStyle : géométrie, bornes, durée en s, délai négatif', () => {
    expect(airZoneStyle(leaves)).toEqual({
      '--air-x': 'calc(100% - 640px)', '--air-y': '70px', '--air-w': '600px', '--air-h': '432px',
      '--air-lo': '0.05', '--air-hi': '0.34', '--air-period': '7.1s', '--air-delay': '-1.8s',
      '--air-x-m': 'calc(100% - 330px)', '--air-y-m': '60px', '--air-w-m': '340px', '--air-h-m': '245px',
    });
  });

  it('airZoneStyle : l’ordre des clés suit la géométrie puis les bornes', () => {
    expect(Object.keys(airZoneStyle(leaves))).toEqual([
      '--air-x', '--air-y', '--air-w', '--air-h', '--air-lo', '--air-hi', '--air-period', '--air-delay',
      '--air-x-m', '--air-y-m', '--air-w-m', '--air-h-m',
    ]);
  });

  it('airZoneStyle : délai absent = 0 s ; mobile null ou absent = aucune variable -m', () => {
    const { delay, ...rest } = leaves;
    void delay;
    expect(airZoneStyle({ ...rest, mobile: null })['--air-delay']).toBe('-0s');
    expect(Object.keys(airZoneStyle({ ...rest, mobile: undefined })).some(k => k.endsWith('-m'))).toBe(false);
    expect(Object.keys(airZoneStyle({ ...rest, mobile: null })).some(k => k.endsWith('-m'))).toBe(false);
  });

  it('airZoneStyle : un mobile partiel peut régler lo, hi, period, delay ; layer et mobile y sont ignorés', () => {
    const s = airZoneStyle({ ...leaves, mobile: { hi: 0.2, period: 9, delay: 2, layer: 'lamp', mobile: null } });
    expect(s['--air-hi-m']).toBe('0.2');
    expect(s['--air-period-m']).toBe('9s');
    expect(s['--air-delay-m']).toBe('-2s');
    expect(Object.keys(s).filter(k => k.endsWith('-m'))).toEqual(['--air-hi-m', '--air-period-m', '--air-delay-m']);
  });

  it('isZoneVisible : thème de la couche, et mobile null retire la zone sur téléphone seulement', () => {
    const off = { ...leaves, mobile: null };
    expect([
      isZoneVisible(leaves, 'phone', 'day'),
      isZoneVisible(leaves, 'phone', 'night'),
      isZoneVisible(off, 'phone', 'day'),
      isZoneVisible(off, 'desktop', 'day'),
      isZoneVisible({ ...leaves, layer: 'lamp' }, 'desktop', 'night'),
    ]).toEqual([true, false, false, true, true]);
  });

  it('isZoneVisible : desktop null retire la zone sur bureau seulement ; les deux null = jamais visible', () => {
    const phoneOnly = { ...leaves, desktop: null };
    const never = { ...leaves, mobile: null, desktop: null };
    expect([
      isZoneVisible(phoneOnly, 'phone', 'day'),
      isZoneVisible(phoneOnly, 'desktop', 'day'),
      isZoneVisible(never, 'phone', 'day'),
      isZoneVisible(never, 'desktop', 'day'),
    ]).toEqual([true, false, false, false]);
  });

  it('countVisibleZones : une zone desktop null ne compte que sur téléphone', () => {
    const phoneOnly = { ...leaves, desktop: null };
    expect([
      countVisibleZones([phoneOnly, leaves], 'phone', 'day'),
      countVisibleZones([phoneOnly, leaves], 'desktop', 'day'),
    ]).toEqual([2, 1]);
  });

  it('airZoneStyle : desktop n’écrit aucune variable', () => {
    expect(airZoneStyle({ ...leaves, desktop: null })).toEqual(airZoneStyle(leaves));
  });

  it('airBudgetWarnings : 3 zones de jour → rien ; 4 → avertissement téléphone ; 7 lampes hors téléphone → avertissement bureau', () => {
    expect(airBudgetWarnings([leaves, leaves, leaves])).toEqual([]);
    expect(airBudgetWarnings([leaves, leaves, leaves, { ...leaves, layer: 'sun' }])).toEqual([
      expect.stringMatching(/téléphone.*jour.*4.*3/),
    ]);
    expect(airBudgetWarnings(Array(7).fill({ ...leaves, layer: 'lamp', mobile: null }))).toEqual([
      expect.stringMatching(/bureau.*nuit.*7.*6/),
    ]);
  });
});
