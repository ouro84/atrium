import { describe, it, expect } from 'vitest';
import sharp from 'sharp';
import manifest from './manifest';

// Pierre jour : oklch(0.925 0.02 78) -> #eee5d8 (voir scripts/generate-icons.mjs).
const STONE_HEX = '#eee5d8';
const STONE_RGB = [238, 229, 216];

const RASTER_ICONS = [
  'app/icon.png',
  'app/apple-icon.png',
  'public/icons/icon-192.png',
  'public/icons/icon-512.png',
  'public/icons/icon-maskable-512.png',
];

describe('manifest PWA', () => {
  it('theme_color et background_color valent la pierre jour', () => {
    const m = manifest();
    expect(m.theme_color).toBe(STONE_HEX);
    expect(m.background_color).toBe(STONE_HEX);
  });
});

describe('icônes raster générées', () => {
  it.each(RASTER_ICONS)('%s est opaque (pas de canal alpha) et à fond pierre', async (file) => {
    const meta = await sharp(file).metadata();
    expect(meta.hasAlpha).toBe(false);
    // Le coin (0,0) est hors du tracé du logo : il porte la couleur de fond.
    const { data } = await sharp(file).raw().toBuffer({ resolveWithObject: true });
    expect([data[0], data[1], data[2]]).toEqual(STONE_RGB);
  });
});
