// scripts/generate-icons.mjs
// Génère les variantes couleur du logo + toutes les icônes PWA/favicon à partir de
// public/brand/atrium_logo.svg (source de vérité). Exécution manuelle uniquement
// (pas un step de build CI) : `node scripts/generate-icons.mjs`.
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import sharp from 'sharp';

const SOURCE_SVG = 'public/brand/atrium_logo.svg';

// Conversion sRGB exacte des tokens oklch() JOUR de app/globals.css — recalculer ces
// hex si les tokens changent :
//   primary = --color-primary  oklch(0.4 0.15 350)   -> #7d1453 (pourpre impériale)
//   ink     = --color-ink      oklch(0.25 0.02 55)   -> #291f18 (encre chaude)
//   void    = --color-void     oklch(0.925 0.02 78)  -> #eee5d8 (pierre)
const COLORS = {
  primary: '#7d1453',
  ink: '#291f18',
  white: '#ffffff',
};

// Fond plein de toutes les icônes raster = pierre jour (--color-void), soit les
// composantes sRGB 8 bits de #eee5d8.
const VOID_BG = { r: 238, g: 229, b: 216, alpha: 1 };

function recolor(svg, hex) {
  return svg
    .replace(/fill="#[0-9a-fA-F]{6}"/g, `fill="${hex}"`)
    .replace(/stroke="#[0-9a-fA-F]{6}"/g, `stroke="${hex}"`)
    .replace(/\sstyle="[^"]*"/g, '');
}

async function main() {
  mkdirSync('public/brand', { recursive: true });
  mkdirSync('public/icons', { recursive: true });

  const sourceSvg = readFileSync(SOURCE_SVG, 'utf8');

  // 1. Variantes couleur (SVG source, réutilisables)
  for (const [name, hex] of Object.entries(COLORS)) {
    writeFileSync(`public/brand/atrium_logo-${name}.svg`, recolor(sourceSvg, hex));
  }

  // 2. Extraction du path + viewBox pour le composant React Logo.tsx
  const pathMatch = sourceSvg.match(/\sd="([^"]+)"/);
  if (!pathMatch) {
    throw new Error(`Aucun attribut d= trouvé dans ${SOURCE_SVG}`);
  }
  const viewBoxMatch = sourceSvg.match(/\sviewBox="([^"]+)"/);
  if (!viewBoxMatch) {
    throw new Error(`Aucun attribut viewBox= trouvé dans ${SOURCE_SVG}`);
  }
  writeFileSync(
    'components/ui/logo-path.ts',
    `// Généré depuis ${SOURCE_SVG} par scripts/generate-icons.mjs — ne pas éditer à la main.\nexport const LOGO_PATH = ${JSON.stringify(pathMatch[1])};\nexport const LOGO_VIEW_BOX = ${JSON.stringify(viewBoxMatch[1])};\n`
  );

  // 3. Rasterisation des icônes (depuis la variante primary)
  const primaryBuffer = Buffer.from(readFileSync('public/brand/atrium_logo-primary.svg', 'utf8'));

  // Favicon : fond plein pierre aussi — un pourpre sombre sur un onglet de navigateur
  // sombre serait illisible si le fond restait transparent.
  await sharp(primaryBuffer)
    .resize(48, 48, { fit: 'contain', background: VOID_BG })
    .flatten({ background: VOID_BG })
    .png()
    .toFile('app/icon.png');

  await sharp(primaryBuffer)
    .resize(180, 180, { fit: 'contain', background: VOID_BG })
    .flatten({ background: VOID_BG })
    .png()
    .toFile('app/apple-icon.png');

  // Fond plein obligatoire (pas de transparence) : Android remplit les zones
  // transparentes d'une icône "any" en noir au splash screen du WebAPK installé,
  // même quand une icône maskable séparée existe (bug/comportement connu, voir
  // GoogleChromeLabs/bubblewrap#112) — reproduit sur Android+Chrome, hors dark mode.
  await sharp(primaryBuffer)
    .resize(192, 192, { fit: 'contain', background: VOID_BG })
    .flatten({ background: VOID_BG })
    .png()
    .toFile('public/icons/icon-192.png');

  await sharp(primaryBuffer)
    .resize(512, 512, { fit: 'contain', background: VOID_BG })
    .flatten({ background: VOID_BG })
    .png()
    .toFile('public/icons/icon-512.png');

  // Maskable : logo dans une zone de sécurité de 80% (410px), fond plein sur 512.
  // `background` sur resize/extend ne remplit que les marges de letterbox ajoutées par
  // l'opération, jamais la transparence propre au SVG source (tout l'espace autour du
  // tracé) — sans `.flatten()`, ~49% du canvas restait transparent malgré le fond
  // "plein" apparent, rendu noir par Android au splash/install (issue #135, suite).
  await sharp(primaryBuffer)
    .resize(410, 410, { fit: 'contain', background: VOID_BG })
    .extend({ top: 51, bottom: 51, left: 51, right: 51, background: VOID_BG })
    .flatten({ background: VOID_BG })
    .png()
    .toFile('public/icons/icon-maskable-512.png');

  if (existsSync('app/favicon.ico')) {
    rmSync('app/favicon.ico');
  }

  console.log('Icônes générées.');
}

main();
