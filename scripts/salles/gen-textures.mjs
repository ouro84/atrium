#!/usr/bin/env node
// scripts/salles/gen-textures.mjs
//
// Textures des salles (Cabinet des feuilles, PR 0a) : papier (6), toile de reliure (5), enduit à la
// chaux (5), badigeon (5). Port verbatim de `d/boucle-11/tools/gen-tex.cjs` (paper, cloth, plaster)
// et de `d/boucle-11/tools/badigeon.cjs` du concours des salles.
// Graine fixe (mulberry32), tuilage parfait, WebP RGBA signé (clair au-dessus de la moyenne,
// sombre en dessous, alpha = écart), encodé par famille (`WEBP_*` de lib.mjs, #154). Deux exécutions
// donnent des fichiers identiques octet pour octet avec le `sharp` du package-lock. Le badigeon part de la seule entrée non reproductible,
// `scripts/salles/sources/badigeon-source.jpg` (photo Cloudflare, voir README.md).
// `public/salles/tex/ink.webp` n'est PAS produit ici (entrée commitée telle quelle).
// Ne jamais éditer les WebP à la main : relancer ce script.
//
// Usage :
//   node scripts/salles/gen-textures.mjs [outDir]    # défaut : public/salles/tex

import sharp from 'sharp';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeNoise, mulberry32, saveSigned, WEBP_BADIGEON, WEBP_PLASTER } from './lib.mjs';

const DEFAULT_OUT = fileURLToPath(new URL('../../public/salles/tex', import.meta.url));
const BADIGEON_SRC = fileURLToPath(new URL('./sources/badigeon-source.jpg', import.meta.url));
const OUT = process.argv[2] ?? DEFAULT_OUT;
mkdirSync(OUT, { recursive: true });

function drawWrap(field, S, x, y, val, w = 1) { const xi = ((Math.round(x) % S) + S) % S, yi = ((Math.round(y) % S) + S) % S; field[yi * S + xi] += val * w; }

// 1. Papier : 6 variantes (formation nuageuse + fibres + bruit fin), paramètres propres à chaque graine.
const PAPER = [[11, 4, 120], [23, 6, 160], [37, 3, 90], [41, 8, 200], [53, 5, 140], [67, 4, 110]];
async function paper() {
  for (let k = 0; k < PAPER.length; k++) {
    const [seed, cells, fibres] = PAPER[k]; const S = 256, r = mulberry32(seed);
    const n1 = makeNoise(seed * 3, cells), n2 = makeNoise(seed * 5, cells * 4), field = new Float32Array(S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = x / S, v = y / S;
      field[y * S + x] = 0.2 * n1(u * cells, v * cells) + 0.14 * n2(u * cells * 4, v * cells * 4) + 0.42 * (r() * 2 - 1);
    }
    for (let f = 0; f < fibres; f++) {
      let x = r() * S, y = r() * S, a = r() * Math.PI * 2; const len = 6 + r() * 34, s = (r() < 0.55 ? 1 : -1) * (0.35 + r() * 0.55), bend = (r() - 0.5) * 0.12;
      for (let t = 0; t < len; t++) { const fade = Math.sin(Math.PI * t / len); drawWrap(field, S, x, y, s * fade); x += Math.cos(a); y += Math.sin(a); a += bend; }
    }
    await saveSigned(OUT, `paper-${k + 1}.webp`, S, field, [255, 252, 244], [58, 44, 32], 0.55);
  }
}

// 2. Toile de reliure (boîtes) : 5 variantes, armure toile avec fils irréguliers et flammes.
async function cloth() {
  for (let k = 0; k < 5; k++) {
    const seed = 101 + k * 17, S = 256, P = 4, r = mulberry32(seed), field = new Float32Array(S * S);
    const nT = S / P, warp = Array.from({ length: nT }, () => 0.6 + r() * 0.8), weft = Array.from({ length: nT }, () => 0.6 + r() * 0.8);
    const slub = makeNoise(seed * 7, 16), cloud = makeNoise(seed * 11, 4);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const ix = Math.floor(x / P), iy = Math.floor(y / P), over = (ix + iy) % 2 === 0;
      const px = (x % P) / P, py = (y % P) / P;
      const along = over ? Math.sin(Math.PI * px) * warp[ix] : Math.sin(Math.PI * py) * weft[iy];
      const sl = slub((x / S) * 16 * (over ? 1 : 4), (y / S) * 16 * (over ? 4 : 1));
      field[y * S + x] = 0.55 * (along - 0.55) + 0.25 * sl + 0.25 * cloud(x / S * 4, y / S * 4) + 0.18 * (r() * 2 - 1);
    }
    await saveSigned(OUT, `cloth-${k + 1}.webp`, S, field, [255, 250, 240], [40, 32, 26], 0.6);
  }
}

// 3. Enduit à la chaux : marbrures larges, voile de reprises, grain fin ; 5 variantes tuilables.
async function plaster() {
  for (let k = 0; k < 5; k++) {
    const seed = 701 + k * 29, S = 384, r = mulberry32(seed), field = new Float32Array(S * S);
    const n1 = makeNoise(seed, 3 + (k % 2)), n2 = makeNoise(seed * 3, 9 + k), n3 = makeNoise(seed * 7, 32), n4 = makeNoise(seed * 13, 2);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = x / S, v = y / S, P1 = 3 + (k % 2), P2 = 9 + k;
      field[y * S + x] = 0.42 * n1(u * P1, v * P1) + 0.22 * n4(u * 2, v * 2) + 0.2 * n2(u * P2, v * P2) + 0.12 * n3(u * 32, v * 32) + 0.16 * (r() * 2 - 1);
    }
    await saveSigned(OUT, `plaster-${k + 1}.webp`, S, field, [255, 248, 236], [36, 26, 18], 0.75, WEBP_PLASTER);
  }
}

// 4. Badigeon : réduit la photo source en patine signée, tuilable, en 5 variantes.
// Luminance seule (la couleur vient des jetons), éclairage de la photo retiré (flou très large soustrait),
// 5 recadrages différents, rendus tuilables (fondu avec la copie décalée d'une demi-tuile), alpha = écart signé.
const CROPS = [[0, 0], [384, 0], [0, 384], [384, 384], [192, 192]], C = 640, S = 384;
async function badigeon() {
  const { data, info } = await sharp(BADIGEON_SRC).greyscale().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height;
  const low = (await sharp(BADIGEON_SRC).greyscale().blur(160).raw().toBuffer());
  const f = new Float32Array(W * H); let m = 0, q = 0;
  for (let i = 0; i < W * H; i++) { f[i] = data[i] - low[i]; m += f[i]; }
  m /= W * H; for (let i = 0; i < W * H; i++) { f[i] -= m; q += f[i] * f[i]; }
  const sd = Math.sqrt(q / (W * H));
  for (let k = 0; k < CROPS.length; k++) {
    const [ox, oy] = CROPS[k], A = new Float32Array(C * C), T = new Float32Array(C * C);
    for (let y = 0; y < C; y++) for (let x = 0; x < C; x++) A[y * C + x] = f[(oy + y) * W + ox + x] / sd;
    // tuilage séparable : d'abord en x (fondu avec la copie décalée d'une demi-tuile en x), puis en y
    const X = new Float32Array(C * C);
    for (let y = 0; y < C; y++) for (let x = 0; x < C; x++) { const w = Math.pow(Math.sin(Math.PI * x / C), 0.8); X[y * C + x] = A[y * C + x] * w + A[y * C + (x + C / 2) % C] * (1 - w); }
    for (let y = 0; y < C; y++) for (let x = 0; x < C; x++) { const w = Math.pow(Math.sin(Math.PI * y / C), 0.8); T[y * C + x] = X[y * C + x] * w + X[((y + C / 2) % C) * C + x] * (1 - w); }
    // RGBA signé : clair (chaux) au-dessus de la moyenne, sombre (terre) en dessous.
    const buf = Buffer.alloc(C * C * 4);
    for (let i = 0; i < C * C; i++) {
      const v = T[i] * 0.32, c = v > 0 ? [255, 247, 230] : [70, 44, 24];
      buf[i * 4] = c[0]; buf[i * 4 + 1] = c[1]; buf[i * 4 + 2] = c[2]; buf[i * 4 + 3] = Math.round(Math.min(1, Math.abs(v)) * 255);
    }
    await sharp(buf, { raw: { width: C, height: C, channels: 4 } }).resize(S, S).webp(WEBP_BADIGEON).toFile(join(OUT, `badigeon-${k + 1}.webp`));
  }
}

await paper();
await cloth();
await plaster();
await badigeon();
console.log(`textures des salles écrites dans ${OUT}`);
