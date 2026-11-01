import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { describe, it, expect } from 'vitest';

// Textures de carte (issues #153, #154) : produites par scripts/gen-textures.mjs en WebP gris avec
// perte contrôlée. Ce test garde le format, les dimensions et un plafond de poids : le plafond est
// le poids retenu à la mesure (qualité la plus basse qui tient la fidélité et la couture, voir
// l'en-tête du script) arrondi aux 10 Ko supérieurs ; un PNG ou une qualité remontée le dépasse.

const TEXTURES: ReadonlyArray<readonly [string, number, number]> = [
  ['stone', 1024, 30_000],
  ['hatch', 512, 150_000],
  ['brushed', 1024, 20_000],
  ['wood', 1024, 50_000],
];

const TEXTURES_DIR = join(process.cwd(), 'public', 'textures');

function cssFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return cssFiles(path);
    return e.name.endsWith('.css') ? [path] : [];
  });
}

describe('textures de carte : public/textures', () => {
  it.each(TEXTURES)('%s.webp : WebP carré de %i px, sous %i octets', async (name, side, maxBytes) => {
    const file = join(TEXTURES_DIR, `${name}.webp`);
    expect(existsSync(file)).toBe(true);
    const meta = await sharp(file).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(['webp', side, side]);
    expect(statSync(file).size).toBeLessThanOrEqual(maxBytes);
  });

  it('aucun PNG ne reste dans public/textures', () => {
    expect(readdirSync(TEXTURES_DIR).filter(f => f.endsWith('.png'))).toEqual([]);
  });

  it('aucune règle CSS de app/ ou components/ ne référence une texture PNG', () => {
    const offenders = ['app', 'components']
      .flatMap(d => cssFiles(join(process.cwd(), d)))
      .filter(f => /\/textures\/[\w-]+\.png/.test(readFileSync(f, 'utf8')));
    expect(offenders).toEqual([]);
  });
});
