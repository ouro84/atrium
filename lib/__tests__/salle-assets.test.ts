import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { describe, it, expect } from 'vitest';

// Assets des salles (Cabinet des feuilles, PR 0a) : produits par scripts/salles/gen-textures.mjs
// et gen-lumieres.mjs (seul ink.webp est une entrée commitée telle quelle). Provenance :
// scripts/salles/README.md. Ce test garde la liste, les dimensions, l'alpha et le poids.

const TEX: ReadonlyArray<readonly [string, number]> = [
  ...[1, 2, 3, 4, 5, 6].map(n => [`paper-${n}`, 256] as const),
  ...[1, 2, 3, 4, 5].map(n => [`cloth-${n}`, 256] as const),
  ...[1, 2, 3, 4, 5].map(n => [`plaster-${n}`, 384] as const),
  ...[1, 2, 3, 4, 5].map(n => [`badigeon-${n}`, 384] as const),
  ['ink', 160],
];

describe('assets des salles : public/salles/tex', () => {
  it.each(TEX)('%s.webp : carré de %i px, avec alpha, moins de 350 Ko', async (name, side) => {
    const file = join(process.cwd(), 'public', 'salles', 'tex', `${name}.webp`);
    const meta = await sharp(file).metadata();
    expect([meta.format, meta.width, meta.height, meta.hasAlpha]).toEqual(['webp', side, side, true]);
    expect(statSync(file).size).toBeLessThan(350 * 1024);
  });
  it('aucun fichier en trop dans public/salles/tex', () => {
    expect(readdirSync(join(process.cwd(), 'public', 'salles', 'tex')).sort())
      .toEqual(TEX.map(([n]) => `${n}.webp`).sort());
  });
  it('public/salles reste hors précache (next.config.ts)', () => {
    expect(readFileSync(join(process.cwd(), 'next.config.ts'), 'utf8')).not.toMatch(/salles\//);
  });
});

const LUMIERE: ReadonlyArray<readonly [string, number, number]> = [
  ['halo', 512, 512], ['motes', 720, 480], ['wash', 520, 680], ['lamp', 512, 448],
  ['scallop', 600, 860], ['crown', 600, 361], ['leaves', 640, 460], ['verriere', 1050, 750],
  ['verriere-tilleul', 1050, 750], ['verriere-tilleul-2', 1050, 750],
  ['soleil-tilleul', 532, 420], ['soleil-tilleul-2', 532, 420],
];

describe('assets des salles : public/salles/lumiere', () => {
  it.each(LUMIERE)('%s.webp : %i × %i px, avec alpha, moins de 350 Ko', async (name, width, height) => {
    const file = join(process.cwd(), 'public', 'salles', 'lumiere', `${name}.webp`);
    const meta = await sharp(file).metadata();
    expect([meta.format, meta.width, meta.height, meta.hasAlpha]).toEqual(['webp', width, height, true]);
    expect(statSync(file).size).toBeLessThan(350 * 1024);
  });
  it('aucun fichier en trop dans public/salles/lumiere', () => {
    expect(readdirSync(join(process.cwd(), 'public', 'salles', 'lumiere')).sort())
      .toEqual(LUMIERE.map(([n]) => `${n}.webp`).sort());
  });
});
