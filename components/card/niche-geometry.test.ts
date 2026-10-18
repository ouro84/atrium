import { describe, it, expect } from 'vitest';
import {
  NICHE_ARCH,
  NICHE_FILLET,
  NICHE_EDGE_OUT,
  NICHE_EDGE_IN,
  NICHE_EXTRADOS_LR,
  NICHE_EXTRADOS_UR,
  NICHE_MASK_URL_LR,
  NICHE_MASK_URL_UR,
  KEY_MASK_URL,
  NICHE_GRADIENT,
  archPath,
  arcPoint,
  round2,
  svgDataUrl,
} from './niche-geometry';

const decode = (u: string) => decodeURIComponent(u.slice('url("data:image/svg+xml,'.length, -2));
const HEAD = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 140' preserveAspectRatio='none'>";

describe('niche-geometry (#215)', () => {
  it('tracés du plein cintre identiques au prototype', () => {
    expect(NICHE_ARCH).toBe('M6 140 L6 68 A44 44 0 0 1 94 68 L94 140');
    expect(NICHE_FILLET).toBe('M3.9 140 L3.9 68 A46.1 46.1 0 0 1 96.1 68 L96.1 140');
    expect(NICHE_EDGE_OUT).toBe('M5.05 140 L5.05 68 A44.95 44.95 0 0 1 94.95 68 L94.95 140');
    expect(NICHE_EDGE_IN).toBe('M6.95 140 L6.95 68 A43.05 43.05 0 0 1 93.05 68 L93.05 140');
    expect(NICHE_EXTRADOS_LR).toBe('M4.44 43.78 A51.6 51.6 0 0 1 42.82 16.9 M57.18 16.9 A51.6 51.6 0 0 1 95.56 43.78');
    expect(NICHE_EXTRADOS_UR).toBe('M5.78 46.43 A49.2 49.2 0 0 1 94.22 46.43');
  });

  it('archPath paramétrable : cintre fermé, centre en y 50, base 132', () => {
    expect(archPath(42, { cy: 50, bottom: 132, closed: true })).toBe('M8 132 L8 50 A42 42 0 0 1 92 50 L92 132 Z');
  });

  it('arcPoint et round2', () => {
    expect(arcPoint(51.6, 152)).toEqual([4.44, 43.78]);
    expect(round2(50 - 46.1)).toBe(3.9);
  });

  it('svgDataUrl encode le SVG', () => {
    expect(svgDataUrl('<svg/>')).toBe('url("data:image/svg+xml,%3Csvg%2F%3E")');
  });

  it('masque LR : bourrelet 2,1 et filet 1 derrière la clef (masque interne), clef 0,6, losange plein', () => {
    expect(decode(NICHE_MASK_URL_LR)).toBe(
      HEAD +
        "<defs><mask id='k'><rect width='100' height='140' fill='white'/><path d='M46 19.5 L54 19.5 L52.8 26.5 L47.2 26.5 Z' fill='black'/></mask></defs>" +
        "<g fill='none' stroke='currentColor' stroke-linejoin='round'><g mask='url(#k)'><path d='M6 140 L6 68 A44 44 0 0 1 94 68 L94 140' stroke-width='2.1'/><path d='M3.9 140 L3.9 68 A46.1 46.1 0 0 1 96.1 68 L96.1 140' stroke-width='1'/></g><path d='M46 19.5 L54 19.5 L52.8 26.5 L47.2 26.5 Z' stroke-width='0.6'/></g>" +
        "<path d='M50 21 L51.3 23 L50 25 L48.7 23 Z' fill='currentColor'/></svg>",
    );
  });

  it('masque UR : bourrelet 1,8 et filet 0,6, pleine hauteur', () => {
    expect(decode(NICHE_MASK_URL_UR)).toBe(
      HEAD +
        "<g fill='none' stroke='currentColor'><path d='M6 140 L6 68 A44 44 0 0 1 94 68 L94 140' stroke-width='1.8'/><path d='M3.9 140 L3.9 68 A46.1 46.1 0 0 1 96.1 68 L96.1 140' stroke-width='0.6'/></g></svg>",
    );
  });

  it('masque de la clef : trapèze tracé à 0,9 et losange plein', () => {
    expect(decode(KEY_MASK_URL)).toBe(
      HEAD +
        "<path d='M46 19.5 L54 19.5 L52.8 26.5 L47.2 26.5 Z' fill='none' stroke='currentColor' stroke-width='0.9' stroke-linejoin='round'/>" +
        "<path d='M50 21 L51.3 23 L50 25 L48.7 23 Z' fill='currentColor'/></svg>",
    );
  });

  it('dégradé de moulure : 5 arrêts 0 / .28 / .6 / .82 / 1 → classes 0,1,2,1,2', () => {
    expect(NICHE_GRADIENT.stops).toEqual([[0, 0], [0.28, 1], [0.6, 2], [0.82, 1], [1, 2]]);
  });
});
