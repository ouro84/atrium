// lib/chroma-key.ts
// Issue #188 : détourage d'une illustration générée sur fond chroma uni.
// Best-effort (RG-10) : la clé refuse plutôt que de produire une découpe sale
// (fond non uni, premier plan hors bornes) ; l'appelant laisse alors
// cutout_url_<stade> à null et le lot BiRefNet local (scripts/cutout/) prend
// le relais. Module serveur (sharp), sans dépendance Supabase.

import sharp from 'sharp';
import type { CardType } from '@/types';

export type ChromaKey = 'green' | 'magenta';

// Magenta pour PLANT : une créature verte sur fond vert serait trouée par la
// clé. Vert pour tous les autres types.
export function chromaKeyFor(type: CardType): ChromaKey {
  return type === 'PLANT' ? 'magenta' : 'green';
}

export type CutoutResult =
  | { ok: true; buffer: Buffer }
  | { ok: false; reason: 'background' | 'coverage' | 'decode' };

// Valeurs de départ, à ajuster sur l'essai réel (une génération par type).
export const BORDER_FRACTION = 0.02;
export const BORDER_UNIFORM_MIN = 0.85;
export const BORDER_DISTANCE_MAX = 60;
export const ALPHA_T0 = 40;
export const ALPHA_T1 = 90;
export const COVERAGE_MIN = 0.04;
export const COVERAGE_MAX = 0.8;
// Dominance de la clé, en fraction de celle du fond : un pixel où le canal de la
// clé domine autant que sur le fond est du fond, même s'il est plus sombre.
// Essai réel du 2026-10-16 (flux-klein, 5 types) : malgré « no cast shadow »,
// le modèle dessine une ombre au sol vert foncé, loin de la clé en RVB (gardée
// par la seule distance) mais aussi « verte » que le fond. Au-delà de
// DOMINANCE_T1 × dominance du fond → transparent ; en deçà de DOMINANCE_T0 → opaque.
// Seuils plus tolérants pour le magenta (PLANT) : les rouges et roses d'une
// fleur sont proches du magenta et seraient troués ; une ombre violette peut
// rester sur une Plante, compromis assumé (le lot BiRefNet garde aussi des ombres).
export const DOMINANCE_T0 = { green: 0.12, magenta: 0.35 } as const;
export const DOMINANCE_T1 = { green: 0.3, magenta: 0.6 } as const;

type Rgb = [number, number, number];

function isOnBorder(x: number, y: number, width: number, height: number, bw: number, bh: number): boolean {
  return x < bw || x >= width - bw || y < bh || y >= height - bh;
}

// Médiane par canal des pixels du cadre, par histogramme (aucune allocation
// proportionnelle au nombre de pixels).
function medianBorderColor(data: Uint8Array, width: number, height: number, bw: number, bh: number): Rgb {
  const hist = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)];
  let count = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!isOnBorder(x, y, width, height, bw, bh)) continue;
      const i = (y * width + x) * 4;
      hist[0][data[i]]++;
      hist[1][data[i + 1]]++;
      hist[2][data[i + 2]]++;
      count++;
    }
  }
  const median = (h: Uint32Array): number => {
    let acc = 0;
    for (let v = 0; v < 256; v++) {
      acc += h[v];
      if (acc * 2 >= count) return v;
    }
    return 255;
  };
  return [median(hist[0]), median(hist[1]), median(hist[2])];
}

export async function cutoutFromChroma(image: Buffer): Promise<CutoutResult> {
  let data: Uint8Array;
  let width: number;
  let height: number;
  try {
    const raw = await sharp(image).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    data = new Uint8Array(raw.data.buffer, raw.data.byteOffset, raw.data.byteLength);
    width = raw.info.width;
    height = raw.info.height;
    if (raw.info.channels !== 4 || width < 1 || height < 1) return { ok: false, reason: 'decode' };
  } catch (err) {
    console.warn(`[chroma-key] décodage impossible: ${(err as Error).message}`);
    return { ok: false, reason: 'decode' };
  }

  const bw = Math.max(1, Math.round(width * BORDER_FRACTION));
  const bh = Math.max(1, Math.round(height * BORDER_FRACTION));
  const key = medianBorderColor(data, width, height, bw, bh);

  // Fond uni : une part suffisante du cadre doit être proche de la clé.
  let borderTotal = 0;
  let borderNear = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!isOnBorder(x, y, width, height, bw, bh)) continue;
      const i = (y * width + x) * 4;
      const dr = data[i] - key[0];
      const dg = data[i + 1] - key[1];
      const db = data[i + 2] - key[2];
      borderTotal++;
      if (Math.sqrt(dr * dr + dg * dg + db * db) <= BORDER_DISTANCE_MAX) borderNear++;
    }
  }
  if (borderTotal === 0 || borderNear / borderTotal < BORDER_UNIFORM_MIN) {
    return { ok: false, reason: 'background' };
  }

  // Canaux dominants de la clé : G pour un vert, R et B pour un magenta.
  const keyIsGreen = key[1] >= key[0] && key[1] >= key[2];
  const dominance = (r: number, g: number, b: number): number =>
    keyIsGreen ? g - Math.max(r, b) : Math.min(r, b) - g;
  const keyDominance = Math.max(1, dominance(key[0], key[1], key[2]));
  const keyName: ChromaKey = keyIsGreen ? 'green' : 'magenta';
  const domT0 = DOMINANCE_T0[keyName] * keyDominance;
  const domT1 = DOMINANCE_T1[keyName] * keyDominance;

  const out = new Uint8Array(data.length);
  let foreground = 0;
  const span = ALPHA_T1 - ALPHA_T0;
  for (let p = 0, i = 0; p < width * height; p++, i += 4) {
    const dr = data[i] - key[0];
    const dg = data[i + 1] - key[1];
    const db = data[i + 2] - key[2];
    const d = Math.sqrt(dr * dr + dg * dg + db * db);
    let alpha: number;
    if (d <= ALPHA_T0) alpha = 0;
    else if (d >= ALPHA_T1) alpha = 255;
    else alpha = Math.round(((d - ALPHA_T0) / span) * 255);
    // Ombres et liserés de la teinte de la clé : transparents même loin en RVB.
    const dom = dominance(data[i], data[i + 1], data[i + 2]);
    if (dom >= domT1) alpha = 0;
    else if (dom > domT0) alpha = Math.min(alpha, Math.round(((domT1 - dom) / (domT1 - domT0)) * 255));

    let r = data[i];
    let g = data[i + 1];
    let b = data[i + 2];
    if (alpha === 0) {
      r = 0;
      g = 0;
      b = 0;
    } else if (alpha < 255) {
      // Dé-débordement : le liseré garde la teinte de la clé, on plafonne les
      // canaux dominants au maximum des autres.
      if (keyIsGreen) {
        g = Math.min(g, Math.max(r, b));
      } else {
        const cap = g;
        r = Math.min(r, cap);
        b = Math.min(b, cap);
      }
    }
    out[i] = r;
    out[i + 1] = g;
    out[i + 2] = b;
    out[i + 3] = alpha;
    if (alpha > 128) foreground++;
  }

  const coverage = foreground / (width * height);
  if (coverage < COVERAGE_MIN || coverage > COVERAGE_MAX) {
    return { ok: false, reason: 'coverage' };
  }

  try {
    const buffer = await sharp(Buffer.from(out.buffer, out.byteOffset, out.byteLength), {
      raw: { width, height, channels: 4 },
    })
      .webp({ quality: 90, alphaQuality: 100 })
      .toBuffer();
    return { ok: true, buffer };
  } catch (err) {
    console.warn(`[chroma-key] encodage impossible: ${(err as Error).message}`);
    return { ok: false, reason: 'decode' };
  }
}
