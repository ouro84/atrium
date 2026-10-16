#!/usr/bin/env node
// scripts/gen-decors.mjs
//
// Génère les décors de type manquants (issue #188) : 6 types × 5 décors,
// public/decors/{type}-{1..5}.webp. Les décors -1 viennent de l'artefact
// d'audit (#152) ; ce script produit -2 à -5 (24 appels Cloudflare). À lancer
// À LA MAIN, avec contrôle visuel avant de commiter — jamais en CI.
//
// Usage :
//   node --env-file=.env.local scripts/gen-decors.mjs [--type fire] [--only 3] [--force] [--dry-run]
//
//   --type <t>  un seul type (metal|earth|plant|fire|water|lightning)
//   --only <n>  un seul indice (2 à 5)
//   --force     régénère même si le fichier existe
//   --dry-run   affiche les prompts et les fichiers cibles, AUCUN appel réseau
//
// Variables : CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN (inutiles en --dry-run).
// Même requête multipart que callCloudflareKlein (lib/image-gen.ts) : ne jamais
// fixer Content-Type à la main, fetch génère le boundary.

import sharp from 'sharp';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(__dirname, '..', 'public', 'decors');

const MODEL = '@cf/black-forest-labs/flux-2-klein-4b';
const WIDTH = 720;
const HEIGHT = 1008;
const CALL_TIMEOUT_MS = 90_000;
const INDEXES = [2, 3, 4, 5];

// Une scène par type, quatre jeux d'éléments (un par indice 2 à 5).
const SCENES = {
  plant: {
    scene: 'a lush forest clearing with undergrowth, ferns and moss',
    palette: 'deep greens, warm olive and soft golden light',
    elements: [
      'tall mossy tree trunks on both sides',
      'giant ferns and glowing mushrooms low in the frame',
      'a winding root-covered path fading into the trees',
      'hanging vines and scattered fallen leaves',
    ],
  },
  fire: {
    scene: 'a volcanic forge cavern with rivers of lava and dark basalt',
    palette: 'deep reds, burning orange and charcoal',
    elements: [
      'glowing lava streams along the ground',
      'an ancient stone anvil and chains far in the background',
      'basalt columns and drifting embers',
      'a distant furnace mouth casting orange light',
    ],
  },
  water: {
    scene: 'a sea cave grotto with tide pools and glowing water',
    palette: 'deep blues, teal and pale turquoise',
    elements: [
      'shallow tide pools reflecting soft light',
      'stalactites above and a still lagoon below',
      'coral formations and drifting bubbles',
      'an opening to the open sea in the distance',
    ],
  },
  earth: {
    scene: 'a rocky desert canyon with layered sandstone walls',
    palette: 'ochre, terracotta and warm sand',
    elements: [
      'tall layered cliffs on both sides',
      'scattered boulders and a dry riverbed',
      'a natural stone arch far in the background',
      'rock spires and drifting dust',
    ],
  },
  metal: {
    scene: 'a bronze foundry hall with casting moulds and brass machinery',
    palette: 'bronze, steel grey and muted copper',
    elements: [
      'huge gears and pipes along the walls',
      'rows of casting moulds under a high arched ceiling',
      'a polished metal floor reflecting dim lamps',
      'riveted girders and slow rising steam',
    ],
  },
  lightning: {
    scene: 'a windswept plateau under a stormy sky',
    palette: 'slate purple, electric yellow and pale blue',
    elements: [
      'dark thunderclouds with distant lightning',
      'jagged rock outcrops and a glowing horizon',
      'a flat rocky ground with faint static sparks',
      'towering storm clouds breaking into sunbeams',
    ],
  },
};

// Une variation de moment et d'angle par indice.
const VARIATIONS = {
  2: { moment: 'early morning light', angle: 'wide low-angle view' },
  3: { moment: 'golden afternoon light', angle: 'slightly elevated view' },
  4: { moment: 'dusk with a soft glow', angle: 'eye-level symmetrical view' },
  5: { moment: 'night with gentle ambient light', angle: 'deep perspective view' },
};

const TYPES = Object.keys(SCENES);

function buildPrompt(type, n) {
  const { scene, palette, elements } = SCENES[type];
  const { moment, angle } = VARIATIONS[n];
  return [
    // Jamais « trading card » ni « card » dans ce prompt : au premier lot (2026-10-16),
    // le modèle a dessiné un cadre de carte (bordure arrondie crème ou noire, bandes vides,
    // pictogramme) sur 20 décors sur 24. Le décor est une scène plein cadre, bord à bord.
    'soft painterly landscape illustration, full-bleed scene filling the entire image edge to edge',
    'portrait orientation',
    scene,
    moment,
    angle,
    elements[n - 2],
    `palette of ${palette}`,
    'gentle depth, open uncluttered center, empty ground in the lower half',
    'no creature, no character, no person, no animal, no text, no logo, no symbol',
    'no border, no frame, no margin, no rounded corners, no vignette, no letterbox bars',
  ].join(', ');
}

function parseArgs(argv) {
  const args = { type: null, only: null, force: false, dryRun: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--force') args.force = true;
    else if (a === '--dry-run') args.dryRun = true;
    else if (a === '--type') args.type = argv[++i];
    else if (a === '--only') args.only = Number(argv[++i]);
    else throw new Error(`Option inconnue : ${a}`);
  }
  if (args.type && !TYPES.includes(args.type)) {
    throw new Error(`--type doit valoir : ${TYPES.join(', ')}`);
  }
  if (args.only !== null && !INDEXES.includes(args.only)) {
    throw new Error(`--only doit valoir : ${INDEXES.join(', ')}`);
  }
  return args;
}

async function generate(prompt, accountId, token) {
  const form = new FormData();
  form.append('prompt', prompt.slice(0, 2048));
  form.append('width', String(WIDTH));
  form.append('height', String(HEIGHT));
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${MODEL}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
    signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.success || !body.result?.image) {
    const detail = body?.errors?.map(e => `${e.code}:${e.message}`).join('; ') ?? 'réponse illisible';
    throw new Error(`HTTP ${res.status} ${detail}`);
  }
  return Buffer.from(body.result.image, 'base64');
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  const token = process.env.CLOUDFLARE_API_TOKEN;
  if (!args.dryRun && (!accountId || !token)) {
    console.error('CLOUDFLARE_ACCOUNT_ID / CLOUDFLARE_API_TOKEN manquants (node --env-file=.env.local scripts/gen-decors.mjs)');
    process.exit(1);
  }

  const targets = [];
  for (const type of args.type ? [args.type] : TYPES) {
    for (const n of args.only ? [args.only] : INDEXES) {
      const file = join(OUT_DIR, `${type}-${n}.webp`);
      if (existsSync(file) && !args.force) continue;
      targets.push({ type, n, file });
    }
  }

  console.log(`${targets.length} décor(s) à générer${args.dryRun ? ' (dry-run : aucun appel réseau)' : ''}`);
  if (!args.dryRun) mkdirSync(OUT_DIR, { recursive: true });

  let failures = 0;
  for (const { type, n, file } of targets) {
    const prompt = buildPrompt(type, n);
    const label = `${type}-${n}.webp`;
    if (args.dryRun) {
      console.log(`- ${label}\n    ${prompt}`);
      continue;
    }
    try {
      const raw = await generate(prompt, accountId, token);
      const webp = await sharp(raw).resize(WIDTH, HEIGHT, { fit: 'cover' }).webp({ quality: 82 }).toBuffer();
      writeFileSync(file, webp);
      console.log(`ok ${label} (${Math.round(webp.length / 1024)} Ko)`);
    } catch (err) {
      failures++;
      console.error(`ÉCHEC ${label} : ${err.message}`);
    }
  }
  if (failures > 0) {
    console.error(`${failures} échec(s) : relancer le script, il ne régénère que les fichiers manquants.`);
    process.exit(1);
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
