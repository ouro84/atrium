// lib/llm-card.ts
// Contrat de la carte générée par le LLM : types, validation, forçage utilisateur
// et schéma de réponse. Indépendant du fournisseur (Gemini, GLM…).
import type { Card, CardRarity, Quest, QuestStep, Material } from '@/types';
import type { CreatureFamily, CreatureRegister } from '@/lib/creature-design';
import { VALID_RARITIES, isValidRarity } from '@/lib/rarity';

// Depuis #150 (décision #149), toute carte reçoit ses 3 stades quel que soit
// son nombre de quêtes, pour que l'édition des quêtes (#158, RG-19) puisse
// débloquer un stade sans génération supplémentaire. Remplace la règle
// d'omission par palier de #89 et le contrôle de triplet de #92.
export const STAGE_FIELDS = [
  'name_nv1', 'lore_nv1', 'image_prompt_nv1',
  'name_nv2', 'lore_nv2', 'image_prompt_nv2',
] as const;

type StageField = (typeof STAGE_FIELDS)[number];

export type GeneratedCard = {
  // `creature_identity` n'est PAS une colonne de `cards` — elle est fusionnée
  // dans image_prompt_base/_nv1/_nv2 puis retirée avant l'insert (Task 5),
  // exactement comme `quests[].steps` (cf. app/api/generate/CLAUDE.md). Elle
  // vit donc dans ce type d'échange, jamais dans le type `Card`.
  card: Omit<Card, 'id' | 'user_id' | 'status' | 'type' | StageField> & {
    creature_identity: string;
  } & Record<StageField, string>;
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

// Vrai si la valeur est une durée exploitable (nombre fini > 0).
export function isValidDurationHours(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0;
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

export function validateGeneratedCard(data: unknown): data is GeneratedCard {
  if (!data || typeof data !== 'object') return false;
  const d = data as Record<string, unknown>;
  if (!d.card || typeof d.card !== 'object') return false;
  const card = d.card as Record<string, unknown>;
  if (!(VALID_RARITIES as readonly unknown[]).includes(card.rarity)) return false;
  if (typeof card.hp !== 'number' || card.hp <= 0) return false;
  // Issue #142 : identité de créature obligatoire, indépendante des champs de stade —
  // elle est fusionnée en code dans les 3 colonnes de prompt à l'insert
  // (lib/card-creation.ts), donc son absence casse le fil conducteur.
  if (!isNonEmptyString(card.creature_identity)) return false;
  if (!STAGE_FIELDS.every(f => isNonEmptyString(card[f]))) return false;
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
        rarity:       { type: 'string', enum: [...VALID_RARITIES] },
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
        creature_identity: { type: 'string' },
        image_prompt_base: { type: 'string' },
        image_prompt_nv1:  { type: 'string' },
        image_prompt_nv2:  { type: 'string' },
      },
      required: ['rarity', 'hp', 'name_base', 'lore_base', 'attack_1_name', 'attack_1_dmg', 'creature_identity', 'image_prompt_base', ...STAGE_FIELDS],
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

// Stade isolé (RG-20) : pour les anciennes cartes générées sans nv1/nv2,
// #158 génère un stade à la demande en réutilisant creature_identity.
export type GeneratedStage = { name: string; lore: string; image_prompt: string };

export const STAGE_RESPONSE_SCHEMA = {
  type: 'object',
  properties: { name: { type: 'string' }, lore: { type: 'string' }, image_prompt: { type: 'string' } },
  required: ['name', 'lore', 'image_prompt'],
};

export function validateGeneratedStage(data: unknown): data is GeneratedStage {
  if (!data || typeof data !== 'object') return false;
  const d = data as Record<string, unknown>;
  return isNonEmptyString(d.name) && isNonEmptyString(d.lore) && isNonEmptyString(d.image_prompt);
}
