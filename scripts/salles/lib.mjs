// scripts/salles/lib.mjs
//
// Primitives partagées des générateurs de matière des salles (Cabinet des feuilles, PR 0a) :
// port VERBATIM de `d/boucle-11/tools/gen-tex.cjs` (l. 6-23, 59-66, 153-160) du concours des salles.
// Toute modification change les octets des WebP de `public/salles/` : relancer les deux scripts,
// contrôler visuellement et commiter le diff (voir scripts/salles/README.md).
// Exception à « verbatim » (#154, PR 1) : l'ENCODAGE WebP (qualités) est réglé ici et dans les
// générateurs pour le poids des sorties ; les pixels, eux, sont ceux du prototype.

import sharp from 'sharp';
import { join } from 'node:path';

/** PRNG mulberry32 : flottants dans [0, 1). */
export const mulberry32 = a => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/**
 * Bruit de valeur périodique SIGNÉ (période P cellules, valeurs dans [-1, 1]), lissage quintique.
 * Différent de celui de scripts/gen-textures.mjs (non signé) : ne pas les fusionner.
 */
export function makeNoise(seed, P) {
  const r = mulberry32(seed); const g = new Float32Array(P * P).map(() => r() * 2 - 1);
  const f = t => t * t * t * (t * (t * 6 - 15) + 10);
  return (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), u = f(x - xi), v = f(y - yi);
    const a = ((xi % P) + P) % P, b = ((yi % P) + P) % P, a1 = (a + 1) % P, b1 = (b + 1) % P;
    return (g[b * P + a] * (1 - u) + g[b * P + a1] * u) * (1 - v) + (g[b1 * P + a] * (1 - u) + g[b1 * P + a1] * u) * v; };
}
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// Encodage WebP des sorties (#154, PR 1). Réglé pour le plus petit fichier qui reste fidèle à l'ancien :
// écart moyen <= 1,5 et 99,9e centile <= 10 (échelle 0-255) une fois composé sur gris 128. Les valeurs
// et les mesures sont dans scripts/salles/README.md (« Encodage »). `effort: 6` partout : plus lent,
// plus léger, toujours déterministe.
/** Grain à haute fréquence (paper, cloth) : presque sans perte, le bruit est le contenu, un alpha quantifié le détruirait. */
export const WEBP_GRAIN = { lossless: true, nearLossless: true, quality: 40, effort: 6 };
/** Enduit (plaster) : marbrures + grain, alpha réduit à 15 niveaux (le grain sert de tramage). */
export const WEBP_PLASTER = { quality: 30, alphaQuality: 65, effort: 6 };
/** Badigeon : alpha d'une photo, 24 niveaux ; en dessous le 99,9e centile dépasse 10. */
export const WEBP_BADIGEON = { quality: 40, alphaQuality: 71, effort: 6 };
/** Verrière et verrière traversée par le tilleul : alpha à 16 niveaux, le grain de ±3 % fait le tramage (contrôlé à contraste ×4). */
export const WEBP_VERRIERE = { quality: 30, alphaQuality: 70, effort: 6 };
/** Ombre du tilleul : pénombre sans grain, alpha gardé à 96 niveaux pour ne pas faire de marches. */
export const WEBP_LEAVES = { quality: 40, alphaQuality: 80, effort: 6 };
/** Feston : dégradé logarithmique tramé à ±1,2, 88 niveaux ; 96 niveaux (alphaQuality 80) dépasse 60 Ko. */
export const WEBP_SCALLOP = { quality: 20, alphaQuality: 79, effort: 6 };
/** Lavis : presque sans perte (251 niveaux, tramage gardé) et déjà sous 60 Ko. */
export const WEBP_WASH = { lossless: true, nearLossless: true, quality: 60, effort: 6 };

/** Grain signé -> RGBA : clair (fibre éclairée) ou sombre (fibre à l'ombre), alpha = |v|. */
export async function saveSigned(outDir, name, S, field, light, dark, gain, webp = WEBP_GRAIN) {
  const buf = Buffer.alloc(S * S * 4);
  for (let i = 0; i < S * S; i++) { const v = field[i]; const c = v > 0 ? light : dark; buf[i * 4] = c[0]; buf[i * 4 + 1] = c[1]; buf[i * 4 + 2] = c[2]; buf[i * 4 + 3] = Math.round(clamp(Math.abs(v) * gain) * 255); }
  await sharp(buf, { raw: { width: S, height: S, channels: 4 } }).webp(webp).toFile(join(outDir, name));
}

/**
 * Lumière pré-rendue : alpha = fn(x, y) dans [0, 1], tramée contre le banding, WebP sans perte par défaut.
 * Renvoie le tampon RGBA brut, pour qu'une passe finale puisse le ré-encoder sans repasser par une perte.
 */
export async function light(outDir, name, W, H, fn, col, webp = { lossless: true }) {
  const r = mulberry32(999 + W), buf = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4, a = clamp(fn(x, y)) * 255 + (r() + r() - 1) * 1.2;
    buf[i] = col[0]; buf[i + 1] = col[1]; buf[i + 2] = col[2]; buf[i + 3] = Math.round(clamp(a, 0, 255));
  }
  await sharp(buf, { raw: { width: W, height: H, channels: 4 } }).webp(webp).toFile(join(outDir, name));
  return buf;
}

/** Flou de boîte séparable de rayon r, bords répliqués. */
export function boxBlur(src, W, H, r) {
  const tmp = new Float32Array(W * H), out = new Float32Array(W * H);
  for (let y = 0; y < H; y++) { let acc = 0; for (let x = -r; x <= r; x++) acc += src[y * W + Math.min(W - 1, Math.max(0, x))];
    for (let x = 0; x < W; x++) { tmp[y * W + x] = acc / (2 * r + 1); acc += src[y * W + Math.min(W - 1, x + r + 1)] - src[y * W + Math.max(0, x - r)]; } }
  for (let x = 0; x < W; x++) { let acc = 0; for (let y = -r; y <= r; y++) acc += tmp[Math.min(H - 1, Math.max(0, y)) * W + x];
    for (let y = 0; y < H; y++) { out[y * W + x] = acc / (2 * r + 1); acc += tmp[Math.min(H - 1, y + r + 1) * W + x] - tmp[Math.max(0, y - r) * W + x]; } }
  return out;
}
