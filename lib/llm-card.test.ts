// lib/llm-card.test.ts
import { describe, it, expect } from 'vitest';
import { validateGeneratedCard, applyOverrides, RESPONSE_SCHEMA, STAGE_FIELDS, validateGeneratedStage, STAGE_RESPONSE_SCHEMA } from './llm-card';
import type { CardRarity } from '@/types';

type ValidShape = { card: Record<string, unknown>; quests: unknown; materials: unknown };

const VALID: unknown = {
  card: {
    rarity: 'SSR',
    hp: 80,
    name_base: 'Titan',
    lore_base: 'Lore',
    name_nv1: 'Titan+',
    lore_nv1: 'Lore+',
    name_nv2: 'Titan++',
    lore_nv2: 'Lore++',
    attack_1_name: 'Frappe',
    attack_1_dmg: 30,
    attack_2_name: null,
    attack_2_dmg: null,
    creature_identity: 'stocky slate-grey creature with three amber plates on its back',
    image_prompt_base: 'A fire monster',
    image_prompt_nv1: 'A fire monster, larger',
    image_prompt_nv2: 'A fire monster, largest',
  },
  quests: Array.from({ length: 3 }, (_, i) => ({
    sequence_order: i + 1,
    title: `Quête ${i + 1}`,
    instruction_details: `Détail ${i + 1}`,
  })),
  materials: [{ name: 'Perceuse', quantity: '1' }],
};

function validCardFixture(): { card: Record<string, unknown>; quests: unknown; materials: unknown } {
  return JSON.parse(JSON.stringify(VALID));
}

describe('validateGeneratedCard', () => {
  it('returns true for valid card', () => {
    expect(validateGeneratedCard(VALID)).toBe(true);
  });

  it('rejects invalid rarity', () => {
    expect(validateGeneratedCard({ ...VALID as object, card: { ...(VALID as ValidShape).card, rarity: 'XR' } })).toBe(false);
  });

  it('rejects hp = 0', () => {
    expect(validateGeneratedCard({ ...VALID as object, card: { ...(VALID as ValidShape).card, hp: 0 } })).toBe(false);
  });

  it('rejects negative hp', () => {
    expect(validateGeneratedCard({ ...VALID as object, card: { ...(VALID as ValidShape).card, hp: -10 } })).toBe(false);
  });

  it('rejects < 3 quests', () => {
    expect(validateGeneratedCard({ ...VALID as object, quests: [{ sequence_order: 1, title: 'Q', instruction_details: 'D' }] })).toBe(false);
  });

  it('rejects > 15 quests', () => {
    const tooMany = Array.from({ length: 16 }, (_, i) => ({ sequence_order: i + 1, title: 'Q', instruction_details: 'D' }));
    expect(validateGeneratedCard({ ...VALID as object, quests: tooMany })).toBe(false);
  });

  it('rejects 0 materials', () => {
    expect(validateGeneratedCard({ ...VALID as object, materials: [] })).toBe(false);
  });

  it('rejects missing card field', () => {
    expect(validateGeneratedCard({ quests: (VALID as ValidShape).quests, materials: (VALID as ValidShape).materials })).toBe(false);
  });

  it('rejects non-object', () => {
    expect(validateGeneratedCard(null)).toBe(false);
    expect(validateGeneratedCard('string')).toBe(false);
  });

  // P2 — bornes exactes + divergence schéma/validator (U-37/U-38/U-39).
  it('U-37 : bornes exactes 3 et 15 quêtes acceptées', () => {
    const q = (n: number) =>
      Array.from({ length: n }, (_, i) => ({ sequence_order: i + 1, title: 'Q', instruction_details: 'D' }));
    expect(validateGeneratedCard({ ...(VALID as object), quests: q(3) })).toBe(true);
    expect(validateGeneratedCard({ ...(VALID as object), quests: q(15) })).toBe(true);
  });

  it('U-38a : hp en string numérique rejeté (typeof strict)', () => {
    expect(validateGeneratedCard({ ...(VALID as object), card: { ...(VALID as ValidShape).card, hp: '40' } })).toBe(false);
  });

  it('U-39 : divergence — le validator ne vérifie PAS la forme des items (longueur seule)', () => {
    // 3 items vides : la longueur (3) passe, la forme est déléguée au responseSchema Gemini.
    const bogusQuests = [{}, {}, {}];
    const bogusMaterials = [{}];
    expect(
      validateGeneratedCard({ ...(VALID as object), quests: bogusQuests, materials: bogusMaterials })
    ).toBe(true);
  });

  it('I-53a : steps absent sur une quête → valide (legacy, RG-07)', () => {
    expect(validateGeneratedCard(VALID)).toBe(true); // VALID n'a pas de steps
  });

  it('I-53b : steps vide sur une quête → valide', () => {
    const withEmptySteps = ((VALID as ValidShape).quests as unknown as Array<Record<string, unknown>>).map(q => ({
      ...q,
      steps: [],
    }));
    expect(validateGeneratedCard({ ...(VALID as object), quests: withEmptySteps })).toBe(true);
  });

  it('I-53c : steps bien formés → valide', () => {
    const withSteps = ((VALID as ValidShape).quests as unknown as Array<Record<string, unknown>>).map(q => ({
      ...q,
      steps: [{ sequence_order: 1, label: 'Sous-étape 1' }, { sequence_order: 2, label: 'Sous-étape 2' }],
    }));
    expect(validateGeneratedCard({ ...(VALID as object), quests: withSteps })).toBe(true);
  });

  it('I-53d : steps mal formé (label manquant) → invalide', () => {
    const withBadSteps = ((VALID as ValidShape).quests as unknown as Array<Record<string, unknown>>).map(q => ({
      ...q,
      steps: [{ sequence_order: 1 }],
    }));
    expect(validateGeneratedCard({ ...(VALID as object), quests: withBadSteps })).toBe(false);
  });

  it('I-53e : steps pas un tableau → invalide', () => {
    const withBadSteps = ((VALID as ValidShape).quests as unknown as Array<Record<string, unknown>>).map(q => ({
      ...q,
      steps: 'nope',
    }));
    expect(validateGeneratedCard({ ...(VALID as object), quests: withBadSteps })).toBe(false);
  });
});

describe('applyOverrides (forçage utilisateur — issue #20)', () => {
  const card = { rarity: 'SR' as CardRarity, hp: 30, name_base: 'X' };

  it('sans opts → carte inchangée (identité)', () => {
    expect(applyOverrides(card)).toBe(card);
    expect(applyOverrides(card, {})).toEqual(card);
  });

  it('rareté forcée quand fournie', () => {
    expect(applyOverrides(card, { rarity: 'UR' }).rarity).toBe('UR');
  });

  it('rareté LLM quand absente (null/undefined ignorés)', () => {
    expect(applyOverrides(card, { rarity: null }).rarity).toBe('SR');
    expect(applyOverrides(card, { rarity: undefined }).rarity).toBe('SR');
  });

  it('hp = round(durée × 10)', () => {
    expect(applyOverrides(card, { durationHours: 5 }).hp).toBe(50);
    expect(applyOverrides(card, { durationHours: 1.5 }).hp).toBe(15);
    expect(applyOverrides(card, { durationHours: 2.34 }).hp).toBe(23);
  });

  it('hp LLM quand durée absente', () => {
    expect(applyOverrides(card, { durationHours: null }).hp).toBe(30);
  });

  it('rejet durée ≤ 0', () => {
    expect(() => applyOverrides(card, { durationHours: 0 })).toThrow();
    expect(() => applyOverrides(card, { durationHours: -3 })).toThrow();
  });

  it('rejet rareté invalide', () => {
    expect(() => applyOverrides(card, { rarity: 'XR' as CardRarity })).toThrow();
  });

  it('ne mute pas la carte source', () => {
    applyOverrides(card, { rarity: 'LR', durationHours: 8 });
    expect(card.rarity).toBe('SR');
    expect(card.hp).toBe(30);
  });
});

describe('RESPONSE_SCHEMA (durcissement format — issue #21)', () => {
  it('borne quests entre 3 et 15 (minItems/maxItems)', () => {
    expect(RESPONSE_SCHEMA.properties.quests.minItems).toBe(3);
    expect(RESPONSE_SCHEMA.properties.quests.maxItems).toBe(15);
  });

  it('exige au moins 1 material (minItems)', () => {
    expect(RESPONSE_SCHEMA.properties.materials.minItems).toBe(1);
  });
});

describe('creature_identity', () => {
  it('U-142-20 : est requise dans le schéma de réponse', () => {
    const cardSchema = RESPONSE_SCHEMA.properties.card as {
      required: string[];
      properties: Record<string, unknown>;
    };
    expect(cardSchema.required).toContain('creature_identity');
    expect(cardSchema.properties.creature_identity).toEqual({ type: 'string' });
  });

  it('U-142-21 : une réponse sans creature_identity est invalide', () => {
    const card = validCardFixture();
    delete (card.card as Record<string, unknown>).creature_identity;
    expect(validateGeneratedCard(card)).toBe(false);
  });

  it('U-142-22 : une creature_identity vide est invalide', () => {
    const card = validCardFixture();
    (card.card as Record<string, unknown>).creature_identity = '';
    expect(validateGeneratedCard(card)).toBe(false);
  });
});

describe('3 stades obligatoires (#150)', () => {
  const base = (VALID as ValidShape).card;

  it('RESPONSE_SCHEMA requiert les 6 champs nv1/nv2', () => {
    expect(RESPONSE_SCHEMA.properties.card.required).toEqual(expect.arrayContaining([...STAGE_FIELDS]));
  });

  it.each(STAGE_FIELDS)('rejette une carte sans %s', field => {
    const card = { ...base, [field]: undefined };
    expect(validateGeneratedCard({ ...(VALID as object), card })).toBe(false);
  });

  it.each(STAGE_FIELDS)('rejette une carte où %s est une chaîne vide', field => {
    const card = { ...base, [field]: '' };
    expect(validateGeneratedCard({ ...(VALID as object), card })).toBe(false);
  });

  it('accepte une carte de 3 quêtes avec ses 3 stades', () => {
    const quests = ((VALID as ValidShape).quests as unknown[]).slice(0, 3);
    expect(validateGeneratedCard({ ...(VALID as object), quests })).toBe(true);
  });
});

describe('validateGeneratedStage (#150, RG-20)', () => {
  const ok = { name: 'Titan II', lore: 'Il grandit.', image_prompt: 'larger, glowing tail' };
  it('accepte un stade complet', () => expect(validateGeneratedStage(ok)).toBe(true));
  it.each(['name', 'lore', 'image_prompt'])('rejette un stade sans %s', f =>
    expect(validateGeneratedStage({ ...ok, [f]: '' })).toBe(false));
  it('le schéma requiert les 3 champs', () =>
    expect(STAGE_RESPONSE_SCHEMA.required).toEqual(['name', 'lore', 'image_prompt']));
});
