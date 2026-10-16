import { describe, it, expect } from 'vitest';
import sharp from 'sharp';
import { chromaKeyFor, cutoutFromChroma } from '@/lib/chroma-key';

const W = 320;
const H = 224;

async function canvas(background: string, shapes: string): Promise<Buffer> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${shapes}</svg>`;
  return sharp({ create: { width: W, height: H, channels: 3, background } })
    .composite([{ input: Buffer.from(svg) }])
    .png()
    .toBuffer();
}

async function rgbaAt(webp: Buffer, x: number, y: number): Promise<[number, number, number, number]> {
  const { data, info } = await sharp(webp).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const i = (y * info.width + x) * 4;
  return [data[i], data[i + 1], data[i + 2], data[i + 3]];
}

const DISC = (fill: string) => `<circle cx="160" cy="112" r="70" fill="${fill}"/>`;

describe('chromaKeyFor', () => {
  it('magenta pour PLANT, vert pour les autres types', () => {
    expect(chromaKeyFor('PLANT')).toBe('magenta');
    expect(chromaKeyFor('FIRE')).toBe('green');
    expect(chromaKeyFor('WATER')).toBe('green');
    expect(chromaKeyFor('METAL')).toBe('green');
    expect(chromaKeyFor('EARTH')).toBe('green');
    expect(chromaKeyFor('LIGHTNING')).toBe('green');
  });
});

describe('cutoutFromChroma', () => {
  it('fond vert + disque rouge : alpha 0 dans un coin, 255 au centre', async () => {
    const result = await cutoutFromChroma(await canvas('#00FF00', DISC('#ff0000')));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const meta = await sharp(result.buffer).metadata();
    expect(meta.format).toBe('webp');
    expect([meta.width, meta.height]).toEqual([W, H]);
    expect((await rgbaAt(result.buffer, 2, 2))[3]).toBe(0);
    const centre = await rgbaAt(result.buffer, 160, 112);
    expect(centre[3]).toBe(255);
    expect(centre[0]).toBeGreaterThan(200);
  });

  it('fond magenta + disque vert (cas Plante) : centre opaque, coin transparent', async () => {
    const result = await cutoutFromChroma(await canvas('#FF00FF', DISC('#00c800')));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect((await rgbaAt(result.buffer, 2, 2))[3]).toBe(0);
    const centre = await rgbaAt(result.buffer, 160, 112);
    expect(centre[3]).toBe(255);
    expect(centre[1]).toBeGreaterThan(150);
  });

  it('fond en dégradé gris : refus background', async () => {
    const gradient = Buffer.alloc(W * H * 3);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const v = Math.round((x / (W - 1)) * 255);
        const i = (y * W + x) * 3;
        gradient[i] = v;
        gradient[i + 1] = v;
        gradient[i + 2] = v;
      }
    }
    const image = await sharp(gradient, { raw: { width: W, height: H, channels: 3 } }).png().toBuffer();
    expect(await cutoutFromChroma(image)).toEqual({ ok: false, reason: 'background' });
  });

  it('fond vert uni sans sujet : refus coverage', async () => {
    expect(await cutoutFromChroma(await canvas('#00FF00', ''))).toEqual({ ok: false, reason: 'coverage' });
  });

  it('sujet qui remplit 95 % de l\'image : refus coverage', async () => {
    const rect = '<rect x="8" y="6" width="304" height="212" fill="#cc0000"/>';
    expect(await cutoutFromChroma(await canvas('#00FF00', rect))).toEqual({ ok: false, reason: 'coverage' });
  });

  it('buffer invalide : refus decode', async () => {
    expect(await cutoutFromChroma(Buffer.from('pas une image'))).toEqual({ ok: false, reason: 'decode' });
  });

  it('liseré vert résiduel sur un pixel semi-transparent : G plafonné à max(R, B)', async () => {
    // (60,120,40) : dominance du vert 60, entre DOMINANCE_T0 et DOMINANCE_T1 de la
    // clé (255) — pixel de bord mêlé de vert, donc semi-transparent.
    const fringe = '<rect x="40" y="100" width="20" height="20" fill="#3c7828"/>';
    const result = await cutoutFromChroma(await canvas('#00FF00', DISC('#ff0000') + fringe));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const [r, g, b, a] = await rgbaAt(result.buffer, 50, 110);
    expect(a).toBeGreaterThan(0);
    expect(a).toBeLessThan(255);
    expect(g).toBeLessThanOrEqual(Math.max(r, b) + 4);
    expect(g).toBeLessThan(80);
  });

  it('ombre portée vert foncé (essai réel flux-klein) : transparente', async () => {
    // (30,110,30) est loin de la clé en RVB (~150) mais aussi « verte » que le fond.
    const shadow = '<ellipse cx="160" cy="200" rx="90" ry="12" fill="#1e6e1e"/>';
    const result = await cutoutFromChroma(await canvas('#00FF00', shadow + DISC('#ff0000')));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const [, , , a] = await rgbaAt(result.buffer, 90, 200);
    expect(a).toBe(0);
  });
});
