// lib/mock-generate.test.ts
import { describe, it, expect, vi, afterEach } from 'vitest';
import { makeSupabase } from './__tests__/supabase-mock';
import { createMockCardRecord } from './mock-generate';
import mockCards from '../scripts/dev-mock/mock-cards.json';
import { STAGE_FIELDS } from './llm-card';

// Le fixture tiré au hasard (Math.random) détermine si une étape "insert
// quest_steps" a lieu (certains fixtures ont des steps, d'autres non) — on
// fixe le tirage pour un comportement déterministe par test.
const NO_STEPS_INDEX = mockCards.findIndex(f => f.steps.length === 0);
const WITH_STEPS_INDEX = mockCards.findIndex(f => f.steps.length > 0);

function forceFixtureIndex(index: number, poolSize = mockCards.length) {
  vi.spyOn(Math, 'random').mockReturnValue(index / poolSize);
}

afterEach(() => vi.restoreAllMocks());

describe('createMockCardRecord', () => {
  it('Exposition non pleine → status HAND, carte/quêtes/matériaux insérés (fixture sans sous-étapes)', async () => {
    forceFixtureIndex(NO_STEPS_INDEX);
    const client = makeSupabase({
      responses: [
        { count: 2 }, // handCount
        { data: { id: 'mock-card-1' }, error: null }, // insert carte
        { data: [{ id: 'q1', sequence_order: 1 }, { id: 'q2', sequence_order: 2 }], error: null }, // insert quêtes
        { error: null }, // insert materials
      ],
    });

    const res = await createMockCardRecord(
      client as unknown as Parameters<typeof createMockCardRecord>[0], 'user-1', 'Bricolage', 'FIRE'
    );

    expect(res).toEqual({ cardId: 'mock-card-1', status: 'HAND' });
  });

  it('Exposition pleine (5 HAND) → status DECK', async () => {
    forceFixtureIndex(NO_STEPS_INDEX);
    const client = makeSupabase({
      responses: [
        { count: 5 },
        { data: { id: 'mock-card-2' }, error: null },
        { data: [{ id: 'q1', sequence_order: 1 }], error: null },
        { error: null },
      ],
    });

    const res = await createMockCardRecord(
      client as unknown as Parameters<typeof createMockCardRecord>[0], 'user-1', 'Bricolage', 'FIRE'
    );

    expect(res).toEqual({ cardId: 'mock-card-2', status: 'DECK' });
  });

  it('la carte insérée porte le type (catégorie) et la catégorie soumis par l’utilisateur, pas ceux du fixture', async () => {
    forceFixtureIndex(NO_STEPS_INDEX);
    const client = makeSupabase({
      responses: [
        { count: 0 },
        { data: { id: 'mock-card-5' }, error: null },
        { data: [{ id: 'q1', sequence_order: 1 }], error: null },
        { error: null },
      ],
    });

    await createMockCardRecord(
      client as unknown as Parameters<typeof createMockCardRecord>[0], 'user-1', 'Jardinage', 'PLANT'
    );

    const cardsBuilder = client.from('cards');
    expect(cardsBuilder.insert).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'PLANT', category: 'Jardinage' })
    );
  });

  it('rareté forcée → pioche le fixture de cette rareté (déterministe, un seul fixture par rareté)', async () => {
    const client = makeSupabase({
      responses: [
        { count: 0 },
        { data: { id: 'mock-card-6' }, error: null },
        { data: [{ id: 'q1', sequence_order: 1 }], error: null },
        { error: null },
      ],
    });

    await createMockCardRecord(
      client as unknown as Parameters<typeof createMockCardRecord>[0], 'user-1', 'Bricolage', 'FIRE', 'LR'
    );

    const cardsBuilder = client.from('cards');
    expect(cardsBuilder.insert).toHaveBeenCalledWith(expect.objectContaining({ rarity: 'LR' }));
  });

  it('fixture avec sous-étapes → insert quest_steps entre quêtes et matériaux', async () => {
    forceFixtureIndex(WITH_STEPS_INDEX);
    const fixture = mockCards[WITH_STEPS_INDEX];
    const insertedQuests = Array.from(new Set(fixture.steps.map(s => s.quest_sequence_order))).map(so => ({
      id: `q-${so}`,
      sequence_order: so,
    }));
    const client = makeSupabase({
      responses: [
        { count: 0 },
        { data: { id: 'mock-card-3' }, error: null },
        { data: insertedQuests, error: null },
        { error: null }, // insert quest_steps
        { error: null }, // insert materials
      ],
    });

    const res = await createMockCardRecord(
      client as unknown as Parameters<typeof createMockCardRecord>[0], 'user-1', 'Bricolage', 'FIRE'
    );

    expect(res).toEqual({ cardId: 'mock-card-3', status: 'HAND' });
    expect(client.from).toHaveBeenCalledWith('quest_steps');
  });

  it('insert carte échoue → { error }', async () => {
    forceFixtureIndex(NO_STEPS_INDEX);
    const client = makeSupabase({
      responses: [{ count: 0 }, { data: null, error: { message: 'x' } }],
    });

    const res = await createMockCardRecord(
      client as unknown as Parameters<typeof createMockCardRecord>[0], 'user-1', 'Bricolage', 'FIRE'
    );

    expect(res).toEqual({ error: 'Mock : insert carte échoué' });
  });

  it('insert quêtes échoue → rollback (delete carte) + { error }', async () => {
    forceFixtureIndex(NO_STEPS_INDEX);
    const client = makeSupabase({
      responses: [
        { count: 0 },
        { data: { id: 'mock-card-4' }, error: null },
        { data: null, error: { message: 'x' } },
      ],
    });

    const res = await createMockCardRecord(
      client as unknown as Parameters<typeof createMockCardRecord>[0], 'user-1', 'Bricolage', 'FIRE'
    );

    expect(res).toEqual({ error: 'Mock : insert quêtes échoué' });
    expect(client.from).toHaveBeenCalledWith('cards');
  });
});

describe('fixtures mock — 3 stades systématiques (#150)', () => {
  it.each(mockCards.map(f => [f.card.rarity, f] as const))('la fixture %s porte ses 3 stades', (_r, fixture) => {
    for (const field of STAGE_FIELDS) {
      expect(typeof (fixture.card as Record<string, unknown>)[field]).toBe('string');
      expect(((fixture.card as Record<string, unknown>)[field] as string).length).toBeGreaterThan(0);
    }
  });
});
