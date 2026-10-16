import { describe, it, expect } from 'vitest';
import { texturePlacement, texturePlacementStyle } from './texture-placement';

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
