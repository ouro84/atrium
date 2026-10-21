import { describe, it, expect } from 'vitest';
import { fnv1a, mulberry32, texturePlacement, texturePlacementStyle } from './texture-placement';

describe('texturePlacement', () => {
  it('est déterministe', () => {
    expect(texturePlacement('Exposition')).toEqual(texturePlacement('Exposition'));
  });
  it('varie d’un identifiant à l’autre', () => {
    expect(texturePlacement('Exposition')).not.toEqual(texturePlacement('Réserve'));
  });
  it.each(['Exposition', 'Réserve', 'Panthéon', 'Profil', 'c0ffee00-0000-4000-8000-000000000000', ''])(
    'reste dans les bornes pour %j', id => {
      const p = texturePlacement(id);
      expect(p.x).toBeGreaterThanOrEqual(0); expect(p.x).toBeLessThan(100);
      expect(p.y).toBeGreaterThanOrEqual(0); expect(p.y).toBeLessThan(100);
      expect(p.scale).toBeGreaterThanOrEqual(180); expect(p.scale).toBeLessThanOrEqual(260);
      expect(p.rotate).toBeGreaterThanOrEqual(0); expect(p.rotate).toBeLessThan(360);
    });
  it('formate les variables CSS', () => {
    const s = texturePlacementStyle('Profil');
    expect(s['--tex-x']).toMatch(/^\d+(\.\d+)?%$/);
    expect(s['--tex-scale']).toMatch(/^\d+(\.\d+)?%$/);
    expect(s['--tex-rotate']).toMatch(/^\d+(\.\d+)?deg$/);
  });
});

describe('fnv1a et mulberry32 (exportés pour lib/salle-grain.ts)', () => {
  it('fnv1a : valeurs de référence FNV-1a 32 bits', () => {
    expect(fnv1a('')).toBe(2166136261);
    expect(fnv1a('a')).toBe(0xe40c292c);
  });
  it('mulberry32 : suite de référence pour la graine 1', () => {
    const r = mulberry32(1);
    expect(r()).toBeCloseTo(0.6270739405881613, 15);
    expect(r()).toBeCloseTo(0.002735721180215478, 15);
  });
  it('texturePlacement inchangé (valeur figée avant l’export)', () => {
    expect(texturePlacement('Exposition')).toEqual({ x: 92.4, y: 76.3, scale: 227, rotate: 86.1 });
  });
});
