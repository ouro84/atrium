// lib/gemini.ts
import { GoogleGenAI } from '@google/genai';
import { STAGE_UNLOCK_THRESHOLDS } from '@/lib/card-evolution';
import type { Card, CardRarity, CardType, Quest, QuestStep, Material } from '@/types';
import type { CreatureFamily, CreatureRegister } from '@/lib/creature-design';

export type GeneratedCard = {
  card: Omit<Card, 'id' | 'user_id' | 'status' | 'type'>;
  quests: Array<
    Pick<Quest, 'sequence_order' | 'title' | 'instruction_details'> & {
      steps?: Array<Pick<QuestStep, 'sequence_order' | 'label'>>;
    }
  >;
  materials: Array<Pick<Material, 'name' | 'quantity'>>;
};

// Options de forçage utilisateur (issue #20, formulaire avancé). Tous optionnels :
// si absents, le LLM décide (RG-04a / RG-05 en fallback). Si fournis :
//   - `rarity`     → écrase la rareté générée (ET hint dans le prompt pour cohérence)
//   - `durationHours` → impose `hp = round(durée × 10)` (RG-05, ET hint prompt)
//   - `comment`    → hint libre injecté dans le prompt (jamais contraignant)
export type GenerateOptions = {
  comment?: string | null;
  rarity?: CardRarity | null;
  durationHours?: number | null;
  // Issue #142 : surcharge des deux axes de design. Null ou absent = tirage
  // par hash dans resolveCreatureDesign (lib/creature-design.ts).
  creatureFamily?: CreatureFamily | null;
  creatureRegister?: CreatureRegister | null;
};

export const COMMENT_MAX_LENGTH = 500;

// Cascade de modèles Gemini. Chaque modèle free tier a son propre quota
// quotidien (~20 req/jour) : on les enchaîne pour cumuler la capacité et
// survivre à un quota épuisé (429) ou un modèle retiré (404, cf.
// `gemini-2.0-flash` dont le free tier est passé à limit:0).
//
// Résolution : `GEMINI_MODEL` (unique, override explicite) > `GEMINI_MODELS`
// (liste CSV) > cascade par défaut. IDs vérifiés en live (models.list + vrai
// appel). Écartés : toute la famille 2.0 (free tier passé à limit:0),
// `gemini-3-flash-preview` (échecs/latence instables), variantes *-image/*-tts.
// Note : `gemini-3.0-flash` et `gemini-3.5-flash-lite` n'existent pas comme IDs ;
// les équivalents v3 réels sont les `gemini-3.1-flash-lite*`.
// Ordre : du plus récent au plus ancien (par version ; stable avant preview).
const DEFAULT_MODELS = [
  'gemini-3.5-flash',
  'gemini-3.1-flash-lite',
  'gemini-3.1-flash-lite-preview',
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
];

// Modèle dédié au smoke test prod (issue #58) : quota ~500 req/jour (vs ~20 sur
// les autres), pour ne pas grignoter le quota des modèles performants réservés
// aux vrais users à chaque déploiement (smoke tourne à chaque deploy prod).
export const SMOKE_TEST_MODEL = 'gemini-3.1-flash-lite';

function resolveModels(): string[] {
  const single = process.env.GEMINI_MODEL?.trim();
  if (single) return [single];
  const list = process.env.GEMINI_MODELS?.split(',').map(s => s.trim()).filter(Boolean);
  return list && list.length > 0 ? list : DEFAULT_MODELS;
}

// Vrai si l'erreur justifie de passer AU MODÈLE SUIVANT sans retenter le même :
// quota épuisé (429), modèle absent (404) ou modèle surchargé (503 UNAVAILABLE
// « high demand »). Dans ces cas, un autre modèle a sa propre capacité → inutile
// d'attendre/retenter le modèle en défaut.
function shouldSwitchModel(err: unknown): boolean {
  const e = err as { status?: number; message?: string } | null;
  if (e?.status === 429 || e?.status === 404 || e?.status === 503) return true;
  const msg = typeof e?.message === 'string' ? e.message : '';
  return /RESOURCE_EXHAUSTED|quota|\b429\b|NOT_FOUND|not found|\b404\b|\b503\b|UNAVAILABLE/i.test(msg);
}

// Archétypes de créature suggérés par élément (RG-04c : le type est déjà résolu
// depuis la catégorie AVANT l'appel LLM, cf. app/api/generate/route.ts). Sans
// cette contrainte, buildPrompt laissait le LLM choisir librement une espèce
// (poisson/reptile/oiseau/insecte/mammifère...) indépendamment de l'élément —
// observé en usage réel : le LLM convergeait très majoritairement vers
// "insecte" (~3 cartes sur 4) quel que soit l'élément, et l'espèce choisie
// n'avait aucun lien visuel avec Feu/Eau/Foudre/Terre/Plante/Métal (contraire
// à l'esprit Pokémon où le type EST l'identité visuelle du monstre — un
// Pokémon Roche n'est jamais un insecte). Chaque liste ci-dessous couvre 5
// archétypes variés et cohérents avec l'élément ; l'insecte n'apparaît que
// dans 2 listes (Plante, Terre) comme UNE option parmi 5, jamais par défaut.
const ELEMENT_ARCHETYPES: Record<CardType, string[]> = {
  FIRE:       ['salamandre de braise', 'dragon miniature', 'chien de magma', 'taureau ardent', 'phénix'],
  WATER:      ['poisson', 'amphibien/grenouille', 'anguille électrique des mers', 'tortue aquatique', 'méduse'],
  LIGHTNING:  ['oiseau rapace véloce', 'rongeur électrique', 'félin véloce', 'lézard véloce', 'écureuil volant'],
  PLANT:      ['reptile feuillu (caméléon)', 'insecte feuillu (mante/scarabée)', 'petit mammifère végétal', 'oiseau-fleur', 'champignon ambulant'],
  EARTH:      ['mammifère massif cuirassé (blaireau/sanglier)', 'reptile cuirassé (tortue/pangolin)', 'insecte cuirassé (scarabée rhinocéros)', 'crustacé terrestre', 'golem minéral animal'],
  METAL:      ['golem mécanique animal', 'crustacé blindé', 'reptile blindé', 'mammifère à carapace métallique', 'oiseau à plumage métallique'],
};

const ELEMENT_LABELS_FR: Record<CardType, string> = {
  METAL: 'Métal',
  EARTH: 'Terre',
  PLANT: 'Plante',
  FIRE: 'Feu',
  WATER: 'Eau',
  LIGHTNING: 'Foudre',
};

export const VALID_RARITIES = ['SR', 'SSR', 'UR', 'LR'] as const;

// Vrai si la valeur est une durée exploitable (nombre fini > 0).
export function isValidDurationHours(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0;
}

// Vrai si la valeur est une rareté du domaine.
export function isValidRarity(v: unknown): v is CardRarity {
  return typeof v === 'string' && (VALID_RARITIES as readonly string[]).includes(v);
}

// Applique le forçage utilisateur sur la carte générée AVANT validation/insert.
// Forcé quand fourni, LLM sinon. `hp = round(durée × 10)` (RG-05, 10 HP = 1h).
// Throw sur entrée invalide (rareté hors domaine, durée ≤ 0) — la route valide
// en amont (400), ce throw est un garde-fou défensif + surface de test.
export function applyOverrides<T extends { rarity: CardRarity; hp: number }>(
  card: T,
  opts?: GenerateOptions
): T {
  if (!opts) return card;
  let next = card;
  if (opts.rarity != null) {
    if (!isValidRarity(opts.rarity)) throw new Error(`Rareté invalide: ${String(opts.rarity)}`);
    next = { ...next, rarity: opts.rarity };
  }
  if (opts.durationHours != null) {
    if (!isValidDurationHours(opts.durationHours)) {
      throw new Error(`Durée invalide: ${String(opts.durationHours)}`);
    }
    next = { ...next, hp: Math.round(opts.durationHours * 10) };
  }
  return next;
}

function isValidQuestSteps(steps: unknown): boolean {
  if (steps === undefined) return true; // RG-07 : optionnel, LLM décide
  if (!Array.isArray(steps)) return false;
  return steps.every(
    s =>
      s !== null &&
      typeof s === 'object' &&
      typeof (s as Record<string, unknown>).sequence_order === 'number' &&
      typeof (s as Record<string, unknown>).label === 'string'
  );
}

function isNonEmptyString(v: unknown): boolean {
  return typeof v === 'string' && v.length > 0;
}

// name_nvX/lore_nvX/image_prompt_nvX doivent être générés ensemble par palier
// (buildPrompt le demande, cf. lib/gemini.ts) — le schéma Gemini les type
// indépendamment, donc rien ne garantit ça côté LLM. Un triplet incohérent
// (ex: name_nv1 présent, lore_nv1/image_prompt_nv1 absents) est traité comme
// une réponse invalide, ce qui déclenche le retry existant (issue #92).
function isStageTripletConsistent(card: Record<string, unknown>, stage: 'nv1' | 'nv2'): boolean {
  const present = [
    isNonEmptyString(card[`name_${stage}`]),
    isNonEmptyString(card[`lore_${stage}`]),
    isNonEmptyString(card[`image_prompt_${stage}`]),
  ];
  return present.every(Boolean) || present.every(p => !p);
}

export function validateGeneratedCard(data: unknown): data is GeneratedCard {
  if (!data || typeof data !== 'object') return false;
  const d = data as Record<string, unknown>;
  if (!d.card || typeof d.card !== 'object') return false;
  const card = d.card as Record<string, unknown>;
  if (!(VALID_RARITIES as readonly unknown[]).includes(card.rarity)) return false;
  if (typeof card.hp !== 'number' || card.hp <= 0) return false;
  if (!isStageTripletConsistent(card, 'nv1')) return false;
  if (!isStageTripletConsistent(card, 'nv2')) return false;
  if (!Array.isArray(d.quests) || d.quests.length < 3 || d.quests.length > 15) return false;
  if (!d.quests.every(q => isValidQuestSteps((q as Record<string, unknown>)?.steps))) return false;
  if (!Array.isArray(d.materials) || d.materials.length < 1) return false;
  return true;
}

export const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    card: {
      type: 'object',
      properties: {
        rarity:       { type: 'string', enum: ['SR', 'SSR', 'UR', 'LR'] },
        hp:           { type: 'integer' },
        name_base:    { type: 'string' },
        lore_base:    { type: 'string' },
        name_nv1:     { type: 'string' },
        lore_nv1:     { type: 'string' },
        name_nv2:     { type: 'string' },
        lore_nv2:     { type: 'string' },
        attack_1_name:{ type: 'string' },
        attack_1_dmg: { type: 'integer' },
        attack_2_name:{ type: 'string' },
        attack_2_dmg: { type: 'integer' },
        image_prompt_base: { type: 'string' },
        image_prompt_nv1:  { type: 'string' },
        image_prompt_nv2:  { type: 'string' },
      },
      required: ['rarity', 'hp', 'name_base', 'lore_base', 'attack_1_name', 'attack_1_dmg', 'image_prompt_base'],
    },
    quests: {
      type: 'array',
      minItems: 3,
      maxItems: 15,
      items: {
        type: 'object',
        properties: {
          sequence_order:      { type: 'integer' },
          title:               { type: 'string' },
          instruction_details: { type: 'string' },
          steps: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                sequence_order: { type: 'integer' },
                label:          { type: 'string' },
              },
              required: ['sequence_order', 'label'],
            },
          },
        },
        required: ['sequence_order', 'title', 'instruction_details'],
      },
    },
    materials: {
      type: 'array',
      minItems: 1,
      items: {
        type: 'object',
        properties: {
          name:     { type: 'string' },
          quantity: { type: 'string' },
        },
        required: ['name', 'quantity'],
      },
    },
  },
  required: ['card', 'quests', 'materials'],
};

export function buildPrompt(title: string, category: string, element: CardType, opts?: GenerateOptions): string {
  const hints: string[] = [];
  // Hints de cohérence : la valeur finale est de toute façon écrasée par
  // applyOverrides, mais on informe le LLM pour que lore/noms/granularité
  // collent à la difficulté/durée imposée (décision issue #20 : hint + écrasement).
  if (opts?.rarity != null && isValidRarity(opts.rarity)) {
    hints.push(`- L'utilisateur IMPOSE la rareté ${opts.rarity} — adapte le lore et les noms à ce niveau de difficulté.`);
  }
  if (opts?.durationHours != null && isValidDurationHours(opts.durationHours)) {
    hints.push(`- L'utilisateur IMPOSE un temps estimé de ${opts.durationHours} h — adapte la granularité des quêtes en conséquence.`);
  }
  const comment = opts?.comment?.trim();
  if (comment) {
    hints.push(`- Précisions de l'utilisateur à prendre en compte : "${comment}"`);
  }
  const hintBlock = hints.length > 0 ? `\n\nContraintes utilisateur :\n${hints.join('\n')}` : '';
  const elementLabel = ELEMENT_LABELS_FR[element];
  const archetypeList = ELEMENT_ARCHETYPES[element].join(', ');

  return `Tu es un générateur de fiches monstres pour un jeu de cartes à collectionner inspiré de Pokémon TCG Pocket.
Le projet de l'utilisateur est : "${title}" dans la catégorie "${category}".

RÈGLE ABSOLUE DE LANGUE : tout texte destiné à l'utilisateur (noms, lores, titres de quêtes, instruction_details, steps.label, noms de matériaux, noms d'attaques) DOIT être rédigé en FRANÇAIS, sans aucune exception, même si "${title}" ou "${category}" sont en anglais. Seuls les champs image_prompt_* restent en anglais (règle séparée, voir plus bas).

Génère une fiche monstre complète :
- rareté SR/SSR/UR/LR — évalue la DIFFICULTÉ TECHNIQUE, pas le nombre d'étapes :
  - SR = facile, compétence courante (ex: changer une ampoule)
  - SSR = technique, demande de l'attention ou un apprentissage (ex: poser de l'enduit, monter une cuisine IKEA)
  - UR = expert, risque d'erreur élevé ou outil spécialisé requis
  - LR = maîtrise rare, quasi-professionnelle
- HP = temps estimé × 10 (ex: 2h → 20 HP)
- noms et lores CRÉATIFS et SPÉCIFIQUES au projet : évite les noms génériques passe-partout ("Le Titan", "Le Colosse") sans lien avec "${title}" — chaque nom doit référencer un trait concret du projet ou de la catégorie
- 3 noms monstrisés progressifs (base, nv1, nv2) — le nombre de quêtes que TU choisis pour ce projet détermine quels stades sont mécaniquement atteignables (le joueur débloque nv1 à ${STAGE_UNLOCK_THRESHOLDS.nv1} quêtes cochées, nv2 à ${STAGE_UNLOCK_THRESHOLDS.nv2} — impossible d'atteindre un stade si le total de quêtes du projet est inférieur à son seuil). Génère UNIQUEMENT les stades que ce total rend atteignables :
  - < ${STAGE_UNLOCK_THRESHOLDS.nv1} quêtes → omets name_nv1/lore_nv1 ET name_nv2/lore_nv2 (nv1 et nv2 tous les deux inatteignables)
  - entre ${STAGE_UNLOCK_THRESHOLDS.nv1} et ${STAGE_UNLOCK_THRESHOLDS.nv2 - 1} quêtes → génère name_nv1/lore_nv1, mais omets name_nv2/lore_nv2 (nv2 restera inatteignable pour CE projet précis, ne génère jamais de contenu pour un stade que le joueur ne pourra jamais débloquer)
  - ${STAGE_UNLOCK_THRESHOLDS.nv2}+ quêtes → génère les 3 stades
  Ces champs omis doivent être absents du JSON, jamais une chaîne vide
- 3 lores narratifs correspondants (même règle d'omission selon le nombre de quêtes)
- 2 attaques thématiques avec dégâts entiers
- 3 à 15 quêtes tutorées (étapes concrètes, instruction_details = guide détaillé), calibrées sur la complexité RÉELLE du projet plutôt que sur un compte par défaut : projet simple → 3 à 5 quêtes, modéré → 6 à 9, complexe/expert → 10 à 15 (bornes indicatives, pas rigides). Le nombre de quêtes reflète la granularité du projet (nombre d'étapes distinctes), INDÉPENDAMMENT de la rareté : un projet simple peut compter beaucoup d'étapes, un projet expert peut n'en compter que 3. Vise le nombre MINIMAL de quêtes qui couvre fidèlement le projet : ne crée jamais de quête pour une action triviale qui peut être fusionnée avec la précédente/suivante, ne découpe pas artificiellement pour gonfler le compte
- sous-étapes (steps) = EXCEPTION rare, pas la norme : sur l'ensemble des quêtes, omets steps pour la grande majorité, ne les ajoute QUE sur 1 ou 2 quêtes maximum, et seulement si cette quête précise enchaîne plusieurs actions physiquement distinctes et non-triviales (ex: "poser le carrelage" = découper, encoller, poser, joint) qui méritent chacune leur propre case à cocher. Si une quête peut se décrire en une seule action (ex: "acheter les matériaux", "poncer la surface"), n'ajoute JAMAIS de steps. Préfère toujours découper un projet complexe en PLUS de quêtes (jusqu'à 15) plutôt qu'en ajoutant des sous-étapes à une quête existante — un projet qui a besoin de beaucoup de granularité doit avoir 7-10 quêtes avec peu ou pas de steps, jamais 3-4 quêtes chacune truffée de steps
- 3 prompts d'illustration progressifs (image_prompt_base, image_prompt_nv1, image_prompt_nv2) décrivant une CRÉATURE/MONSTRE fantastique distinct — PAS une photo ou un rendu de l'objet/projet lui-même. Le monstre est de type **${elementLabel}** (imposé, non négociable) : son apparence DOIT exprimer visuellement cet élément, comme dans Pokémon où le type EST l'identité visuelle du monstre (un monstre Roche n'est jamais un insecte ni un oiseau). Choisis UNE seule espèce/archétype PARMI CETTE LISTE, celui qui colle le mieux au thème de "${title}"/"${category}" : ${archetypeList}. Ne choisis JAMAIS un archétype hors de cette liste, et ne pars jamais par défaut sur un insecte s'il n'y figure pas. Réutilise ce MÊME archétype dans les 3 prompts — chaque prompt doit répéter explicitement le type de créature et ses traits distinctifs de base (forme du corps, nombre de membres, texture de peau/écailles/fourrure/carapace) pour rester identifiable comme LA MÊME créature à chaque stade, jamais une espèce différente (un poisson reste un poisson à tous les stades, il ne devient pas un chat ou un oiseau). Seuls la taille, la posture, l'armure/les ornements et les détails doivent s'intensifier de base → nv1 → nv2. Chaque prompt = une phrase descriptive en anglais, sans indication de style de rendu (déjà géré en code) ; applique EXACTEMENT la même règle d'omission par palier que name_nv1/name_nv2 ci-dessus à image_prompt_nv1/image_prompt_nv2 — ne décris jamais un stade que le nombre de quêtes choisi rend inatteignable
- au moins 1 matériel nécessaire${hintBlock}`;
}

export async function generateCard(
  title: string,
  category: string,
  element: CardType,
  opts?: GenerateOptions,
  // Override explicite de la liste de modèles (issue #58 : isole le smoke test
  // prod sur SMOKE_TEST_MODEL, sans toucher à la cascade des vrais users).
  modelsOverride?: string[]
): Promise<GeneratedCard> {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
  const models = modelsOverride && modelsOverride.length > 0 ? modelsOverride : resolveModels();

  async function attempt(model: string): Promise<GeneratedCard> {
    const response = await ai.models.generateContent({
      model,
      contents: buildPrompt(title, category, element, opts),
      config: {
        responseMimeType: 'application/json',
        responseSchema: RESPONSE_SCHEMA,
      },
    });
    const text = response.text;
    if (!text) throw new Error('Gemini returned empty response');
    const data = JSON.parse(text) as unknown;
    // Forçage utilisateur AVANT validation (issue #20) : une rareté/HP imposés
    // garantissent une carte cohérente avec le schéma même si le LLM a dérivé.
    if (data && typeof data === 'object' && 'card' in data) {
      const d = data as { card: { rarity: CardRarity; hp: number } };
      d.card = applyOverrides(d.card, opts);
    }
    if (!validateGeneratedCard(data)) throw new Error('Gemini response failed validation');
    return data;
  }

  let lastError: unknown;
  for (const model of models) {
    try {
      return await attempt(model);
    } catch (err) {
      lastError = err;
      // Quota / modèle absent / surchargé : inutile de retenter, on bascule.
      if (shouldSwitchModel(err)) {
        console.warn(`[gemini] ${model} indisponible (quota/indispo/modèle) — bascule sur le modèle suivant`);
        continue;
      }
      // Erreur transitoire (timeout, format) : 1 retry sur le même modèle après 2s.
      try {
        await new Promise(r => setTimeout(r, 2000));
        return await attempt(model);
      } catch (retryErr) {
        lastError = retryErr;
        if (shouldSwitchModel(retryErr)) {
          console.warn(`[gemini] ${model} indisponible (quota/indispo/modèle) — bascule sur le modèle suivant`);
        }
        continue; // modèle suivant
      }
    }
  }
  throw lastError ?? new Error('Génération échouée : tous les modèles ont échoué');
}
