#!/usr/bin/env node
// scripts/salles/gen-lumieres.mjs
//
// Lumières pré-rendues des salles (Cabinet des feuilles, PR 0a) : halo, poussière (motes), lavis (wash),
// flaque de lampe (lamp), feston de projecteur (scallop) et sa couronne (crown), ombre du tilleul (leaves),
// tache de la verrière (verriere), verrière traversée par le tilleul (verriere-tilleul, -2) et soleil du
// tilleul (soleil-tilleul, -2). Port verbatim des outils du prototype du concours des salles :
// `d/boucle-11/tools/gen-tex.cjs`, `teinte-tilleul.cjs`, `gen-verriere.cjs`, `verriere-tilleul.cjs`
// (premier bloc seulement) et `d/boucle-12/tools/soleil-tilleul.cjs`.
// Graines fixes, aucune entrée externe. Les compositions RELISENT sur disque les fichiers déjà écrits
// (crown ← scallop ; verriere-tilleul* et soleil-tilleul* ← verriere + leaves), comme le prototype :
// sinon les octets diffèrent. Deux exécutions donnent des fichiers identiques octet pour octet avec le
// `sharp` du package-lock. Ne jamais éditer les WebP à la main : relancer ce script.
//
// Poids (#154, PR 1) : scallop, leaves et verriere sont d'abord écrits à l'ANCIEN encodage (celui que les
// compositions relisent, donc leurs entrées ne changent pas d'un octet), puis une PASSE FINALE les réécrit
// au nouvel encodage (`WEBP_*` de lib.mjs) depuis leur tampon brut, sans second encodage avec perte.
// verriere-tilleul*, wash : jamais relus, écrits une seule fois au nouvel encodage. Ne pas déplacer
// la passe finale avant les compositions.
//
// Usage :
//   node scripts/salles/gen-lumieres.mjs [outDir]    # défaut : public/salles/lumiere

import sharp from 'sharp';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boxBlur, clamp, light as lightTo, mulberry32, smooth, WEBP_LEAVES, WEBP_SCALLOP, WEBP_VERRIERE, WEBP_WASH } from './lib.mjs';

const DEFAULT_OUT = fileURLToPath(new URL('../../public/salles/lumiere', import.meta.url));
const OUT = process.argv[2] ?? DEFAULT_OUT;
mkdirSync(OUT, { recursive: true });
const light = (name, W, H, fn, col, webp) => lightTo(OUT, name, W, H, fn, col, webp);
const file = name => join(OUT, name);
// Relecture par tampon, pas par chemin : sous Windows `sharp(chemin)` garde le fichier ouvert (mappé)
// jusqu'au ramasse-miettes, et la passe finale ne pourrait plus le réécrire.
const read = name => readFileSync(file(name));

// Tampons bruts des fichiers relus par une composition, à ré-encoder en dernier (passe finale).
const finals = [];

// 1. Halo rond (lumière de salle, reflet mobile du hors-texte).
async function halo() {
  await light('halo.webp', 512, 512, (x, y) => { const d = Math.hypot(x - 256, y - 256) / 256; return Math.exp(-d * d * 7) * (1 - smooth(0.75, 1, d)); }, [255, 243, 220]);
}

// Poussière en suspension : densité qui retombe vers les bords (pas de masque à animer).
async function motes() {
  const W = 720, H = 480, r = mulberry32(4242), buf = new Float32Array(W * H);
  for (let p = 0; p < 700; p++) {
    const x = r() * W, y = r() * H, e = Math.hypot((x - W / 2) / (W / 2), (y - H / 2) / (H / 2)), w = Math.pow(1 - smooth(0.1, 1, e), 1.4);
    if (r() > w) continue;
    const big = r() < 0.12, rad = big ? 2.8 + r() * 2.4 : 0.6 + r() * 1.6, al = (big ? 0.16 : 0.4 + r() * 0.6) * w;
    for (let yy = Math.floor(y - rad - 2); yy <= y + rad + 2; yy++) for (let xx = Math.floor(x - rad - 2); xx <= x + rad + 2; xx++) {
      if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
      const d = Math.hypot(xx - x, yy - y); buf[yy * W + xx] = Math.max(buf[yy * W + xx], al * (1 - smooth(rad * 0.4, rad + 1, d)));
    }
  }
  await light('motes.webp', W, H, (x, y) => buf[y * W + x], [255, 247, 230]);
}

// Lavis d'un projecteur de plafond invisible : ovale vertical, plus dense dans le tiers haut, chute adoucie.
async function wash() {
  await light('wash.webp', 520, 680, (x, y) => {
    const dx = (x - 260) / 255, dy = (y - 250) / (y < 250 ? 245 : 420), d = Math.sqrt(dx * dx + dy * dy);
    const body = Math.pow(1 - smooth(0, 1, d), 1.7);
    const hot = Math.exp(-Math.pow((x - 260) / 150, 2) - Math.pow((y - 190) / 120, 2));
    return 0.8 * body + 0.22 * hot;
  }, [255, 243, 219], WEBP_WASH);
}

// Flaque d'une lampe de table vue d'en haut (idle de nuit) : plateau large, chute adoucie en courbe en S, tramée.
async function lamp() {
  await light('lamp.webp', 512, 448, (x, y) => { const dx = (x - 256) / 256, dy = (y - 224) / 224, d = Math.sqrt(dx * dx + dy * dy); return Math.pow(1 - smooth(0.18, 1, d), 1.25) * (0.86 + 0.14 * Math.exp(-d * d * 9)); }, [255, 236, 200]);
}

// La lumière d'un projecteur de plafond sur le mur, calculée et non dessinée.
// Un projecteur à faisceau conique, placé à la distance d du mur, éclaire le plan du mur : l'intersection
// du cône et du plan est une hyperbole (le « feston » des salles de musée). Éclairement physique
// E = I(θ) · cos(β) / r² = I(θ) · d / r³ ; I(θ) = profil du faisceau à bord doux (+ un peu de lumière diffuse).
// Compression logarithmique (comme un œil ou une photo), tramage contre le banding, canal alpha.
async function scallop(name, W, H, opt) {
  const { d, alpha, soft, ppu, off, k, col } = opt, rad = Math.PI / 180;
  const E = new Float32Array(W * H); let max = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const X = (x - W / 2) / ppu, h = (y + off) / ppu;
    const rr = Math.sqrt(X * X + d * d + h * h), th = Math.atan2(Math.sqrt(X * X + d * d), h);
    const beam = 1 - smooth((alpha - soft) * rad, (alpha + soft * 0.5) * rad, th);
    const spill = 0.035 * (1 - smooth((alpha - 4) * rad, (alpha + 30) * rad, th));
    const e = (beam + spill) * d / (rr * rr * rr);
    E[y * W + x] = e; if (e > max) max = e;
  }
  // Bords de l'image : la lumière s'éteint avant le cadre, jamais de coupure nette.
  // Écrit SANS perte : crown() le relit ; la passe finale le ré-encode ensuite.
  const raw = await light(name, W, H, (x, y) => {
    const v = Math.log(1 + k * E[y * W + x] / max) / Math.log(1 + k);
    const ex = 1 - smooth(0.62, 1, Math.abs(x - W / 2) / (W / 2)), ey = 1 - smooth(0.6, 1, y / H);
    return v * ex * ey;
  }, col);
  finals.push({ name, raw, W, H, webp: WEBP_SCALLOP });
}

// 2. La couronne du feston (le haut, le plus lumineux), lue depuis scallop.webp écrit.
// Recadrée à 42 % de la hauteur, éteinte en douceur sur son dernier tiers (smoothstep) : aucune coupure visible.
// Alpha ×1,7 : le surcroît de lumière au pic.
async function crown() {
  const { data, info } = await sharp(read('scallop.webp')).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = Math.round(info.height * 0.42), out = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) { const f = 1 - smooth(0.58, 1, y / H); for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; out[i] = data[i]; out[i + 1] = data[i + 1]; out[i + 2] = data[i + 2]; out[i + 3] = Math.round(Math.min(255, data[i + 3] * 1.7) * f); } }
  await sharp(out, { raw: { width: W, height: H, channels: 4 } }).webp({ lossless: true }).toFile(file('crown.webp'));
}

// 3. L'ombre d'un feuillage : le tilleul de la cour, derrière la verrière, porte son ombre dans la salle.
// Feuilles = petites ellipses tournées, groupées en rameaux ; lumière du ciel = source large, donc pénombre forte :
// la couverture est floutée (trois passes de flou de boîte), puis posée dans une enveloppe à bord très doux.
// Encodée sans perte EN MÉMOIRE (comme le fichier intermédiaire du prototype), puis re-teintée
// (teinte-tilleul.cjs : encre bleutée désaturée 44, 52, 68, alpha d'origine conservé), écrite à l'ancien
// encodage (les compositions la relisent), puis ré-encodée par la passe finale.
async function leaves(name, W, H, seed, opt) {
  const r = mulberry32(seed); let cov = new Float32Array(W * H);
  const clusters = Array.from({ length: opt.clusters }, () => [r() * W, r() * H, 50 + r() * 70]);
  for (let i = 0; i < opt.leaves; i++) {
    const c = clusters[Math.floor(r() * clusters.length)], a = r() * Math.PI * 2, d = Math.abs((r() + r() + r() - 1.5) / 1.5) * c[2];
    const cx = c[0] + Math.cos(a) * d, cy = c[1] + Math.sin(a) * d, len = opt.size * (0.7 + r() * 0.7), wid = len * (0.38 + r() * 0.2), th = r() * Math.PI;
    const ct = Math.cos(th), st = Math.sin(th);
    for (let y = Math.max(0, Math.floor(cy - len)); y < Math.min(H, cy + len); y++) for (let x = Math.max(0, Math.floor(cx - len)); x < Math.min(W, cx + len); x++) {
      const u = ((x - cx) * ct + (y - cy) * st) / len, v = (-(x - cx) * st + (y - cy) * ct) / wid;
      if (u * u + v * v < 1) cov[y * W + x] = 1;
    }
  }
  for (let k = 0; k < 3; k++) cov = boxBlur(cov, W, H, opt.blur);
  // Port de light() de gen-tex.cjs, encodé en mémoire au lieu d'un fichier.
  const fn = (x, y) => {
    const dx = (x - W / 2) / (W / 2), dy = (y - H / 2) / (H / 2), e = 1 - smooth(0.45, 1, Math.sqrt(dx * dx + dy * dy));
    return opt.gain * cov[y * W + x] * e;
  };
  const rl = mulberry32(999 + W), buf = Buffer.alloc(W * H * 4), col = opt.col;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4, a = clamp(fn(x, y)) * 255 + (rl() + rl() - 1) * 1.2;
    buf[i] = col[0]; buf[i + 1] = col[1]; buf[i + 2] = col[2]; buf[i + 3] = Math.round(clamp(a, 0, 255));
  }
  const lossless = await sharp(buf, { raw: { width: W, height: H, channels: 4 } }).webp({ lossless: true }).toBuffer();
  // teinte-tilleul.cjs
  const { data, info } = await sharp(lossless).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) { data[i] = 44; data[i + 1] = 52; data[i + 2] = 68; }
  // Ancien encodage : les compositions relisent ce fichier. La passe finale le ré-encode depuis `data`.
  await sharp(data, { raw: info }).webp({ quality: 82, alphaQuality: 90 }).toFile(file(name));
  finals.push({ name, raw: data, W, H, webp: WEBP_LEAVES });
}

// 4. La tache de la verrière de jour, PRÉ-RENDUE : une verrière de 3 × 2 carreaux, projetée en biais sur le mur
// (le soleil entre par la gauche, en hauteur), adoucie par deux flous (pénombre courte + halo large), atténuée
// vers le bas, puis tramée par un grain à graine fixe pour éviter le banding. Blanc chaud, canal alpha.
async function verriere() {
  const W = 1400, H = 1000;
  // Projection : un carreau (u, v) dans [0,1]² de la verrière devient un point du mur (cisaillement + étirement vers le bas).
  const P = (u, v) => [120 + u * 620 + v * 430, 40 + v * 760 + u * 70];
  const panes = [];
  const cols = 3, rows = 2, gu = 0.035, gv = 0.045; // croisillons (fer de la verrière)
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const u0 = i / cols + gu, u1 = (i + 1) / cols - gu, v0 = j / rows + gv, v1 = (j + 1) / rows - gv;
    const pts = [P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1)].map(p => p.map(n => n.toFixed(1)).join(',')).join(' ');
    panes.push(`<polygon points="${pts}"/>`);
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
<defs>
  <filter id="pen" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="16"/></filter>
  <filter id="halo" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="90"/></filter>
  <linearGradient id="fall" x1="0" y1="0" x2="0.35" y2="1">
    <stop offset="0" stop-color="#fff" stop-opacity="1"/><stop offset="0.55" stop-color="#fff" stop-opacity="0.78"/><stop offset="1" stop-color="#fff" stop-opacity="0.3"/>
  </linearGradient>
  <mask id="m"><rect width="${W}" height="${H}" fill="url(#fall)"/></mask>
</defs>
<g mask="url(#m)">
  <g filter="url(#halo)" fill="#fff" opacity="0.55">${panes.join('')}</g>
  <g filter="url(#pen)" fill="#fff" opacity="0.95">${panes.join('')}</g>
</g>
</svg>`;
  const { data, info } = await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  // grain : bruit à graine fixe sur l'alpha (± 3 %), couleur blanc chaud constante
  let s = 215; const rnd = () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296);
  const out = Buffer.alloc(info.width * info.height * 4);
  for (let i = 0; i < info.width * info.height; i++) {
    const a = data[i * 4]; // luminance du rendu blanc = intensité
    const n = (rnd() - 0.5) * 16;
    out[i * 4] = 255; out[i * 4 + 1] = 246; out[i * 4 + 2] = 222;
    out[i * 4 + 3] = Math.max(0, Math.min(255, Math.round(0.66 * a * (data[i * 4 + 3] / 255) + (a > 4 ? n : 0))));
  }
  // Ancien encodage : verriere-tilleul* et soleil-tilleul* relisent ce fichier. La passe finale le ré-encode
  // depuis le tampon redimensionné.
  const raw = await sharp(out, { raw: { width: info.width, height: info.height, channels: 4 } }).resize(1050, 750).raw().toBuffer();
  await sharp(raw, { raw: { width: 1050, height: 750, channels: 4 } }).webp({ quality: 72, alphaQuality: 80 }).toFile(file('verriere.webp'));
  finals.push({ name: 'verriere.webp', raw, W: 1050, H: 750, webp: WEBP_VERRIERE });
}

// Tirages de l'ombre du tilleul dans le carreau (partagés par verriere-tilleul et soleil-tilleul).
const TILLEUL = [
  { suffix: '', w: 900, h: 650, left: 60, top: -40, rot: 0, flop: false },
  { suffix: '-2', w: 980, h: 700, left: 20, top: 40, rot: 180, flop: true },
];
async function leavesFor(vr) {
  let l = sharp(read('leaves.webp')).resize(vr.w, vr.h, { fit: 'fill' });
  if (vr.rot) l = l.rotate(vr.rot); if (vr.flop) l = l.flop();
  return l.ensureAlpha().raw().toBuffer();
}

// 5. La tache de la verrière traversée par l'ombre du tilleul, composée une fois (pas une couche de plus).
// L'ombre retire de la lumière : alpha(sortie) = alpha(verrière) × (1 − 0,85 × alpha(feuilles)). Rien hors du carreau.
async function verriereTilleul() {
  const W = 1050, H = 750;
  const v = await sharp(read('verriere.webp')).ensureAlpha().raw().toBuffer();
  for (const vr of TILLEUL) {
    const lb = await leavesFor(vr);
    const out = Buffer.from(v);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const lx = x - vr.left, ly = y - vr.top; let la = 0;
      if (lx >= 0 && ly >= 0 && lx < vr.w && ly < vr.h) la = lb[(ly * vr.w + lx) * 4 + 3] / 255;
      const i = (y * W + x) * 4; out[i + 3] = Math.round(v[i + 3] * (1 - 0.85 * la));
    }
    await sharp(out, { raw: { width: W, height: H, channels: 4 } }).webp(WEBP_VERRIERE).toFile(file(`verriere-tilleul${vr.suffix}.webp`));
  }
}

// 6. Le « soleil du tilleul » (boucle 12) : le carreau de la verrière (lumière chaude) et, DEDANS seulement,
// l'ombre pommelée du tilleul (bleu-gris). Hors du carreau : rien (alpha 0). Recadrée sur le carreau.
async function soleilTilleul() {
  const W = 1050, H = 750;
  const v = await sharp(read('verriere.webp')).ensureAlpha().raw().toBuffer();
  let vmax = 0; for (let i = 3; i < v.length; i += 4) if (v[i] > vmax) vmax = v[i];
  const warm = [255, 230, 178], cool = [56, 64, 82];
  for (const vr of TILLEUL) {
    const lb = await leavesFor(vr);
    const out = Buffer.alloc(W * H * 4);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const lx = x - vr.left, ly = y - vr.top; let la = 0;
      if (lx >= 0 && ly >= 0 && lx < vr.w && ly < vr.h) la = lb[(ly * vr.w + lx) * 4 + 3] / 255;
      const i = (y * W + x) * 4; const va = Math.min(1, 1.35 * v[i + 3] / vmax);
      const L = va * (1 - 0.92 * la) * 0.9, S = va * la * 0.8, A = Math.min(1, L + S);
      if (A <= 0) continue;
      for (let c = 0; c < 3; c++) out[i + c] = Math.round((L * warm[c] + S * cool[c]) / (L + S));
      out[i + 3] = Math.round(255 * A);
    }
    await sharp(out, { raw: { width: W, height: H, channels: 4 } }).extract({ left: 100, top: 40, width: 760, height: 600 }).resize(532, 420).webp({ quality: 66, alphaQuality: 70 }).toFile(file(`soleil-tilleul${vr.suffix}.webp`));
  }
}

await halo();
await motes();
await wash();
await lamp();
await scallop('scallop.webp', 600, 860, { d: 0.42, alpha: 31, soft: 11, ppu: 300, off: 30, k: 18, col: [255, 238, 206] });
await crown();
await leaves('leaves.webp', 640, 460, 5511, { clusters: 34, leaves: 2300, size: 7.5, blur: 2, gain: 1, col: [46, 34, 22] });
await verriere();
await verriereTilleul();
await soleilTilleul();
// Passe finale : plus aucune composition ne relit les fichiers, on peut les alléger.
for (const { name, raw, W, H, webp } of finals) await sharp(raw, { raw: { width: W, height: H, channels: 4 } }).webp(webp).toFile(file(name));
console.log(`lumières des salles écrites dans ${OUT}`);
