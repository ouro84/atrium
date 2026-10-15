// lib/quest-guards.test.ts
// Helpers serveur partagés par les coches (lib/actions.ts) et l'édition
// (lib/quest-edit-actions.ts) — issue #158.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { makeSupabase } from './__tests__/supabase-mock';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

import {
  guardCardInHand,
  guardSplittableQuest,
  loadQuestGuard,
  maybeArchiveCard,
  syncQuestCompletion,
  touchCardActivity,
  type ServerSupabase,
} from '@/lib/quest-guards';
import { EDIT_MESSAGES } from '@/lib/quest-edit';
import { SPLIT_MESSAGES } from '@/lib/quest-split';

function client(responses: NonNullable<Parameters<typeof makeSupabase>[0]>['responses']) {
  const c = makeSupabase({ user: { id: 'u1' }, responses });
  return { c, sb: c as unknown as ServerSupabase };
}

beforeEach(() => vi.clearAllMocks());

describe('guardCardInHand', () => {
  it('carte HAND → renvoie name_nv1/name_nv2', async () => {
    const { sb } = client([{ data: { status: 'HAND', name_nv1: null, name_nv2: 'X' } }]);
    expect(await guardCardInHand(sb, 'c1')).toEqual({ card: { name_nv1: null, name_nv2: 'X' } });
  });
  it.each(['DECK', 'ARCHIVED'])('carte %s → refus NOT_IN_HAND', async status => {
    const { sb } = client([{ data: { status, name_nv1: null, name_nv2: null } }]);
    expect(await guardCardInHand(sb, 'c1')).toEqual({ error: EDIT_MESSAGES.notInHand });
  });
  it('carte introuvable (RLS) → « Carte introuvable »', async () => {
    const { sb } = client([{ data: null, error: { message: 'no rows' } }]);
    expect(await guardCardInHand(sb, 'c1')).toEqual({ error: 'Carte introuvable' });
  });
});

describe('loadQuestGuard', () => {
  it('quête de la carte, carte HAND → stepCount', async () => {
    const { sb } = client([{ data: { card_id: 'c1', cards: { status: 'HAND' }, quest_steps: [{ id: 's1' }] } }]);
    expect(await loadQuestGuard(sb, 'q1', 'c1')).toEqual({ stepCount: 1 });
  });
  it("quête d'une autre carte → introuvable", async () => {
    const { sb } = client([{ data: { card_id: 'other', cards: { status: 'HAND' }, quest_steps: [] } }]);
    expect(await loadQuestGuard(sb, 'q1', 'c1')).toEqual({ error: 'Quête introuvable', stepCount: 0 });
  });
  it('carte DECK → NOT_IN_HAND', async () => {
    const { sb } = client([{ data: { card_id: 'c1', cards: { status: 'DECK' }, quest_steps: [] } }]);
    expect(await loadQuestGuard(sb, 'q1', 'c1')).toEqual({ error: EDIT_MESSAGES.notInHand, stepCount: 0 });
  });
});

describe('maybeArchiveCard', () => {
  it('toutes cochées → archive et renvoie archived', async () => {
    const { c, sb } = client([{ count: 2 }, { count: 2 }, { error: null }]);
    expect(await maybeArchiveCard(sb, 'c1')).toEqual({ archived: true });
    expect(c._builder.update).toHaveBeenCalledWith(expect.objectContaining({ status: 'ARCHIVED' }));
  });
  it('pas toutes cochées → rien', async () => {
    const { c, sb } = client([{ count: 3 }, { count: 2 }]);
    expect(await maybeArchiveCard(sb, 'c1')).toEqual({});
    expect(c._builder.update).not.toHaveBeenCalled();
  });
});

describe('syncQuestCompletion (RG-07)', () => {
  it('sous-étapes toutes cochées → quête cochée', async () => {
    const { c, sb } = client([{ data: [{ is_completed: true }, { is_completed: true }] }, { error: null }]);
    expect(await syncQuestCompletion(sb, 'q1')).toEqual({});
    expect(c._builder.update).toHaveBeenCalledWith({ is_completed: true });
  });
  it('une sous-étape non cochée → quête décochée', async () => {
    const { c, sb } = client([{ data: [{ is_completed: true }, { is_completed: false }] }, { error: null }]);
    await syncQuestCompletion(sb, 'q1');
    expect(c._builder.update).toHaveBeenCalledWith({ is_completed: false });
  });
  it('plus aucune sous-étape → mode manuel, is_completed inchangé (aucun update)', async () => {
    const { c, sb } = client([{ data: [] }]);
    expect(await syncQuestCompletion(sb, 'q1')).toEqual({});
    expect(c._builder.update).not.toHaveBeenCalled();
  });
  it('erreur de lecture → « Erreur base de données »', async () => {
    const { sb } = client([{ data: null, error: { message: 'boom' } }]);
    expect(await syncQuestCompletion(sb, 'q1')).toEqual({ error: 'Erreur base de données' });
  });
});

describe('touchCardActivity (RG-22)', () => {
  it('met à jour last_activity_at', async () => {
    const { c, sb } = client([{ error: null }]);
    await touchCardActivity(sb, 'c1');
    expect(c._builder.update).toHaveBeenCalledWith({ last_activity_at: expect.any(String) });
    expect(c._builder.eq).toHaveBeenCalledWith('id', 'c1');
  });
  it("une erreur est loggée, jamais propagée (l'édition est déjà enregistrée)", async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { sb } = client([{ error: { message: 'boom' } }]);
    await expect(touchCardActivity(sb, 'c1')).resolves.toBeUndefined();
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe('guardSplittableQuest (RG-24)', () => {
  const row = (over: Record<string, unknown> = {}) => ({
    data: {
      card_id: 'c1', title: 'Poser le carrelage', instruction_details: 'Mural', is_completed: false,
      cards: { status: 'HAND', origin_title: 'Salle de bain', name_base: 'Titan', category: 'Bricolage' },
      quest_steps: [],
      ...over,
    },
  });

  it('éligible → titre, détail et source de contexte de la carte', async () => {
    const { c, sb } = client([row()]);
    expect(await guardSplittableQuest(sb, 'q1', 'c1')).toEqual({
      quest: {
        title: 'Poser le carrelage', instruction_details: 'Mural',
        card: { origin_title: 'Salle de bain', name_base: 'Titan', category: 'Bricolage' },
      },
    });
    expect(c._builder.select).toHaveBeenCalledWith(
      'card_id, title, instruction_details, is_completed, cards!inner(status, origin_title, name_base, category), quest_steps(id)'
    );
  });
  it('détail, origin_title et catégorie null → détail vide, null conservés', async () => {
    const { sb } = client([row({
      instruction_details: null,
      cards: { status: 'HAND', origin_title: null, name_base: 'Titan', category: null },
    })]);
    expect(await guardSplittableQuest(sb, 'q1', 'c1')).toEqual({
      quest: { title: 'Poser le carrelage', instruction_details: '', card: { origin_title: null, name_base: 'Titan', category: null } },
    });
  });
  it.each([
    ['carte DECK', { cards: { status: 'DECK', origin_title: null, name_base: 'T', category: null } }],
    ['carte ARCHIVED', { cards: { status: 'ARCHIVED', origin_title: null, name_base: 'T', category: null } }],
    ['quête cochée', { is_completed: true }],
    ['quête déjà découpée', { quest_steps: [{ id: 's1' }] }],
  ])('%s → « Cette quête ne peut plus être découpée. »', async (_label, over) => {
    const { sb } = client([row(over)]);
    expect(await guardSplittableQuest(sb, 'q1', 'c1')).toEqual({ error: SPLIT_MESSAGES.ineligible });
  });
  it('quête d’une autre carte ou absente → « Quête introuvable »', async () => {
    let { sb } = client([row({ card_id: 'autre' })]);
    expect(await guardSplittableQuest(sb, 'q1', 'c1')).toEqual({ error: 'Quête introuvable' });
    ({ sb } = client([{ data: null, error: { message: 'not found' } }]));
    expect(await guardSplittableQuest(sb, 'q1', 'c1')).toEqual({ error: 'Quête introuvable' });
  });
});
