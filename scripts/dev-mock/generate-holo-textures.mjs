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

// UR — foil fin : fines lignes diagonales, espacement irrégulier, faible
// opacité (rendu par-dessus le sweep existant, teinté par le type via
// mix-blend-mode côté CSS, pas ici).
function foilSvg(size = 128) {
  let lines = '';
  for (let i = -size; i < size * 2; i += 5) {
    const opacity = (0.15 + Math.random() * 0.25).toFixed(2);
    lines += `<line x1="${i}" y1="0" x2="${i - size}" y2="${size}" stroke="white" stroke-width="0.6" opacity="${opacity}"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">${lines}</svg>`;
}

// LR — champ d'éclats façon cosmos : points de tailles/opacités variées,
// quelques éclats plus marqués pour la texture la plus riche des 2 paliers.
function cosmosSvg(size = 256, count = 90) {
  let dots = '';
  for (let i = 0; i < count; i++) {
    const cx = (Math.random() * size).toFixed(1);
    const cy = (Math.random() * size).toFixed(1);
    const r = (Math.random() * 1.4 + 0.3).toFixed(2);
    const o = (Math.random() * 0.55 + 0.2).toFixed(2);
    dots += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="white" opacity="${o}"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">${dots}</svg>`;
}

await sharp(Buffer.from(foilSvg(128))).webp({ quality: 85 }).toFile(path.join(OUT_DIR, 'ur-foil.webp'));
await sharp(Buffer.from(cosmosSvg(256, 90))).webp({ quality: 90 }).toFile(path.join(OUT_DIR, 'lr-cosmos.webp'));

console.log(`Textures holo générées dans ${OUT_DIR}`);
