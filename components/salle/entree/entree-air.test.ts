import { describe, it, expect } from 'vitest';
import { AIR_LIMITS, airZoneStyle, countVisibleZones, type AirZone } from '@/lib/salle-air';
import { entreeAir } from './entree-air';

/** Couches animées de l'Entrée : les zones d'air visibles + la couronne de la feuille (hors Air). */
const CROWN = 1;
const phoneLayers = (zones: AirZone[]) => zones.filter(z => z.mobile !== null).length + CROWN;
const desktopLayers = (zones: AirZone[]) => zones.filter(z => z.desktop !== null).length + CROWN;
const zoneOf = (zones: AirZone[], layer: AirZone['layer']) => zones.find(z => z.layer === layer)!;

describe.each([false, true])('entreeAir(closed = %s)', closed => {
  const zones = entreeAir(closed);

  it('trois zones : feuillage, lampe, poussière', () => {
    expect(zones.map(z => z.layer)).toEqual(['leaves', 'lamp', 'motes']);
  });

  it('au plus 3 couches animées sur téléphone, 6 sur bureau (couronne comprise)', () => {
    expect(phoneLayers(zones)).toBeLessThanOrEqual(AIR_LIMITS.phone);
    expect(desktopLayers(zones)).toBeLessThanOrEqual(AIR_LIMITS.desktop);
  });

  it('budget d’Air respecté par thème, sans la couronne', () => {
    for (const theme of ['day', 'night'] as const) {
      expect(countVisibleZones(zones, 'phone', theme)).toBeLessThanOrEqual(AIR_LIMITS.phone);
      expect(countVisibleZones(zones, 'desktop', theme)).toBeLessThanOrEqual(AIR_LIMITS.desktop);
    }
  });

  it('la poussière est retirée sous 768 px', () => {
    expect(zoneOf(zones, 'motes').mobile).toBeNull();
  });

  it('chaque période est un nombre positif et aucun délai n’est positif (rendu en animation-delay négatif)', () => {
    for (const z of zones) {
      expect(z.period).toBeGreaterThan(0);
      expect(parseFloat(airZoneStyle(z)['--air-delay'])).toBeLessThanOrEqual(0);
    }
  });

  it('périodes littérales de l’Entrée', () => {
    expect(zoneOf(zones, 'leaves').period).toBe(7.1);
    expect(zoneOf(zones, 'lamp').period).toBe(6.7);
    expect(zoneOf(zones, 'motes').period).toBe(8.3);
  });

  it('aucune zone n’est posée sur le tiers bas du téléphone (le billet y est posé)', () => {
    for (const z of zones) {
      const mobile = z.mobile === null ? null : { ...z, ...z.mobile };
      if (!mobile) continue;
      expect(mobile.y, z.layer).toMatch(/^\d+px$/);
      expect(parseInt(mobile.y, 10) + parseInt(mobile.h, 10), z.layer).toBeLessThanOrEqual(520);
    }
  });
});

describe('crête de la lampe', () => {
  it('ouvert : 0,66 sur bureau, 0,4 sur téléphone', () => {
    const lamp = zoneOf(entreeAir(false), 'lamp');
    expect(lamp.hi).toBe(0.66);
    expect(lamp.mobile).toMatchObject({ hi: 0.4 });
  });

  it('fermé : 0,44 sur bureau (le musée est fermé), toujours 0,4 sur téléphone', () => {
    const lamp = zoneOf(entreeAir(true), 'lamp');
    expect(lamp.hi).toBe(0.44);
    expect(lamp.mobile).toMatchObject({ hi: 0.4 });
  });

  it('bureau : la lampe et la poussière tombent d’en haut, au-dessus du vestibule (jamais sous le texte du mur)', () => {
    const zones = entreeAir(false);
    const lamp = zoneOf(zones, 'lamp');
    // Boîte centrée sur le haut de la porte (−h/2), jamais plus bas que 545 px au-dessus du milieu.
    expect(lamp.y).toBe(`min(-${parseInt(lamp.h, 10) / 2}px, calc(50% - 545px))`);
    // À l'aspect de lamp.webp (512 × 448) : jamais étirée en ovale.
    expect(parseInt(lamp.w, 10) / parseInt(lamp.h, 10)).toBeCloseTo(512 / 448, 1);
    expect(zoneOf(zones, 'motes').y).toBe('min(0px, calc(50% - 440px))');
  });

  it('téléphone : la lampe éclaire la feuille accrochée et s’arrête au-dessus du logo (262 px)', () => {
    const lamp = { ...zoneOf(entreeAir(false), 'lamp'), ...zoneOf(entreeAir(false), 'lamp').mobile };
    // Course d'animation : +10 px de dérive, ×1,1 de pulsation autour du centre.
    const bottom = parseInt(lamp.y, 10) + parseInt(lamp.h, 10) * 1.05 + 10;
    expect(bottom).toBeLessThanOrEqual(262);
  });

  it('feuillage : crête 0,55', () => {
    expect(zoneOf(entreeAir(false), 'leaves').hi).toBe(0.55);
  });
});
