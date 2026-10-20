// components/atelier/engraving/cpu-render.ts
// Repli de la plaque gravée (issue #194, PR b) : sans WebGL ou en mouvement réduit, la même
// lumière calculée une fois en canvas 2D ; et la texture du poncif (pointillé de poudre).
// Port fidèle du prototype « graveur » (`artist/reveal.js`, l. 909-1019).

import { ARCH, EP } from '@/lib/engraving/geometry';
import type { HeightMap } from './heightmap';
import type { BaseColors, PlateMaterial } from './shader';

const clamp = (v: number, a = 0, b = 1): number => Math.max(a, Math.min(b, v));

interface LightModel {
  kd: number;
  ks: number;
  shin: number;
  depth: number;
  metal: number;
}

// ---- Rendu CPU (repli et mouvement réduit) : la même lumière, calculée une fois -----------
// mode 'ground' : l'épure dans le vernis ; 'overlay' : le dos gravé et encré de la rareté.
// Rend null sans canvas 2D, ou en 'overlay' sans matière connue.
export function cpuRender(
  map: HeightMap,
  mode: 'ground' | 'overlay',
  Wd: number,
  Hd: number,
  C: BaseColors,
  mat: PlateMaterial | null,
): HTMLCanvasElement | null {
  const W = Wd;
  const H = Hd;
  const k = W / 100;
  const out = document.createElement('canvas');
  out.width = W;
  out.height = H;
  const ox = out.getContext('2d');
  if (!ox) return null;
  const M: LightModel | null = mode === 'ground' ? { kd: 0.5, ks: 0.2, shin: 30, depth: 2.2, metal: 0 } : mat ? mat.m : null;
  if (!M) return null;
  const src = map.x.getImageData(0, 0, W, H).data;
  const img = ox.createImageData(W, H);
  const o = img.data;
  const MC = mat ? mat.col : null;
  const sdR = (x: number, y: number): number => {
    const qx = Math.abs(x - 50) - 45.4;
    const qy = Math.abs(y - 70) - 65.4;
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - 4.6;
  };
  const sm = (a: number, b: number, x: number): number => {
    const t = clamp((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
  const dep = (i: number): number => Math.max(1 - src[i] / 255, (src[i + 2] / 255) * (mode === 'ground' ? 0.3 : 0));
  const hOf = (xx: number, yy: number): number => {
    xx = clamp(xx, 0, W - 1);
    yy = clamp(yy, 0, H - 1);
    const i = (yy * W + xx) * 4;
    const d = dep(i);
    const b = (src[i + 1] / 255) * 0.17 * (1 - sm(0.02, 0.1, d));
    return -d + b - 0.85 * (1 - sm(0, 1.7, -sdR(xx / k, yy / k)));
  };
  const Lp = [0.5, 0.22, 1.25];
  const sp4 = mat ? mat.split : [0, 0, 0, 0];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const px = x / k;
      const py = y / k;
      const j = (y * W + x) * 4;
      const sd = sdR(px, py);
      const mask = 1 - sm(-1 / k, 1 / k, sd);
      if (mask <= 0) continue;
      const d = dep(j);
      const hx = hOf(x + 1, y) - hOf(x - 1, y);
      const hy = hOf(x, y + 1) - hOf(x, y - 1);
      const inkG = mode === 'ground' ? 0 : sm(0.08, 0.26, d);
      let nx = -hx * M.depth * 0.5 * (1 - inkG * (M.metal ? 0.3 : 0.85));
      let ny = -hy * M.depth * 0.5 * (1 - inkG * (M.metal ? 0.3 : 0.85));
      let nz = 1;
      const nl = Math.hypot(nx, ny, nz);
      nx /= nl;
      ny /= nl;
      nz /= nl;
      let lx = Lp[0] - x / W;
      let ly = Lp[1] - (y / H) * 1.4;
      let lz = Lp[2];
      const ll = Math.hypot(lx, ly, lz);
      lx /= ll;
      ly /= ll;
      lz /= ll;
      let hx2 = lx;
      let hy2 = ly;
      let hz2 = lz + 1;
      const hl = Math.hypot(hx2, hy2, hz2);
      hx2 /= hl;
      hy2 /= hl;
      hz2 /= hl;
      const dl = Math.max(nx * lx + ny * ly + nz * lz, 0);
      const dl0 = Math.max(lz, 0);
      const ndh = Math.max(nx * hx2 + ny * hy2 + nz * hz2, 0);
      const ao = 1 - 0.5 * sm(0.06, 0.8, d);
      let r: number;
      let g: number;
      let b: number;
      let a: number;
      if (mode === 'ground' || !MC) {
        const scr = sm(0.05, 0.2, d);
        const sp = 0.22 * Math.pow(ndh, 10);
        const g0 = (1.05 + 0.45 * dl) * (1 - 0.55 * sm(0, 0.05, d) * (1 - scr));
        const m0 = (0.1 + 0.8 * dl) * ao;
        // Tour 14 : le repli (mouvement réduit, sans WebGL) n'était qu'un aplat. Même cuivre que le
        // shader, figé : brossé à pente 0,15, qui ne se lit que dans la lumière, et la traînée de la
        // lampe (cœur sous la lampe, queue qui s'évase et s'éteint), perpendiculaire au brossé.
        const vv = (py - px * 0.15) * 2.4;
        const vf = Math.floor(vv);
        const vt = vv - vf;
        const vs = vt * vt * (3 - 2 * vt);
        const hsh = (q: number): number => {
          const s = Math.sin(q * 12.9898 + 4.1) * 43758.5453;
          return s - Math.floor(s);
        };
        const hair = sm(0.55, 0.95, hsh(vf) * (1 - vs) + hsh(vf + 1) * vs);
        const gx = (px - 50 + 0.15 * (py - 30)) / 100;
        const gy = (py - 30) / 140;
        const core = Math.exp(-(gx * gx) / 0.0016 - (gy * gy) / 0.012);
        const tail = Math.exp(-(gx * gx) / (0.004 * (1 + 2.2 * Math.abs(gy))) - Math.abs(gy) / 0.7) / Math.sqrt(1 + 2.2 * Math.abs(gy));
        const gl = 0.55 * core + 0.3 * tail;
        const fl = (1 - scr) * (1 + (0.1 + 0.5 * gl) * (hair - 0.4));
        r = C.ground[0] * g0 * fl + (C.lamp[0] * 0.5 + C.copper[0] * 0.35) * gl * (1 - scr) + (C.scribe[0] * m0 + C.lamp[0] * sp) * scr;
        g = C.ground[1] * g0 * fl + (C.lamp[1] * 0.5 + C.copper[1] * 0.35) * gl * (1 - scr) + (C.scribe[1] * m0 + C.lamp[1] * sp) * scr;
        b = C.ground[2] * g0 * fl + (C.lamp[2] * 0.5 + C.copper[2] * 0.35) * gl * (1 - scr) + (C.scribe[2] * m0 + C.lamp[2] * sp) * scr;
        a = 1;
      } else {
        const ia = inkG * 0.95;
        const inB = px > sp4[0] && px < sp4[2] && py > sp4[1] && py < sp4[3];
        const inkC = inB ? MC.inkB : MC.inkA;
        const metal = M.metal && !inB;
        const kk = metal ? (0.28 + 0.8 * dl) * ao : 0.85 + 0.2 * dl;
        const isp = metal ? 0.9 * Math.pow(ndh, 40) : 0.15 * Math.pow(ndh, 30);
        const s = ((0.44 + M.kd * dl) / (0.44 + M.kd * dl0)) * ao;
        const dk = Math.min(s, 1);
        const sp = M.ks * Math.pow(ndh, M.shin);
        const add = (q: number): number => (MC.alb[q] * Math.max(s - 1, 0) * 0.9 + MC.spec[q] * C.lamp[q] * sp) * (1 - ia * 0.75);
        const ink = (q: number): number => (inkC[q] * kk + C.lamp[q] * isp) * ia * (dk + (1 - dk) * inkG * 0.8);
        r = ink(0) + add(0);
        g = ink(1) + add(1);
        b = ink(2) + add(2);
        a = 1 - (1 - ia) * dk;
      }
      a = Math.max(a, r, g, b);
      a = clamp(a);
      const inv = a > 0 ? 1 / a : 0;
      o[j] = clamp(r * inv) * 255;
      o[j + 1] = clamp(g * inv) * 255;
      o[j + 2] = clamp(b * inv) * 255;
      o[j + 3] = a * mask * 255;
    }
  ox.putImageData(img, 0, 0);
  // Le CSS de la scène vise la plaque par `data-plate` (les classes des CSS Modules sont hachées).
  out.dataset.plate = 'img';
  return out;
}

// Le poncif : le dessin du dos reporté sur le vernis en pointillé de poudre (texture du shader).
export function poncifCanvas(map: HeightMap): HTMLCanvasElement | null {
  const k = map.k;
  const c = document.createElement('canvas');
  c.width = map.c.width;
  c.height = map.c.height;
  const x = c.getContext('2d');
  if (!x) return null;
  x.fillStyle = '#000';
  x.fillRect(0, 0, c.width, c.height);
  x.setTransform(k, 0, 0, k, 0, 0);
  x.strokeStyle = '#fff';
  x.lineWidth = 0.62;
  x.lineCap = 'round';
  x.setLineDash([0, 1.55]);
  for (const dd of poncifPaths()) x.stroke(new Path2D(dd));
  return c;
}

function poncifPaths(): string[] {
  const [cx, cy, cw, ch] = EP.cart;
  const [wx, wy, ww, wh] = EP.word;
  const [lx, ly, lw, lh] = EP.logo;
  return [
    ARCH.guide,
    ARCH.bead,
    `M${cx + 1} ${cy + 1}H${cx + cw - 1}V${cy + ch - 1}H${cx + 1}Z`,
    `M${wx} ${wy}H${wx + ww}M${wx} ${wy + wh}H${wx + ww}`,
    'M16 103.4H84M16 108.4H84M16 113.4H70',
    `M${lx + lw / 2} ${ly}L${lx + lw} ${ly + lh}H${lx}Z`,
  ];
}
