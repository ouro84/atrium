import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';
import { GRAIN_VARIANTS, grainPlacement, grainStyle, type GrainKind } from './salle-grain';

const KINDS: GrainKind[] = ['paper', 'cloth', 'plaster', 'badigeon'];
const IDS = ['', 'Réserve', 'wall', ...Array.from({ length: 200 }, (_, i) => `card-${i}`)];
const BOUNDS = { paper: [200, 390], cloth: [200, 390], plaster: [520, 880], badigeon: [760, 1280] } as const;

describe('grainPlacement', () => {
  it.each(KINDS)('%s : la matière demandée sort toujours, toutes ses variantes sont atteintes', kind => {
    const seen = new Set<number>();
    for (const id of IDS) {
      const p = grainPlacement(id, kind);
      expect(p.kind).toBe(kind);
      expect(p.src).toBe(`/salles/tex/${kind}-${p.variant}.webp`);
      seen.add(p.variant);
    }
    expect([...seen].sort((a, b) => a - b)).toEqual(Array.from({ length: GRAIN_VARIANTS[kind] }, (_, i) => i + 1));
  });

  it.each(KINDS)('%s : bornes de taille, décalage, rotation et opacité', kind => {
    for (const id of IDS) {
      const p = grainPlacement(id, kind);
      expect(p.size).toBeGreaterThanOrEqual(BOUNDS[kind][0]); expect(p.size).toBeLessThanOrEqual(BOUNDS[kind][1]);
      expect(Number.isInteger(p.size)).toBe(true);
      expect(p.x).toBeGreaterThanOrEqual(0); expect(p.x).toBeLessThanOrEqual(p.size);
      expect(p.y).toBeGreaterThanOrEqual(0); expect(p.y).toBeLessThanOrEqual(p.size);
      expect(Number.isInteger(p.x) && Number.isInteger(p.y)).toBe(true);
      expect(Number.isInteger(p.rotate)).toBe(true); expect(p.rotate).toBeGreaterThanOrEqual(0); expect(p.rotate).toBeLessThan(360);
      expect(p.opacity).toBeGreaterThanOrEqual(0.8); expect(p.opacity).toBeLessThanOrEqual(1.15);
      expect(Math.round(p.opacity * 100) / 100).toBe(p.opacity);
    }
  });

  it('stable pour un même id, variable d’un id à l’autre', () => {
    expect(grainPlacement('card-1', 'paper')).toEqual(grainPlacement('card-1', 'paper'));
    expect(grainPlacement('card-1', 'paper')).not.toEqual(grainPlacement('card-10', 'paper'));
  });

  it('valeurs figées : le hash et l’ordre des tirages ne changent jamais (sinon tous les grains bougent)', () => {
    expect(grainPlacement('wall', 'plaster')).toEqual(
      { kind: 'plaster', variant: 2, src: '/salles/tex/plaster-2.webp', x: 199, y: 464, size: 794, rotate: 102, opacity: 1.1 });
    expect(grainPlacement('card-1', 'paper')).toEqual(
      { kind: 'paper', variant: 4, src: '/salles/tex/paper-4.webp', x: 7, y: 43, size: 204, rotate: 211, opacity: 0.98 });
  });

  it('une même id ne donne pas le même placement d’une matière à l’autre', () => {
    expect(grainPlacement('wall', 'plaster').rotate === grainPlacement('wall', 'badigeon').rotate
      && grainPlacement('wall', 'plaster').x === grainPlacement('wall', 'badigeon').x).toBe(false);
  });

  it('chaque variante existe dans public/salles/tex', () => {
    for (const kind of KINDS) {
      for (let n = 1; n <= GRAIN_VARIANTS[kind]; n++) {
        const file = join(process.cwd(), 'public', 'salles', 'tex', `${kind}-${n}.webp`);
        expect(existsSync(file), file).toBe(true);
      }
    }
  });
});

describe('grainStyle', () => {
  it('pose les six variables, l’opacité suit la variable de la matière', () => {
    const s = grainStyle('card-1', 'cloth');
    expect(Object.keys(s).sort()).toEqual(['--g-img', '--g-op', '--g-rot', '--g-size', '--g-x', '--g-y']);
    expect(s['--g-img']).toMatch(/^url\("\/salles\/tex\/cloth-[1-5]\.webp"\)$/);
    expect(s['--g-op']).toMatch(/^calc\(var\(--mat-cloth-opacity\) \* (0\.[89]\d?|1(\.\d{1,2})?)\)$/);
    expect(s['--g-rot']).toMatch(/^\d{1,3}deg$/);
    expect(s['--g-x']).toMatch(/^\d+px$/);
    expect(s['--g-y']).toMatch(/^\d+px$/);
    expect(s['--g-size']).toMatch(/^\d+px$/);
  });

  it('reprend exactement le placement', () => {
    const p = grainPlacement('Réserve', 'paper');
    expect(grainStyle('Réserve', 'paper')).toEqual({
      '--g-img': `url("${p.src}")`,
      '--g-x': `${p.x}px`,
      '--g-y': `${p.y}px`,
      '--g-size': `${p.size}px`,
      '--g-rot': `${p.rotate}deg`,
      '--g-op': `calc(var(--mat-grain-opacity) * ${p.opacity})`,
    });
  });

  it.each([['paper', '--mat-grain-opacity'], ['plaster', '--mat-plaster-opacity'], ['badigeon', '--mat-badigeon-opacity']] as const)(
    '%s lit %s, déclarée dans globals.css', (kind, v) => {
      expect(grainStyle('x', kind)['--g-op']).toContain(`var(${v})`);
      expect(readFileSync(join(process.cwd(), 'app', 'globals.css'), 'utf8')).toMatch(new RegExp(`${v}\\s*:`));
    });
});
