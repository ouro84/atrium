// lib/gemini.ts
import { GoogleGenAI } from '@google/genai';
import type { Card, Quest, Material } from '@/types';

export type GeneratedCard = {
  card: Omit<Card, 'id' | 'user_id' | 'status'>;
  quests: Array<Pick<Quest, 'sequence_order' | 'title' | 'instruction_details'>>;
  materials: Array<Pick<Material, 'name' | 'quantity'>>;
};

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

const VALID_RARITIES = ['SR', 'SSR', 'UR', 'LR'] as const;
const VALID_TYPES = ['METAL', 'EARTH', 'PLANT', 'FIRE', 'WATER', 'LIGHTNING'] as const;

export function validateGeneratedCard(data: unknown): data is GeneratedCard {
  if (!data || typeof data !== 'object') return false;
  const d = data as Record<string, unknown>;
  if (!d.card || typeof d.card !== 'object') return false;
  const card = d.card as Record<string, unknown>;
  if (!(VALID_RARITIES as readonly unknown[]).includes(card.rarity)) return false;
  if (!(VALID_TYPES as readonly unknown[]).includes(card.type)) return false;
  if (typeof card.hp !== 'number' || card.hp <= 0) return false;
  if (!Array.isArray(d.quests) || d.quests.length < 3 || d.quests.length > 15) return false;
  if (!Array.isArray(d.materials) || d.materials.length < 1) return false;
  return true;
}

const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    card: {
      type: 'object',
      properties: {
        type:         { type: 'string', enum: ['METAL', 'EARTH', 'PLANT', 'FIRE', 'WATER', 'LIGHTNING'] },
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
        image_prompt: { type: 'string' },
      },
      required: ['type', 'rarity', 'hp', 'name_base', 'lore_base', 'attack_1_name', 'attack_1_dmg'],
    },
    quests: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          sequence_order:      { type: 'integer' },
          title:               { type: 'string' },
          instruction_details: { type: 'string' },
        },
        required: ['sequence_order', 'title', 'instruction_details'],
      },
    },
    materials: {
      type: 'array',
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

function buildPrompt(title: string, category: string): string {
  return `Tu es un générateur de fiches monstres pour un jeu de cartes à collectionner inspiré de Pokémon TCG Pocket.
Le projet de l'utilisateur est : "${title}" dans la catégorie "${category}".

Génère une fiche monstre complète :
- type parmi METAL, EARTH, PLANT, FIRE, WATER, LIGHTNING (selon la catégorie)
- rareté SR/SSR/UR/LR (SR=facile, SSR=technique, UR=expert, LR=maîtrise rare)
- HP = temps estimé × 10 (ex: 2h → 20 HP)
- 3 noms monstrisés progressifs (base, nv1, nv2) — utilise null si < 4 quêtes
- 3 lores narratifs correspondants
- 2 attaques thématiques avec dégâts entiers
- 3 à 15 quêtes tutorées (étapes concrètes, instruction_details = guide détaillé)
- au moins 1 matériel nécessaire`;
}

export async function generateCard(title: string, category: string): Promise<GeneratedCard> {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
  const models = resolveModels();

  async function attempt(model: string): Promise<GeneratedCard> {
    const response = await ai.models.generateContent({
      model,
      contents: buildPrompt(title, category),
      config: {
        responseMimeType: 'application/json',
        responseSchema: RESPONSE_SCHEMA,
      },
    });
    const text = response.text;
    if (!text) throw new Error('Gemini returned empty response');
    const data = JSON.parse(text) as unknown;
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
