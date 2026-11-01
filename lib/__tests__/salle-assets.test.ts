import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { describe, it, expect } from 'vitest';

// Assets des salles (Cabinet des feuilles, PR 0a) : produits par scripts/salles/gen-textures.mjs
// et gen-lumieres.mjs (seul ink.webp est une entrée commitée telle quelle). Provenance :
// scripts/salles/README.md. Ce test garde la liste, les dimensions, l'alpha et le poids.
// Plafonds en Ko par famille (#154, PR 1) : cibles de la spec, sauf plaster et badigeon dont la cible
// (75 Ko) est inatteignable sous le critère de fidélité (écart moyen <= 1,5, 99,9e centile <= 10 contre
// l'ancien fichier) : leur plafond suit le plus petit encodage qui le respecte (README, « Encodage »).

const TEX: ReadonlyArray<readonly [string, number, number]> = [
  ...[1, 2, 3, 4, 5, 6].map(n => [`paper-${n}`, 256, 45] as const),
  ...[1, 2, 3, 4, 5].map(n => [`cloth-${n}`, 256, 45] as const),
  ...[1, 2, 3, 4, 5].map(n => [`plaster-${n}`, 384, 85] as const),
  ...[1, 2, 3, 4, 5].map(n => [`badigeon-${n}`, 384, 92] as const),
  ['ink', 160, 8],
];

describe('assets des salles : public/salles/tex', () => {
  it.each(TEX)('%s.webp : carré de %i px, avec alpha, au plus %i Ko', async (name, side, maxKo) => {
    const file = join(process.cwd(), 'public', 'salles', 'tex', `${name}.webp`);
    const meta = await sharp(file).metadata();
    expect([meta.format, meta.width, meta.height, meta.hasAlpha]).toEqual(['webp', side, side, true]);
    expect(statSync(file).size).toBeLessThanOrEqual(maxKo * 1024);
  });
  it('aucun fichier en trop dans public/salles/tex', () => {
    expect(readdirSync(join(process.cwd(), 'public', 'salles', 'tex')).sort())
      .toEqual(TEX.map(([n]) => `${n}.webp`).sort());
  });
  it('public/salles reste hors précache (next.config.ts)', () => {
    expect(readFileSync(join(process.cwd(), 'next.config.ts'), 'utf8')).not.toMatch(/salles\//);
  });
});

// halo, motes, lamp, crown et soleil-tilleul n'ont pas été recompressés : leur plafond est leur poids
// d'avant (arrondi), pour qu'un changement de générateur ne les alourdisse pas en silence.
const LUMIERE: ReadonlyArray<readonly [string, number, number, number]> = [
  ['halo', 512, 512, 60], ['motes', 720, 480, 50], ['wash', 520, 680, 60], ['lamp', 512, 448, 55],
  ['scallop', 600, 860, 60], ['crown', 600, 361, 52], ['leaves', 640, 460, 60], ['verriere', 1050, 750, 140],
  ['verriere-tilleul', 1050, 750, 140], ['verriere-tilleul-2', 1050, 750, 140],
  ['soleil-tilleul', 532, 420, 60], ['soleil-tilleul-2', 532, 420, 60],
];

describe('assets des salles : public/salles/lumiere', () => {
  it.each(LUMIERE)('%s.webp : %i × %i px, avec alpha, au plus %i Ko', async (name, width, height, maxKo) => {
    const file = join(process.cwd(), 'public', 'salles', 'lumiere', `${name}.webp`);
    const meta = await sharp(file).metadata();
    expect([meta.format, meta.width, meta.height, meta.hasAlpha]).toEqual(['webp', width, height, true]);
    expect(statSync(file).size).toBeLessThanOrEqual(maxKo * 1024);
  });
  it('aucun fichier en trop dans public/salles/lumiere', () => {
    expect(readdirSync(join(process.cwd(), 'public', 'salles', 'lumiere')).sort())
      .toEqual(LUMIERE.map(([n]) => `${n}.webp`).sort());
  });
});
