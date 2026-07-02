// lib/gemini.test.ts
import { describe, it, expect } from 'vitest';
import { validateGeneratedCard } from './gemini';

type ValidShape = { card: Record<string, unknown>; quests: unknown; materials: unknown };

const VALID: unknown = {
  card: {
    type: 'FIRE',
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
    image_prompt: 'A fire monster',
  },
  quests: Array.from({ length: 3 }, (_, i) => ({
    sequence_order: i + 1,
    title: `Quête ${i + 1}`,
    instruction_details: `Détail ${i + 1}`,
  })),
  materials: [{ name: 'Perceuse', quantity: '1' }],
};

describe('validateGeneratedCard', () => {
  it('returns true for valid card', () => {
    expect(validateGeneratedCard(VALID)).toBe(true);
  });

  it('rejects invalid rarity', () => {
    expect(validateGeneratedCard({ ...VALID as object, card: { ...(VALID as ValidShape).card, rarity: 'XR' } })).toBe(false);
  });

  it('rejects invalid type', () => {
    expect(validateGeneratedCard({ ...VALID as object, card: { ...(VALID as ValidShape).card, type: 'ICE' } })).toBe(false);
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

  it('U-38b : name_nv1/name_nv2 null (projet < 4 quêtes) accepté', () => {
    const card = { ...(VALID as ValidShape).card, name_nv1: null, lore_nv1: null, name_nv2: null, lore_nv2: null };
    expect(validateGeneratedCard({ ...(VALID as object), card })).toBe(true);
  });

  it('U-39 : divergence — le validator ne vérifie PAS la forme des items (longueur seule)', () => {
    // 3 items vides : la longueur (3) passe, la forme est déléguée au responseSchema Gemini.
    const bogusQuests = [{}, {}, {}];
    const bogusMaterials = [{}];
    expect(
      validateGeneratedCard({ ...(VALID as object), quests: bogusQuests, materials: bogusMaterials })
    ).toBe(true);
  });
});
