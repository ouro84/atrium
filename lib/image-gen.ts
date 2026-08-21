// lib/image-gen.ts
// Cascade de providers gratuits d'images (issue #25). Même philosophie que
// lib/gemini.ts (bascule immédiate sur quota/404/503, 1 retry/2s sur erreur
// transitoire, sinon bascule) mais appliquée à 3 fournisseurs hétérogènes
// (JSON+base64 / binaire brut / GET simple) au lieu de N modèles homogènes
// d'un même SDK — chaque provider connaît son propre format d'erreur et
// décide lui-même s'il faut basculer immédiatement.

import sharp from 'sharp';
import type { CreatureFamily, CreatureRegister } from '@/lib/creature-design';

export type ImageGenResult =
  | { ok: true; buffer: Buffer; contentType: string }
  | { ok: false; error: string };

type ProviderOutcome =
  | { ok: true; buffer: Buffer; contentType: string }
  | { ok: false; switchNow: boolean; message: string };

// Le stade vit ici (module pur) et non dans lib/image-storage.ts, qui dépend
// de Supabase — lib/image-gen.ts ne doit importer que du pur.
export type ImageStage = 'base' | 'nv1' | 'nv2';

export type StyleContext = {
  stage: ImageStage;
  register: CreatureRegister;
  family: CreatureFamily;
};

// RG-13 et RG-15 : la charte de rendu est appliquée en code, jamais déléguée
// au LLM. Elle est universelle — la spec (§ 3) mesure 5 couleurs dominantes et
// un remplissage de silhouette autour de 0,50 dans les 6 types et les 4
// familles du corpus Pokémon, sans exception.
//
// ORDRE DES CLAUSES = importance décroissante, volontairement. FLUX.1-schnell
// (provider Hugging Face) plafonne T5 à 256 tokens par défaut et tronque la
// FIN du prompt sans erreur ni avertissement ; Cloudflare applique
// prompt.slice(0, 2048), qui mange également la fin. Ce qui tombe doit donc
// être le moins critique : silhouette et palette avant rendu et fond.
//
// Les deux dernières clauses sont les filets anti-têtes-coupées documentés
// dans app/api/generate/CLAUDE.md — ne pas les retirer.
const STYLE_BASE = [
  'single creature, full body, three-quarter view, standing, facing the viewer',
  'bold readable silhouette filling the frame, no thin fragile appendages',
  'limited palette of two dominant colors plus one saturated accent',
  'one signature feature the creature carries',
  'thick uniform dark outline, flat cel shading with two shadow tones',
  'plain flat background contrasting with the creature, no scenery',
  'trading card creature art',
  'generous headroom above the head',
  'subject never touching the frame edges',
].join(', ');

// RG-18 : trois courbes distinctes, pas une progression unique du mignon vers
// l'imposant. Le corpus compte des lignes qui ne sont mignonnes à aucun stade
// (Racaillou, Onix, Voltorbe, Cacturne) et des lignes sans visage du tout
// (Stari, Terhal, Registeel) — cf. spec § 4.7.
const REGISTER_CLAUSES: Record<CreatureRegister, Record<ImageStage, string>> = {
  mignon: {
    base: 'oversized head larger than the torso, huge wide-set eyes placed low, glossy black eyes with a single highlight, open smiling mouth without teeth, short thick limbs, rounded compact body',
    nv1: 'head slightly smaller than the torso, narrower eyes with a visible iris, small fangs, longer limbs, alert posture',
    nv2: 'head much smaller than the body, powerful build, confident stance, still friendly expression',
  },
  brut: {
    base: 'coarse lumpy body, small narrowed eyes under a heavy brow, crooked frowning mouth, grimy uneven texture, squat build',
    nv1: 'bulkier and rougher, chipped scarred surfaces, bared teeth',
    nv2: 'massive and menacing, open jaw with bared fangs, spikes and jagged edges',
  },
  noble: {
    base: 'no facial expression, a single large central eye or glowing core instead of a face, faceted geometric body, strict bilateral symmetry, compact mass',
    nv1: 'more facets and segments, additional identical units, sharper geometry',
    nv2: 'monumental layered armored geometry, radiant core',
  },
};

// Les 4 mécanismes d'escalade du corpus (spec § 4.5) suivent la FAMILLE, pas le
// registre : les objets escaladent par multiplication de modules identiques
// (Magnéti vers Magnéton), pas par masse musculaire. Le 4e mécanisme observé,
// le lissage (Porygon vers Porygon2), n'est pas retenu — contre-exemple isolé.
//
// Clause animale reformulée après la planche de validation de l'issue #142 :
// « a new large appendage breaking the outline » (sans ancrage anatomique) a
// produit une main/bras humanoïde sur un archétype oiseau (FLUX interprétant
// « appendage » comme un membre générique). Ancrer sur des traits anatomiques
// EXISTANTS (ailes/queue/cornes/griffes) qui grandissent, plutôt qu'un membre
// nouveau non spécifié, réduit ce risque — sans changer l'intention du
// mécanisme (spec § 4.5.1 : « appendice qui casse la silhouette »).
const ESCALATION_CLAUSES: Record<CreatureFamily, string> = {
  'animal-reel': 'its wings, tail, horns or claws grow larger and more pronounced, breaking the outline',
  'animal-fantastique': 'its wings, tail, horns or claws grow larger and more pronounced, breaking the outline',
  'objet-mecanique': 'additional identical modules fused to the body',
  'mineral-elemental': 'hardened geometry, layered plates and spikes',
};

// Plafond vérifié par test sur les 36 combinaisons. 900 caractères laissent la
// place à creature_identity (~200) et au prompt de stade (~200) sous le plafond
// dur de 500 tokens (~2000 caractères) fixé par la spec § 6.6.
export const STYLE_SUFFIX_MAX_CHARS = 900;

export function buildStyleSuffix(ctx: StyleContext): string {
  const parts = [STYLE_BASE, REGISTER_CLAUSES[ctx.register][ctx.stage]];
  if (ctx.stage !== 'base') parts.push(ESCALATION_CLAUSES[ctx.family]);
  return `, ${parts.join(', ')}`;
}

// Ratio exact de .artZone (CardBase.module.css) : carte en aspect-ratio 5/7,
// artZone = flex 0 0 50% de la hauteur → 5 / (7 × 0.5) = 10/7 ≈ 1.4286
// (paysage). Demander ce ratio en sortie évite le bug des bandes verticales :
// avec l'ancien portrait 768×1024 (3:4) demandé à HF/Pollinations, object-fit:
// cover sur artZone (paysage) ne recadrait JAMAIS horizontalement (désaccord
// d'orientation) — toute marge de fond laissée par le modèle sur les côtés
// de son sujet centré restait donc visible telle quelle.
// Cloudflare utilisait `flux-1-schnell` (aucun paramètre width/height, carré
// natif forcé, ~25% de hauteur retirée par normalizeToCardArt — cause
// principale des têtes coupées, cf. docs/superpowers/specs/2026-07-16-cadrage-illustrations-design.md)
// jusqu'à son remplacement par `flux-2-klein-4b` (GA janvier 2026), qui
// honore width/height nativement comme HF/Pollinations.
// `normalizeToCardArt` (plus bas) recadre TOUJOURS le résultat final à ce
// ratio via sharp, quel que soit le provider — source de vérité unique,
// filet de sécurité si un provider n'honore pas exactement les dimensions
// demandées (jamais le seul rempart depuis ce fix).
export const CARD_ART_WIDTH = 1024;
export const CARD_ART_HEIGHT = 720;
const WIDTH = CARD_ART_WIDTH;
const HEIGHT = CARD_ART_HEIGHT;

type ProviderName = 'cloudflare' | 'huggingface' | 'pollinations';
const DEFAULT_PROVIDERS: ProviderName[] = ['cloudflare', 'huggingface', 'pollinations'];

function resolveProviders(): ProviderName[] {
  const single = process.env.IMAGE_PROVIDER?.trim() as ProviderName | undefined;
  if (single && (DEFAULT_PROVIDERS as string[]).includes(single)) return [single];
  return DEFAULT_PROVIDERS;
}

function isDisabled(): boolean {
  return process.env.IMAGE_GEN_DISABLE === 'true';
}

// --- Cloudflare Workers AI (@cf/black-forest-labs/flux-1-schnell) ----------
type CloudflareResponse = {
  success: boolean;
  result?: { image?: string };
  errors?: Array<{ code: number; message: string }>;
};

async function callCloudflare(prompt: string): Promise<ProviderOutcome> {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  const token = process.env.CLOUDFLARE_API_TOKEN;
  if (!accountId || !token) {
    return { ok: false, switchNow: true, message: 'Cloudflare non configuré (clés absentes)' };
  }
  try {
    // Depuis son GA (flux-2-klein-4b, janvier 2026), ce modèle expose son
    // entrée via le binding générique `multipart` de Workers AI — schéma
    // confirmé via `GET /ai/models/schema?model=@cf/black-forest-labs/flux-2-klein-4b`
    // (`required: ["multipart"]`) — et n'accepte donc plus un body JSON plat.
    // `FormData` + `fetch` : ne JAMAIS fixer `Content-Type` à la main, le
    // boundary du multipart doit être généré par `fetch` lui-même.
    const form = new FormData();
    form.append('prompt', prompt.slice(0, 2048));
    form.append('width', String(WIDTH));
    form.append('height', String(HEIGHT));
    const res = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/@cf/black-forest-labs/flux-2-klein-4b`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      }
    );
    const body = (await res.json().catch(() => null)) as CloudflareResponse | null;
    if (!res.ok || !body?.success || !body.result?.image) {
      const errMsg = body?.errors?.map(e => `${e.code}:${e.message}`).join('; ') ?? `HTTP ${res.status}`;
      const switchNow =
        res.status === 429 ||
        res.status === 404 ||
        res.status === 503 ||
        /quota|limit|exceeded|not.?found|unavailable/i.test(errMsg);
      return { ok: false, switchNow, message: `Cloudflare: ${errMsg}` };
    }
    // Le modèle renvoie un JPEG (vérifié sur les octets magiques FF D8 FF),
    // pas le PNG supposé par l'ancien code — jamais documenté explicitement
    // par le schéma Workers AI (`{ image: string }` sans préciser le format).
    return { ok: true, buffer: Buffer.from(body.result.image, 'base64'), contentType: 'image/jpeg' };
  } catch (err) {
    return { ok: false, switchNow: false, message: `Cloudflare: ${(err as Error).message}` };
  }
}

// --- Hugging Face Inference Providers (FLUX.1-schnell, hf-inference) -------
async function callHuggingFace(prompt: string): Promise<ProviderOutcome> {
  const token = process.env.HUGGINGFACE_API_TOKEN;
  if (!token) return { ok: false, switchNow: true, message: 'Hugging Face non configuré (clé absente)' };
  try {
    const res = await fetch('https://router.huggingface.co/hf-inference/models/black-forest-labs/FLUX.1-schnell', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        inputs: prompt,
        parameters: { width: WIDTH, height: HEIGHT, num_inference_steps: 4 },
      }),
    });
    const contentType = res.headers.get('content-type') ?? '';
    if (!res.ok || contentType.includes('application/json')) {
      const text = await res.text().catch(() => '');
      const switchNow =
        res.status === 429 || res.status === 404 || res.status === 503 || /loading|quota|rate.?limit/i.test(text);
      return { ok: false, switchNow, message: `Hugging Face: HTTP ${res.status} ${text.slice(0, 200)}` };
    }
    const arrayBuffer = await res.arrayBuffer();
    return { ok: true, buffer: Buffer.from(arrayBuffer), contentType: contentType || 'image/jpeg' };
  } catch (err) {
    return { ok: false, switchNow: false, message: `Hugging Face: ${(err as Error).message}` };
  }
}

// --- Pollinations.ai (filet de sécurité, sans clé, GET) --------------------
async function callPollinations(prompt: string): Promise<ProviderOutcome> {
  try {
    const url =
      `https://gen.pollinations.ai/image/${encodeURIComponent(prompt)}` +
      `?width=${WIDTH}&height=${HEIGHT}&model=flux`;
    // Clé optionnelle (sk_/pk_, cf. enter.pollinations.ai) : sans elle, le
    // modèle flux reste gratuit et sans limite documentée ; avec elle, on
    // évite tout throttling par IP mutualisée (header préféré côté serveur,
    // cf. APIDOCS.md — ?key= n'est qu'un fallback pour les flux navigateur).
    const key = process.env.POLLINATION_API_KEY;
    const res = await fetch(url, key ? { headers: { Authorization: `Bearer ${key}` } } : undefined);
    if (!res.ok) {
      return { ok: false, switchNow: true, message: `Pollinations: HTTP ${res.status}` };
    }
    const arrayBuffer = await res.arrayBuffer();
    const contentType = res.headers.get('content-type') ?? 'image/jpeg';
    return { ok: true, buffer: Buffer.from(arrayBuffer), contentType };
  } catch (err) {
    return { ok: false, switchNow: false, message: `Pollinations: ${(err as Error).message}` };
  }
}

const PROVIDER_FN: Record<ProviderName, (prompt: string) => Promise<ProviderOutcome>> = {
  cloudflare: callCloudflare,
  huggingface: callHuggingFace,
  pollinations: callPollinations,
};

// Recadre le résultat au ratio exact de artZone (CARD_ART_WIDTH/HEIGHT),
// quel que soit le provider et quelles que soient ses dimensions natives
// réelles. `fit: 'cover'` = même stratégie que object-fit: cover côté CSS,
// appliquée une fois pour toutes côté serveur avant stockage, plutôt que de
// dépendre du recadrage CSS au runtime (qui ne peut pas rattraper un
// désaccord d'orientation — voir commentaire sur CARD_ART_WIDTH/HEIGHT).
// `position: sharp.strategy.attention` (plutôt que 'centre') : un crop
// géométriquement centré coupe toujours une part égale en haut/bas quand la
// source est carrée (Cloudflare, ~25% de hauteur retirée pour matcher
// CARD_ART_HEIGHT) — comme STYLE_SUFFIX ne garantit aucune marge/headroom
// autour du sujet, ce crop symétrique amputait régulièrement têtes/membres.
// `attention` détecte la zone saillante (bords, saturation, teintes de peau)
// et centre le crop dessus — mécanisme natif sharp/libvips, sans dépendance
// ajoutée ni détection de visage dédiée.
// Best-effort (RG-10) : un buffer non-image (ex. fixtures de test, provider
// renvoyant un format exotique que sharp ne décode pas) ne doit jamais faire
// échouer toute la génération — on retombe sur le buffer brut.
async function normalizeToCardArt(result: {
  ok: true;
  buffer: Buffer;
  contentType: string;
}): Promise<{ ok: true; buffer: Buffer; contentType: string }> {
  try {
    const buffer = await sharp(result.buffer)
      .resize(CARD_ART_WIDTH, CARD_ART_HEIGHT, { fit: 'cover', position: sharp.strategy.attention })
      .toBuffer();
    return { ...result, buffer };
  } catch (err) {
    console.warn(`[image-gen] normalisation du format échouée (${(err as Error).message}) — buffer brut conservé`);
    return result;
  }
}

export async function generateCardImage(prompt: string, ctx: StyleContext): Promise<ImageGenResult> {
  if (isDisabled()) return { ok: false, error: "Génération d'images désactivée (IMAGE_GEN_DISABLE)" };

  const styledPrompt = `${prompt}${buildStyleSuffix(ctx)}`;
  let lastMessage = 'Aucun fournisseur disponible';

  for (const name of resolveProviders()) {
    const fn = PROVIDER_FN[name];
    const first = await fn(styledPrompt);
    if (first.ok) return normalizeToCardArt(first);
    lastMessage = first.message;

    if (first.switchNow) {
      console.warn(`[image-gen] ${name} indisponible (${first.message}) — bascule sur le fournisseur suivant`);
      continue;
    }

    await new Promise(r => setTimeout(r, 2000));
    const second = await fn(styledPrompt);
    if (second.ok) return normalizeToCardArt(second);
    lastMessage = second.message;
    console.warn(`[image-gen] ${name} indisponible après retry (${second.message}) — bascule sur le fournisseur suivant`);
  }

  return { ok: false, error: lastMessage };
}
