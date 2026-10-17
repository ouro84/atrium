#!/usr/bin/env node
// scripts/gen-textures.mjs
//
// Textures procédurales de l'atrium (issue #186) et des cartes (issue #153) : pierre (frise
// des salles), bois (étagères, #191), métal brossé (cartes SSR/UR/LR), gravure fluide (UR),
// hachures fines (SSR) et champ d'étoiles (LR). 100 % procédural, aucune image tierce :
// graine fixe (mulberry32), bruit périodique (tuilage parfait), PNG gris 1 canal sans perte.
// Deux exécutions donnent des fichiers identiques octet pour octet. Les textures holo sont
// utilisées en luminance dans les fusions CSS (`background-blend-mode`, `mix-blend-mode`),
// jamais en masque.
// Ne pas éditer les PNG à la main : relancer ce script.
//
// Usage :
//   node scripts/gen-textures.mjs [outDir]    # défaut : public/textures

import sharp from 'sharp';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_OUT = fileURLToPath(new URL('../public/textures', import.meta.url));
const OUT = process.argv[2] ?? DEFAULT_OUT;
mkdirSync(OUT, { recursive: true });

const mulberry32 = a => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// Bruit de valeur périodique (période P cellules), lissage quintique.
function makeNoise(seed, P) {
  const r = mulberry32(seed); const g = new Float32Array(P * P).map(() => r());
  const f = t => t * t * t * (t * (t * 6 - 15) + 10);
  return (x, y) => { // x,y en cellules
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const a = ((xi % P) + P) % P, b = ((yi % P) + P) % P, a1 = (a + 1) % P, b1 = (b + 1) % P;
    const u = f(xf), v = f(yf);
    const n00 = g[b * P + a], n10 = g[b * P + a1], n01 = g[b1 * P + a], n11 = g[b1 * P + a1];
    return (n00 * (1 - u) + n10 * u) * (1 - v) + (n01 * (1 - u) + n11 * u) * v;
  };
}
// fBm périodique : la période double à chaque octave, l'image fait exactement `cells` cellules à l'octave 0.
function fbm(seed, cells, octaves, gain = 0.5) {
  const ns = Array.from({ length: octaves }, (_, o) => makeNoise(seed + o * 101, cells << o));
  return (u, v) => { let s = 0, amp = 1, norm = 0; for (let o = 0; o < octaves; o++) { const k = cells << o; s += amp * ns[o](u * k, v * k); norm += amp; amp *= gain; } return s / norm; };
}
const save = async (name, W, H, fn, { ss = 1, out = W } = {}) => {
  const w = W * ss, h = H * ss, buf = Buffer.alloc(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) buf[y * w + x] = Math.max(0, Math.min(255, Math.round(fn(x / w, y / h, x, y, w, h) * 255)));
  let img = sharp(buf, { raw: { width: w, height: h, channels: 1 } });
  if (ss > 1) img = img.resize(out, Math.round(out * H / W), { kernel: 'lanczos3' });
  await img.toColourspace('b-w').png({ compressionLevel: 9 }).toFile(join(OUT, name));
  console.log('ok', name);
};

// Pierre — 1024², fBm 6 octaves + veines « ridged » par domain warp (teintée en CSS).
{
  const b = fbm(101, 4, 6), w1 = fbm(202, 2, 4), w2 = fbm(303, 2, 4), vein = fbm(404, 3, 5);
  await save('stone.png', 1024, 1024, (u, v) => {
    const n = b(u, v);
    const vu = (u + 0.35 * w1(u, v) + 1) % 1, vv = (v + 0.35 * w2(u, v) + 1) % 1;
    const ridge = 1 - Math.abs(vein(vu, vv) * 2 - 1);
    const veins = Math.pow(ridge, 14);
    return 0.62 + (n - 0.5) * 0.28 - veins * 0.22;
  });
}

// Bois — 1024², fibres anisotropes + anneaux déformés (étagères), raccordable.
{
  const ring = fbm(505, 2, 4), fib = makeNoise(606, 512), low = fbm(707, 2, 3);
  await save('wood.png', 1024, 1024, (u, v) => {
    const w = ring(u, v * 0.25 + 0.0);
    const rings = 0.5 + 0.5 * Math.sin((v * 14 + w * 1.8) * Math.PI * 2);
    const fibers = fib(u * 512 * 0.06, v * 512);
    return 0.42 + rings * 0.16 + (fibers - 0.5) * 0.18 + (low(u, v) - 0.5) * 0.12;
  });
}

// Métal brossé — 1024², stries anisotropes, moyenne ≈ 0.55 (cartes SSR, UR et laque LR, #153).
{
  const r = mulberry32(5), rows = Float32Array.from({ length: 1024 * 4 }, () => r());
  const streak = makeNoise(77, 256), low = fbm(88, 2, 3);
  await save('brushed.png', 1024, 1024, (u, v, x, y) => {
    const s = streak(u * 4, v * 256) * 0.6 + rows[(y * 4 + Math.floor(u * 4)) % rows.length] * 0.15;
    return 0.38 + s * 0.3 + (low(u, v) - 0.5) * 0.18;
  });
}

// Gravure fluide (UR) — 1024² (sortie ramenée de 1536² pour le poids), isolignes de fBm
// « warpé », quasi binaire anticrénelé : motif « sunpillar » des cartes UR.
{
  const base = fbm(21, 2, 2, 0.35), wx = fbm(33, 2, 2), wy = fbm(47, 2, 2);
  await save('etch.png', 1024, 1024, (u, v) => {
    const q = base((u + 0.25 * wx(u, v) + 1) % 1, (v + 0.25 * wy(u, v) + 1) % 1);
    const s = Math.sin(q * Math.PI * 2 * 150);
    return 0.5 + 0.5 * Math.tanh(s * 2.2);
  }, { ss: 2, out: 1024 });
}

// Étoiles (LR) — 1024², gris opaque : étoiles 4 et 6 branches de tailles en loi de
// puissance, irrégulières, avec halo, et poussière d'étoiles fine.
{
  const W = 1024, img = new Float32Array(W * W), r = mulberry32(1234);
  const add = (x, y, val) => { x = ((x % W) + W) % W; y = ((y % W) + W) % W; const i = y * W + x; img[i] = 1 - (1 - img[i]) * (1 - Math.min(1, val)); };
  for (let n = 0; n < 520; n++) {
    const cx = r() * W, cy = r() * W, size = 2.5 / Math.pow(1 - r() * 0.97, 0.7); // ≈ 3 à 25 px
    const arms = r() < 0.75 ? 4 : 6, rot = r() * Math.PI, bright = 0.45 + r() * 0.55;
    const R = Math.ceil(size * 1.2);
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const d = Math.hypot(dx, dy) / size, a = Math.atan2(dy, dx) + rot;
      const star = Math.pow(Math.abs(Math.cos(a * arms / 2)), 14) * Math.max(0, 1 - d) * 1.2;
      const core = Math.exp(-d * d * 30), halo = Math.exp(-d * d * 4) * 0.25;
      add(Math.round(cx + dx), Math.round(cy + dy), (star + core + halo) * bright);
    }
  }
  for (let n = 0; n < 9000; n++) add(Math.floor(r() * W), Math.floor(r() * W), r() * 0.35); // poussière d'étoiles fine
  await save('stars.png', W, W, (u, v, x, y) => img[y * W + x]);
}

// Hachures fines (SSR) — 512², lignes diagonales anticrénelées, période 6 px source, légère irrégularité.
{
  const jit = makeNoise(909, 64);
  await save('hatch.png', 512, 512, (u, v, x, y) => {
    const t = (x + y) / Math.SQRT2 + jit(u * 64, v * 64) * 1.2;
    const s = Math.cos(t / 6 * Math.PI * 2 / Math.SQRT2);
    return 0.5 + 0.5 * Math.tanh(s * 2.5);
  }, { ss: 2, out: 512 });
}
