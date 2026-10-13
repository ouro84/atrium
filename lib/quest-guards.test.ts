// lib/quest-guards.test.ts
// Helpers serveur partagés par les coches (lib/actions.ts) et l'édition
// (lib/quest-edit-actions.ts) — issue #158.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { makeSupabase } from './__tests__/supabase-mock';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

import {
  guardCardInHand,
  loadQuestGuard,
  maybeArchiveCard,
  syncQuestCompletion,
  touchCardActivity,
  type ServerSupabase,
} from '@/lib/quest-guards';
import { EDIT_MESSAGES } from '@/lib/quest-edit';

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
