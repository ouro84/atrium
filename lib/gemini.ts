// lib/gemini.ts
import { GoogleGenAI } from '@google/genai';
import type { Card, Quest, Material } from '@/types';

export type GeneratedCard = {
  card: Omit<Card, 'id' | 'user_id' | 'status'>;
  quests: Array<Pick<Quest, 'sequence_order' | 'title' | 'instruction_details'>>;
  materials: Array<Pick<Material, 'name' | 'quantity'>>;
};

// Modèle Gemini. `gemini-2.0-flash` a perdu son quota free tier (limit: 0 →
// 429 RESOURCE_EXHAUSTED systématique). On cible un modèle encore couvert par
// le free tier, surchargeable sans redéploiement via GEMINI_MODEL.
const GEMINI_MODEL = process.env.GEMINI_MODEL ?? 'gemini-2.5-flash';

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

  async function attempt(): Promise<GeneratedCard> {
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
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

  try {
    return await attempt();
  } catch {
    await new Promise(r => setTimeout(r, 2000));
    return attempt();
  }
}
