// scripts/dev-mock/generate-holo-textures.mjs
// Génère les 2 textures raster dédiées UR/LR (public/textures/holo/) — jamais
// sourcées en externe (risque de licence), procédurales via sharp à partir
// d'un SVG (dots/lignes), même logique que le bruit feTurbulence déjà utilisé
// pour SR. Exécution manuelle uniquement :
//
//   node scripts/dev-mock/generate-holo-textures.mjs
//
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

const OUT_DIR = path.join(process.cwd(), 'public', 'textures', 'holo');
mkdirSync(OUT_DIR, { recursive: true });

// Toutes les textures sont BLANC sur TRANSPARENT : utilisables à la fois comme
// image de fond (paillettes lumineuses) ET comme `mask-image` (le canal alpha
// découpe le foil arc-en-ciel — la couleur n'apparaît qu'à travers les formes,
// jamais en aplat plein : c'est ce masquage qui distingue un vrai reflet
// holographique façon pokemon-cards-css d'un simple lavis coloré).

// Éclat 4 branches (étoile scintillante) centré en (cx,cy), rayon s.
function starPath(cx, cy, s, o) {
  const k = (s * 0.26).toFixed(2);
  return `<path d="M${cx} ${cy - s}L${+cx + +k} ${+cy - +k}L${+cx + +s} ${cy}L${+cx + +k} ${+cy + +k}L${cx} ${+cy + +s}L${+cx - +k} ${+cy + +k}L${+cx - +s} ${cy}L${+cx - +k} ${+cy - +k}Z" fill="white" opacity="${o}"/>`;
}

// UR — "Cosmos/Galaxy Holo" : champ de paillettes/étoiles (glitter). Éclats
// 4 branches + points, PLUS GROS (feedback : invisibles au balayage sinon) et
// moins nombreux pour rester lisible. Masque le foil → paillettes colorées.
function glitterSvg(size = 200, count = 80) {
  let shapes = '';
  for (let i = 0; i < count; i++) {
    const cx = (Math.random() * size).toFixed(1);
    const cy = (Math.random() * size).toFixed(1);
    const o = (0.45 + Math.random() * 0.5).toFixed(2);
    if (Math.random() < 0.45) {
      shapes += starPath(cx, cy, (Math.random() * 5 + 3).toFixed(2), o);
    } else {
      const r = (Math.random() * 2 + 0.8).toFixed(2);
      shapes += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="white" opacity="${o}"/>`;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">${shapes}</svg>`;
}

// LR — étoiles jaunes clairsemées sur l'illustration (façon Shiny Vault
// Minccino). Peu nombreuses, grosses, blanches (teintées or côté CSS).
function starsSvg(size = 300, count = 18) {
  let shapes = '';
  for (let i = 0; i < count; i++) {
    const cx = (Math.random() * size).toFixed(1);
    const cy = (Math.random() * size).toFixed(1);
    // Un peu plus petites qu'avant (feedback) : 5-11 au lieu de 7-17.
    const s = (Math.random() * 6 + 5).toFixed(2);
    const o = (0.6 + Math.random() * 0.4).toFixed(2);
    shapes += starPath(cx, cy, s, o);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">${shapes}</svg>`;
}

// LR — "Shiny Vault" : empreinte digitale / whorl. Ellipses concentriques
// légèrement décentrées, façon lignes de crête d'empreinte. Masque le foil →
// des reflets arc-en-ciel suivent les courbes de l'empreinte sur toute la carte.
function fingerprintSvg(size = 400) {
  const cx = size * 0.5;
  const cy = size * 0.5;
  let rings = '';
  // Moins de centres + espacement plus large (feedback : "un poil trop dense").
  const centers = [
    [cx, cy, 1],
    [size * 0.14, size * 0.2, 0.7],
    [size * 0.85, size * 0.8, 0.75],
  ];
  for (const [ox, oy, scale] of centers) {
    for (let r = 6; r < size * 0.55 * scale; r += 12) {
      const rx = (r * (0.9 + Math.random() * 0.25)).toFixed(1);
      const ry = (r * (0.8 + Math.random() * 0.2)).toFixed(1);
      const rot = (Math.random() * 60 - 30).toFixed(1);
      const o = (0.45 - (r / (size * 0.55)) * 0.28).toFixed(2);
      rings += `<ellipse cx="${ox}" cy="${oy}" rx="${rx}" ry="${ry}" fill="none" stroke="white" stroke-width="1" opacity="${o}" transform="rotate(${rot} ${ox} ${oy})"/>`;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">${rings}</svg>`;
}

await sharp(Buffer.from(glitterSvg(200, 80))).webp({ quality: 90 }).toFile(path.join(OUT_DIR, 'glitter.webp'));
await sharp(Buffer.from(fingerprintSvg(400))).webp({ quality: 90 }).toFile(path.join(OUT_DIR, 'fingerprint.webp'));
await sharp(Buffer.from(starsSvg(300, 16))).webp({ quality: 90 }).toFile(path.join(OUT_DIR, 'stars.webp'));

console.log(`Textures holo générées dans ${OUT_DIR}`);
