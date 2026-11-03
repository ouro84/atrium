#!/usr/bin/env node
// scripts/gen-decors.mjs
//
// Génère les décors de type manquants (issues #188 puis #243) dans
// public/decors/{type}-{n}.webp. Les décors -1 viennent de l'artefact d'audit
// (#152) ; -2 à -5 sont des variations de la scène unique du type (SCENES,
// #188) ; à partir de -6, chaque décor a SA scène (EXTRA_SCENES, #243 : les
// variations d'une seule scène se ressemblaient trop). Les fichiers servis par
// type sont listés dans lib/card-decor.ts (DECOR_FILES) : un numéro absent de
// cette liste n'est jamais affiché. Ne jamais réutiliser un numéro pour une
// autre image (cache statique d'un jour sur /decors/*, #154). À lancer À LA
// MAIN, avec contrôle visuel avant de commiter — jamais en CI.
//
// Usage :
//   node --env-file=.env.local scripts/gen-decors.mjs [--type fire] [--only 3] [--force] [--dry-run]
//
//   --type <t>  un seul type (metal|earth|plant|fire|water|lightning)
//   --only <n>  un seul numéro (2 et plus, voir indexesFor)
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
// Décors -2 à -5 (variations de la scène unique, #188) encore servis après le tri de #243 (2 décors d'origine
// gardés par type, -1 compris : choix du propriétaire, 2026-11-03). Les autres sont retirés de public/decors/ :
// ne pas les régénérer.
const BASE_INDEXES = {
  lightning: [2, 5],
  plant: [5],
  fire: [2],
  water: [4],
  earth: [5],
  metal: [4],
};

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

// #243 : une scène propre par décor (numéros 6 et plus), même palette que le type : des lieux variés, tous liés à
// l'élément (Plante : serre, prairie, jungle, jardin à la française…). Foudre (catégorie Tech) : des lieux techniques
// pris dans l'orage.
const EXTRA_SCENES = {
  lightning: {
    6: {
      scene: 'an old brick laboratory hall with giant tesla coils, tall arched windows showing a thunderstorm outside',
      element: 'bright electric arcs leaping between the coils high in the frame',
      moment: 'stormy night lit by flashes', angle: 'eye-level symmetrical view',
    },
    7: {
      scene: 'a concrete hydroelectric dam in a mountain gorge under a thunderstorm',
      element: 'lightning over the reservoir and water rushing from the spillways',
      moment: 'dark stormy dusk', angle: 'wide view from the valley floor',
    },
    8: {
      scene: 'a domed hilltop observatory with a tall lightning rod under a stormy sky',
      element: 'swirling clouds lit from within and faint sparks on the rod',
      moment: 'night with electric flashes', angle: 'slightly elevated view',
    },
    9: {
      scene: 'the vast turbine hall of an old power station with large humming generators along the walls',
      element: 'a blue electric glow and the storm visible through high windows, the ceiling vault reaching the very top edge and the floor reaching the very bottom edge',
      moment: 'interior lit by blue electric light and flashes from outside', angle: 'deep perspective view',
    },
    10: {
      scene: 'a rooftop view over a sleeping city under a thunderstorm',
      element: 'forked lightning above distant towers and antennas',
      moment: 'night with glowing windows', angle: 'wide view from a rooftop edge',
    },
    11: {
      scene: 'an electrical substation with porcelain insulators and power lines on a flat plain under a storm',
      element: 'small sparks running along the wires',
      moment: 'stormy afternoon with a yellow glow on the horizon', angle: 'eye-level view',
    },
    12: {
      scene: 'a cluttered inventor workshop full of copper wires, dynamos and glowing vacuum tubes',
      element: 'rain on a large window with lightning outside',
      moment: 'night lit by warm tubes and cold flashes', angle: 'slightly elevated view',
    },
    13: {
      scene: 'a lighthouse with a giant lightning rod on a sea cliff during a thunderstorm',
      element: 'lightning over a dark sea and crashing waves far below',
      moment: 'stormy twilight', angle: 'wide low-angle view',
    },
  },
  plant: {
    6: {
      scene: 'a glass orangery greenhouse full of potted citrus trees and climbing plants',
      element: 'sunlight falling through the glass panes',
      moment: 'bright morning light', angle: 'deep perspective view',
    },
    7: {
      scene: 'a tall bamboo grove with a narrow stone path',
      element: 'light filtering through swaying bamboo leaves',
      moment: 'soft afternoon light', angle: 'eye-level symmetrical view',
    },
    8: {
      scene: 'a terraced vegetable garden on a sunny hillside with wooden trellises',
      element: 'rows of leafy plants and a small watering can far away',
      moment: 'golden evening light', angle: 'slightly elevated view',
    },
    9: {
      scene: 'a wildflower meadow on rolling hills',
      element: 'tall grasses and poppies swaying in the wind',
      moment: 'soft spring morning light', angle: 'wide low-angle view',
    },
    10: {
      scene: 'a dense tropical jungle with giant leaves and hanging lianas',
      element: 'vines draped across the frame and a hidden clearing',
      moment: 'humid green light', angle: 'eye-level view',
    },
    11: {
      scene: 'a vineyard on rolling hills with rows of grapevines',
      element: 'bunches of grapes on the nearest vines and a lone tree on a distant hill',
      moment: 'late summer golden light', angle: 'eye-level view along the rows',
    },
  },
  fire: {
    6: {
      scene: 'a blacksmith workshop with a glowing hearth, bellows and hanging tools',
      element: 'sparks floating above the hearth in the background',
      moment: 'warm firelight', angle: 'eye-level view',
    },
    7: {
      scene: 'a geothermal valley of hot springs and steaming fumaroles on orange mineral terraces',
      element: 'plumes of steam and glowing vents in the distance',
      moment: 'sunset with a red sky', angle: 'wide low-angle view',
    },
    8: {
      scene: 'ancient stone ruins lit by braziers',
      element: 'floating embers and broken columns on both sides',
      moment: 'night with warm glow', angle: 'deep perspective view',
    },
    9: {
      scene: 'red desert dunes under a burning sun',
      element: 'heat haze shimmering above the sand',
      moment: 'blazing late afternoon', angle: 'wide low-angle view',
    },
    10: {
      scene: 'a mountain campsite at night with a crackling campfire on one side',
      element: 'sparks rising into a starry sky and pine trees around the clearing',
      moment: 'night with warm firelight', angle: 'eye-level view',
    },
    11: {
      scene: 'a stone courtyard during a festival of torches and lanterns',
      element: 'rows of flickering torches along the walls',
      moment: 'night with warm glow', angle: 'slightly elevated view',
    },
  },
  water: {
    6: {
      scene: 'an underwater kelp forest',
      element: 'sunbeams from the surface and small bubbles rising',
      moment: 'clear daylight from above', angle: 'eye-level view',
    },
    7: {
      scene: 'a mountain waterfall pouring into a clear pool among mossy rocks',
      element: 'mist and a faint rainbow near the falls',
      moment: 'bright morning light', angle: 'wide low-angle view',
    },
    8: {
      scene: 'a misty lake with a wooden pier and reeds',
      element: 'calm water reflecting distant hills',
      moment: 'dawn with soft pale light', angle: 'deep perspective view',
    },
    9: {
      scene: 'a tropical lagoon seen from a palm-fringed beach, turquoise shallows over golden sand',
      element: 'wet sand with soft reflections filling the lower half, a distant reef',
      moment: 'bright midday light', angle: 'wide view',
    },
    10: {
      scene: 'a canal city street with stone bridges in the rain',
      element: 'puddles and reflections on the water',
      moment: 'rainy evening with lamplight', angle: 'eye-level view',
    },
    11: {
      scene: 'a glacier bay with blue ice cliffs and floating ice',
      element: 'icy water and drifting floes',
      moment: 'cold clear morning', angle: 'wide low-angle view',
    },
  },
  earth: {
    6: {
      scene: 'a crystal cave with amber crystals growing from the walls and a sandy floor',
      element: 'warm light glinting on the crystals',
      moment: 'dim warm glow', angle: 'deep perspective view',
    },
    7: {
      scene: 'a stone quarry with wooden scaffolding and large cut blocks',
      element: 'dust in the air and stepped rock walls',
      moment: 'midday sun', angle: 'slightly elevated view',
    },
    8: {
      scene: 'eroded badlands with tall hoodoo rock spires and red earth',
      element: 'long shadows across the cracked ground',
      moment: 'late golden light', angle: 'wide low-angle view',
    },
    9: {
      scene: 'a high mountain pass with rocky slopes and a stone cairn',
      element: 'scree fields and distant snowy peaks',
      moment: 'crisp morning light', angle: 'eye-level view',
    },
    10: {
      scene: 'an adobe village with earthen walls, flat roofs and stairways in a desert valley',
      element: 'clay pots by the doorways and warm dust in the air',
      moment: 'warm afternoon light', angle: 'eye-level view along a lane',
    },
    11: {
      scene: 'a potter workshop with clay kilns and shelves of pots',
      element: 'a pottery wheel and sacks of clay far in the background',
      moment: 'warm window light', angle: 'eye-level view',
    },
  },
  metal: {
    6: {
      scene: 'the machinery room inside a clock tower with brass gears and pendulums',
      element: 'shafts of light through a round window high in the frame',
      moment: 'soft daylight', angle: 'eye-level symmetrical view',
    },
    7: {
      scene: 'an iron railway station hall with a glass roof and empty platforms',
      element: 'riveted arches and light haze',
      moment: 'early morning light', angle: 'deep perspective view',
    },
    8: {
      scene: 'an armory hall with polished steel armor stands and shields along the walls',
      element: 'reflections on a stone floor',
      moment: 'dim lamplight', angle: 'eye-level view',
    },
    9: {
      scene: 'an old shipyard with an iron ship hull under construction',
      element: 'cranes, chains and steel plates',
      moment: 'hazy morning light', angle: 'wide low-angle view',
    },
    10: {
      scene: 'an observatory with a giant brass telescope under a domed roof',
      element: 'polished metal rails and dials',
      moment: 'night with soft starlight', angle: 'deep perspective view',
    },
    11: {
      scene: 'an airship hangar with riveted metal frames and hanging cables',
      element: 'a vast empty floor under the iron vault',
      moment: 'soft daylight through skylights', angle: 'eye-level symmetrical view',
    },
  },
};

const TYPES = Object.keys(SCENES);

/** Numéros générés par ce script pour un type : variations d'origine gardées, puis scènes propres. */
function indexesFor(type) {
  return [...(BASE_INDEXES[type] ?? []), ...Object.keys(EXTRA_SCENES[type] ?? {}).map(Number)];
}

function buildPrompt(type, n) {
  const { palette } = SCENES[type];
  const extra = EXTRA_SCENES[type]?.[n];
  const { scene, element, moment, angle } = extra ?? {
    scene: SCENES[type].scene,
    element: SCENES[type].elements[n - 2],
    ...VARIATIONS[n],
  };
  return [
    // Jamais « trading card » ni « card » dans ce prompt : au premier lot (2026-10-16),
    // le modèle a dessiné un cadre de carte (bordure arrondie crème ou noire, bandes vides,
    // pictogramme) sur 20 décors sur 24. Le décor est une scène plein cadre, bord à bord.
    'soft painterly landscape illustration, full-bleed scene filling the entire image edge to edge',
    'portrait orientation',
    scene,
    moment,
    angle,
    element,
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
  const allowed = [...new Set((args.type ? [args.type] : TYPES).flatMap(indexesFor))];
  if (args.only !== null && !allowed.includes(args.only)) {
    throw new Error(`--only doit valoir : ${allowed.join(', ')}`);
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
    for (const n of args.only ? [args.only] : indexesFor(type)) {
      if (!indexesFor(type).includes(n)) continue;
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
