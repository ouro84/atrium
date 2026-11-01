import { describe, expect, it } from 'vitest';
import {
  CARD_ART_SIZE,
  CARD_DECOR_SIZE,
  CARD_IMAGE_QUALITY,
  CARD_IMAGE_SIZES,
} from './card-image-sizes';

// Mini-résolveur de `sizes` : (media) longueur, …, longueur finale. Unités permises : px, vw, vh.
// Médias permis : min-width, max-width (px), min-aspect-ratio (a/b).
interface Viewport {
  w: number;
  h: number;
}

const LENGTH = /^(\d+(?:\.\d+)?)(px|vw|vh)$/;
const MEDIA = /^\((min-width|max-width|min-aspect-ratio):\s*(\d+(?:\.\d+)?(?:px|\/\d+)?)\)$/;

function splitTopLevel(sizes: string): string[] {
  return sizes.split(',').map(part => part.trim());
}

function matchesMedia(media: string, vp: Viewport): boolean {
  const m = MEDIA.exec(media);
  if (!m) throw new Error(`media non reconnue : ${media}`);
  const [, feature, raw] = m;
  if (feature === 'min-aspect-ratio') {
    const [a, b] = raw.split('/').map(Number);
    return vp.w / vp.h >= a / b;
  }
  const px = parseFloat(raw);
  return feature === 'min-width' ? vp.w >= px : vp.w <= px;
}

function toPx(length: string, vp: Viewport): number {
  const m = LENGTH.exec(length);
  if (!m) throw new Error(`longueur non reconnue : ${length}`);
  const n = parseFloat(m[1]);
  return m[2] === 'px' ? n : m[2] === 'vw' ? (n * vp.w) / 100 : (n * vp.h) / 100;
}

/** Largeur que le navigateur retiendrait : premier media qui correspond, sinon la valeur finale. */
function resolveSizes(sizes: string, vp: Viewport): number {
  const parts = splitTopLevel(sizes);
  for (const part of parts.slice(0, -1)) {
    const split = /^(\([^)]*\))\s+(\S+)$/.exec(part);
    if (!split) throw new Error(`entrée mal formée : ${part}`);
    if (matchesMedia(split[1], vp)) return toPx(split[2], vp);
  }
  return toPx(parts[parts.length - 1], vp);
}

describe('CARD_IMAGE_SIZES : forme', () => {
  it('expose exactement les sept presets nommés', () => {
    expect(Object.keys(CARD_IMAGE_SIZES).sort()).toEqual(
      ['default', 'exposition', 'fullscreen', 'inspector', 'pantheon', 'reserve', 'reveal'],
    );
  });

  it.each(Object.entries(CARD_IMAGE_SIZES))('%s : chaîne valide, dernière entrée sans media', (_name, sizes) => {
    expect(sizes.length).toBeGreaterThan(0);
    const parts = splitTopLevel(sizes);
    const last = parts[parts.length - 1];
    expect(last).toMatch(LENGTH);
    for (const part of parts.slice(0, -1)) {
      expect(part).toMatch(/^\([^)]+\)\s+\d+(?:\.\d+)?(?:px|vw|vh)$/);
    }
    // Le résolveur lève sur toute entrée qu'il ne comprend pas.
    expect(resolveSizes(sizes, { w: 1280, h: 800 })).toBeGreaterThan(0);
  });
});

describe('constantes de dimensions', () => {
  it('reprend les dimensions d’origine des fichiers', () => {
    expect(CARD_ART_SIZE).toEqual({ width: 1024, height: 720 });
    expect(CARD_DECOR_SIZE).toEqual({ width: 720, height: 1008 });
    expect(CARD_IMAGE_QUALITY).toBe(75);
  });
});

/** Largeur CSS de la carte de l'Exposition pour une fenêtre de largeur `vw` (Hang.module.css, Mount.module.css). */
function expositionCardWidth(vw: number): number {
  const gutter = vw >= 1024 ? 80 : vw >= 640 ? 48 : 32; // RoomShell : px-4, sm:px-6, lg:px-10
  const w = Math.min(vw, 1800) - gutter; // max-w-page = 1800 px ; largeur du conteneur (cqw)
  const chrome = 44; // passe-partout du Mount
  if (vw < 768) {
    const slot = Math.min(304, Math.max(280, 0.78 * w)); // clamp(17.5rem, 78cqw, 19rem)
    return slot - chrome;
  }
  const cols = w >= 1448 ? 5 : w >= 904 ? 3 : w >= 600 ? 2 : 1;
  const gap = cols === 5 ? 24 : 40;
  const slot = (w - 32 - (cols - 1) * gap) / cols; // .hang : padding 16 px de chaque côté
  return slot - chrome;
}

describe('couverture de la largeur CSS maximale', () => {
  it('exposition : couvre la carte pour chaque largeur de fenêtre, sans excès de plus de 2x', () => {
    for (let vw = 320; vw <= 2560; vw += 1) {
      const need = expositionCardWidth(vw);
      const got = resolveSizes(CARD_IMAGE_SIZES.exposition, { w: vw, h: 900 });
      expect(got, `exposition à ${vw} px`).toBeGreaterThanOrEqual(need);
      expect(got, `exposition à ${vw} px (excès)`).toBeLessThanOrEqual(need * 2);
    }
  });

  it('réserve : pochette de 230 px (Sleeve.module.css), carte de 220 px', () => {
    for (const w of [320, 768, 1440]) {
      expect(resolveSizes(CARD_IMAGE_SIZES.reserve, { w, h: 900 })).toBeGreaterThanOrEqual(220);
      expect(resolveSizes(CARD_IMAGE_SIZES.reserve, { w, h: 900 })).toBeLessThanOrEqual(240);
    }
  });

  it('panthéon : max-w 268 px sous md, 290 px dès md (Planche.tsx)', () => {
    expect(resolveSizes(CARD_IMAGE_SIZES.pantheon, { w: 375, h: 800 })).toBeGreaterThanOrEqual(268);
    expect(resolveSizes(CARD_IMAGE_SIZES.pantheon, { w: 767, h: 800 })).toBeGreaterThanOrEqual(268);
    for (const w of [768, 1024, 1440, 1920, 2560]) {
      const got = resolveSizes(CARD_IMAGE_SIZES.pantheon, { w, h: 900 });
      expect(got).toBeGreaterThanOrEqual(290);
      expect(got).toBeLessThanOrEqual(320);
    }
  });

  it('inspecteur : carte de 206 px sous 768 px, 272 px dès 768 px (CardInspector.module.css)', () => {
    expect(resolveSizes(CARD_IMAGE_SIZES.inspector, { w: 375, h: 800 })).toBeGreaterThanOrEqual(206);
    expect(resolveSizes(CARD_IMAGE_SIZES.inspector, { w: 767, h: 800 })).toBeGreaterThanOrEqual(206);
    expect(resolveSizes(CARD_IMAGE_SIZES.inspector, { w: 768, h: 800 })).toBeGreaterThanOrEqual(272);
    expect(resolveSizes(CARD_IMAGE_SIZES.inspector, { w: 1920, h: 1080 })).toBeLessThanOrEqual(300);
  });

  it('plein écran : min(100cqw, 100cqh x 5/7), jamais plus que la fenêtre ni 5/7 de sa hauteur', () => {
    const viewports: Viewport[] = [
      { w: 375, h: 667 },
      { w: 390, h: 844 },
      { w: 844, h: 390 },
      { w: 1024, h: 768 },
      { w: 1440, h: 900 },
      { w: 1920, h: 1080 },
      { w: 1080, h: 1920 },
      { w: 2560, h: 1440 },
    ];
    for (const vp of viewports) {
      const need = Math.min(vp.w - 12, ((vp.h - 56) * 5) / 7);
      const got = resolveSizes(CARD_IMAGE_SIZES.fullscreen, vp);
      expect(got, `plein écran ${vp.w}x${vp.h}`).toBeGreaterThanOrEqual(need);
      expect(got, `plein écran ${vp.w}x${vp.h} (excès)`).toBeLessThanOrEqual(need * 1.5 + 60);
    }
  });

  it('reveal : colonne de 320 px (90 vw au plus) agrandie jusqu’à 1,36 (RevealScene.module.css)', () => {
    for (const w of [320, 375, 768, 899]) {
      const need = Math.min(320, 0.9 * w) * 1.06;
      expect(resolveSizes(CARD_IMAGE_SIZES.reveal, { w, h: 800 })).toBeGreaterThanOrEqual(need);
    }
    for (const w of [900, 1440, 1920]) {
      expect(resolveSizes(CARD_IMAGE_SIZES.reveal, { w, h: 900 })).toBeGreaterThanOrEqual(320 * 1.36);
    }
  });

  it('default : 300 px', () => {
    expect(resolveSizes(CARD_IMAGE_SIZES.default, { w: 1280, h: 800 })).toBe(300);
  });
});
