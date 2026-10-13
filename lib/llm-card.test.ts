// lib/llm-card.test.ts
import { describe, it, expect } from 'vitest';
import { validateGeneratedCard, applyOverrides, RESPONSE_SCHEMA } from './llm-card';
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

  it('U-38b : name_nv1/name_nv2 null (projet < 4 quêtes) accepté', () => {
    const card = {
      ...(VALID as ValidShape).card,
      name_nv1: null, lore_nv1: null, image_prompt_nv1: null,
      name_nv2: null, lore_nv2: null, image_prompt_nv2: null,
    };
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

  // Issue #92 : sur un projet ≥ 10 quêtes (nv2 atteignable), Gemini a renvoyé
  // name_nv1/name_nv2 remplis mais lore_nv1/nv2 + image_prompt_nv1/nv2 à null —
  // repro réelle en prod (2 générations indépendantes). name/lore/image_prompt
  // d'un même palier doivent être générés ensemble, jamais en triplet incohérent.
  describe('cohérence du triplet name/lore/image_prompt par palier (issue #92)', () => {
    const base = (VALID as ValidShape).card;

    it('rejette name_nv1 présent avec lore_nv1 et image_prompt_nv1 absents (repro issue #92)', () => {
      const card = { ...base, name_nv1: 'Décodeur de Nœuds', lore_nv1: null, image_prompt_nv1: undefined };
      expect(validateGeneratedCard({ ...(VALID as object), card })).toBe(false);
    });

    it('rejette lore_nv1 présent seul (name_nv1 absent)', () => {
      const card = { ...base, name_nv1: null, lore_nv1: 'Lore Nv1', image_prompt_nv1: undefined };
      expect(validateGeneratedCard({ ...(VALID as object), card })).toBe(false);
    });

    it('rejette image_prompt_nv1 présent seul (name_nv1/lore_nv1 absents)', () => {
      const card = { ...base, name_nv1: null, lore_nv1: null, image_prompt_nv1: 'a small robot' };
      expect(validateGeneratedCard({ ...(VALID as object), card })).toBe(false);
    });

    it('accepte name_nv1/lore_nv1/image_prompt_nv1 tous les trois présents', () => {
      const card = { ...base, name_nv1: 'Décodeur de Nœuds', lore_nv1: 'Lore Nv1', image_prompt_nv1: 'a small robot' };
      expect(validateGeneratedCard({ ...(VALID as object), card })).toBe(true);
    });

    it('accepte name_nv1/lore_nv1/image_prompt_nv1 tous les trois absents (projet < 4 quêtes)', () => {
      const card = { ...base, name_nv1: null, lore_nv1: null, image_prompt_nv1: undefined };
      expect(validateGeneratedCard({ ...(VALID as object), card })).toBe(true);
    });

    it('rejette name_nv2 présent avec lore_nv2 et image_prompt_nv2 absents (même règle sur nv2)', () => {
      const card = { ...base, name_nv2: 'Architecte de Synthèse', lore_nv2: null, image_prompt_nv2: undefined };
      expect(validateGeneratedCard({ ...(VALID as object), card })).toBe(false);
    });

    it('accepte name_nv2/lore_nv2/image_prompt_nv2 tous les trois présents', () => {
      const card = { ...base, name_nv2: 'Architecte de Synthèse', lore_nv2: 'Lore Nv2', image_prompt_nv2: 'a large robot' };
      expect(validateGeneratedCard({ ...(VALID as object), card })).toBe(true);
    });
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

  it('U-142-23 : creature_identity reste requise même sans stade nv1 ni nv2', () => {
    const card = validCardFixture();
    const c = card.card as Record<string, unknown>;
    delete c.name_nv1;
    delete c.lore_nv1;
    delete c.image_prompt_nv1;
    delete c.name_nv2;
    delete c.lore_nv2;
    delete c.image_prompt_nv2;
    expect(validateGeneratedCard(card)).toBe(true);
    delete c.creature_identity;
    expect(validateGeneratedCard(card)).toBe(false);
  });
});
