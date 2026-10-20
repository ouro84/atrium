#!/usr/bin/env node
// scripts/gen-reveal-wall.mjs
//
// Le mur du cabinet du graveur (reveal de l'Atelier, issue #194, PR b), calculé à graine fixe
// (mulberry32), sans appel d'API. Masques alpha seulement (blanc + alpha) : la couleur vient des
// jetons `--color-reveal-*`, posée en CSS sous le masque.
//   plaster-hi.webp / plaster-lo.webp : enduit à la chaux (marbrures, reprises, grain), tuilable 384 px.
//   feston.webp : la tache qu'une lampe d'atelier à faisceau conique pose sur le mur
//   (E = I(θ)·d/r³, compression logarithmique, tramage).
// `atelier.webp` (fond de l'atelier) n'est PAS généré ici : image Cloudflare figée, copiée telle quelle.
// Deux exécutions donnent des fichiers identiques octet pour octet. Ne pas éditer les WebP à la
// main : relancer ce script.
//
// Usage :
//   node scripts/gen-reveal-wall.mjs [outDir]    # défaut : public/reveal

import sharp from 'sharp';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_OUT = fileURLToPath(new URL('../public/reveal', import.meta.url));
const OUT = process.argv[2] ?? DEFAULT_OUT;
mkdirSync(OUT, { recursive: true });

const mulberry32 = a => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// Bruit de valeur périodique (période P cellules), lissage quintique.
function makeNoise(seed, P) {
  const r = mulberry32(seed); const g = new Float32Array(P * P).map(() => r() * 2 - 1);
  const f = t => t * t * t * (t * (t * 6 - 15) + 10);
  return (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), u = f(x - xi), v = f(y - yi);
    const a = ((xi % P) + P) % P, b = ((yi % P) + P) % P, a1 = (a + 1) % P, b1 = (b + 1) % P;
    return (g[b * P + a] * (1 - u) + g[b * P + a1] * u) * (1 - v) + (g[b1 * P + a] * (1 - u) + g[b1 * P + a1] * u) * v; };
}
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

async function alphaWebp(name, W, H, fn, seed, q = 70) {
  const r = mulberry32(seed), buf = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4, a = clamp(fn(x, y)) * 255 + (r() + r() - 1) * 1.2;
    buf[i] = 255; buf[i + 1] = 255; buf[i + 2] = 255; buf[i + 3] = Math.round(clamp(a, 0, 255));
  }
  await sharp(buf, { raw: { width: W, height: H, channels: 4 } }).webp(q >= 100 ? { lossless: true, effort: 6 } : { quality: q, alphaQuality: q, effort: 6 }).toFile(join(OUT, name));
}

async function plaster() {
  const S = 384, seed = 1931, r = mulberry32(seed), field = new Float32Array(S * S);
  const n1 = makeNoise(seed, 3), n2 = makeNoise(seed * 3, 11), n3 = makeNoise(seed * 7, 48), n4 = makeNoise(seed * 13, 2);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S;
    field[y * S + x] = 0.42 * n1(u * 3, v * 3) + 0.22 * n4(u * 2, v * 2) + 0.2 * n2(u * 11, v * 11) + 0.12 * n3(u * 48, v * 48) + 0.14 * (r() * 2 - 1);
  }
  await alphaWebp('plaster-hi.webp', S, S, (x, y) => Math.max(0, field[y * S + x]) * 0.9, 7, 92);
  await alphaWebp('plaster-lo.webp', S, S, (x, y) => Math.max(0, -field[y * S + x]) * 0.9, 8, 92);
}

// Lampe d'atelier : faisceau conique, demi-ouverture alpha, bord doux soft, à la distance d du mur.
async function feston() {
  const W = 320, H = 450, d = 0.46, alpha = 27, soft = 8, ppu = 160, off = 20, k = 16, rad = Math.PI / 180;
  const E = new Float32Array(W * H); let max = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const X = (x - W / 2) / ppu, h = (y + off) / ppu;
    const rr = Math.sqrt(X * X + d * d + h * h), th = Math.atan2(Math.sqrt(X * X + d * d), h);
    const beam = 1 - smooth((alpha - soft) * rad, (alpha + soft * 0.5) * rad, th);
    const spill = 0.04 * (1 - smooth((alpha - 4) * rad, (alpha + 32) * rad, th));
    const e = (beam + spill) * d / (rr * rr * rr);
    E[y * W + x] = e; if (e > max) max = e;
  }
  await alphaWebp('feston.webp', W, H, (x, y) => {
    const v = Math.log(1 + k * E[y * W + x] / max) / Math.log(1 + k);
    const ex = 1 - smooth(0.62, 1, Math.abs(x - W / 2) / (W / 2)), ey = 1 - smooth(0.58, 1, y / H);
    return v * ex * ey;
  }, 9, 100);
}

await plaster();
await feston();
console.log(`gen-reveal-wall : plaster-hi, plaster-lo, feston écrits dans ${OUT}`);
